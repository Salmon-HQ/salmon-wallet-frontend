/**
 * useAccounts hook for managing wallet accounts across the application.
 *
 * This hook provides comprehensive account management functionality including:
 * - Loading and persisting accounts from/to storage
 * - Password-based encryption/decryption of mnemonics
 * - Account switching and network management
 * - Trusted apps and custom token management
 *
 * @module hooks/useAccounts
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import mapValues from 'lodash-es/mapValues';

import type { UseAccountsActions, UseAccountsState } from '../contexts';

import { isKeyCacheValid, type DerivedKeyCache } from '../crypto';
import { getStashItem, STASH_KEYS } from '../storage';
import { useAccountsLoader } from './useAccountsLoader';
import { useAccountsConnection } from './useAccountsConnection';
import { useAccountsMutations } from './useAccountsMutations';
import { useAccountsNetworkPreferences } from './useAccountsNetworkPreferences';
import { useAccountsSelection } from './useAccountsSelection';
import { useAccountsSecurity } from './useAccountsSecurity';
import { getStoredMnemonics, resolveMnemonicsWithCachedKey } from './useAccountsSecurityHelpers';
import {
  createBlockchainAccountForNetwork,
  createBlockchainAccountFromPrivateKey,
  createBlockchainAccountForWatchOnly,
  createBlockchainAccountForSeedVault,
} from '../factories';
import { generateAccountId, getRandomAvatar, sealAccountSecret } from '../utils';
import type {
  BlockchainAccount,
  NetworksAccounts,
  StoredAccount,
  Account,
  RestoreAccountOptions,
  AccountSecret,
  TrustedApps,
  CustomTokens,
} from '../types';

// ============================================================================
// Types & Interfaces
// ============================================================================

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Formats an account for storage (removes non-serializable data).
 */
function formatAccountForStorage(account: Account): StoredAccount {
  const { id, name, avatar, derivedFrom, networksAccounts } = account;

  const getPathIndexes = (networkAccounts: (BlockchainAccount | null)[]): (number | null)[] => {
    return Object.keys(networkAccounts).map((index) => {
      return networkAccounts[Number(index)] ? parseInt(index, 10) : null;
    });
  };

  return {
    id,
    name,
    avatar,
    pathIndexes: mapValues(networksAccounts, getPathIndexes),
    // Only descent is stored: a wallet nobody derived carries no key at all.
    ...(derivedFrom ? { derivedFrom } : {}),
  };
}

/**
 * Creates a new account with the given options.
 * Supports creating accounts for Solana, Bitcoin, and Ethereum networks.
 */
export async function restoreAccount(options: RestoreAccountOptions): Promise<Account> {
  const { name, avatar, pathIndexes = {} } = options;
  // Every caller's secret ends up in app state, the legacy migration's bare
  // mnemonic included, so it is sealed here once for all of them.
  const secret = sealAccountSecret(options.secret);

  const id = generateAccountId();

  // An imported key owns one address on one network: there is no derivation
  // tree to walk, so it is rebuilt directly instead of going through the
  // path-index fan-out below (which would ask a mnemonic-shaped API for a
  // mnemonic this account does not have).
  if (secret.kind === 'privateKey') {
    const account = await createBlockchainAccountFromPrivateKey(
      secret.networkId,
      secret.privateKey
    );

    return {
      id,
      name: name ?? `Account ${id.slice(-4)}`,
      avatar: avatar ?? getRandomAvatar(),
      secret,
      pathIndexes: { [secret.networkId]: [0] },
      networksAccounts: { [secret.networkId]: [account] },
    };
  }

  // A watched address has no key and nothing to derive either — same shape as
  // an imported key, minus the secret.
  if (secret.kind === 'watchOnly') {
    const account = await createBlockchainAccountForWatchOnly(secret.networkId, secret.address);

    return {
      id,
      name: name ?? `Account ${id.slice(-4)}`,
      avatar: avatar ?? getRandomAvatar(),
      secret,
      pathIndexes: { [secret.networkId]: [0] },
      networksAccounts: { [secret.networkId]: [account] },
    };
  }

  // A Seed Vault wallet is one address on one Solana network, like a watched
  // one, except that it signs — by asking Seed Vault.
  if (secret.kind === 'seedVault') {
    const account = await createBlockchainAccountForSeedVault(secret);

    return {
      id,
      name: name ?? `Account ${id.slice(-4)}`,
      avatar: avatar ?? getRandomAvatar(),
      secret,
      pathIndexes: { [secret.networkId]: [0] },
      networksAccounts: { [secret.networkId]: [account] },
    };
  }

  const { mnemonic } = secret;
  // Default to Solana mainnet if no path indexes provided
  const defaultPathIndexes =
    Object.keys(pathIndexes).length > 0 ? pathIndexes : { 'solana-mainnet': [0] };

  const networksEntries = await Promise.all(
    Object.entries(defaultPathIndexes).map(async ([networkId, indexes]) => {
      const resolvedAccounts = await Promise.all(
        indexes.map(async (index) => {
          if (index === null) {
            return { index: null as null, account: null };
          }

          const account = await createBlockchainAccountForNetwork(networkId, mnemonic, index);

          return { index, account };
        })
      );

      const networkAccounts: NetworksAccounts[string] = [];

      resolvedAccounts.forEach(({ index, account }) => {
        if (index === null) {
          networkAccounts.push(null);
          return;
        }

        if (!account) {
          while (networkAccounts.length <= index) {
            networkAccounts.push(null);
          }
          return;
        }

        while (networkAccounts.length <= index) {
          networkAccounts.push(null);
        }
        networkAccounts[index] = account;
      });

      return [networkId, networkAccounts] as const;
    })
  );

  const networksAccounts = Object.fromEntries(networksEntries) as NetworksAccounts;

  return {
    id,
    name: name ?? `Account ${id.slice(-4)}`,
    avatar: avatar ?? getRandomAvatar(),
    secret,
    pathIndexes: defaultPathIndexes,
    networksAccounts,
  };
}

/**
 * Creates multiple accounts from stored data.
 */
async function restoreManyAccounts(
  data: Array<StoredAccount & { secret: AccountSecret }>
): Promise<Account[]> {
  return Promise.all(
    data.map(async (item) => {
      const account = await restoreAccount({
        secret: item.secret,
        pathIndexes: item.pathIndexes,
      });

      // Override with stored values
      account.id = item.id;
      account.name = item.name;
      account.avatar = item.avatar;
      if (item.derivedFrom) account.derivedFrom = item.derivedFrom;

      return account;
    })
  );
}

// ============================================================================
// Hook Implementation
// ============================================================================

/**
 * Hook for managing wallet accounts.
 *
 * Provides complete account lifecycle management including:
 * - Account creation, editing, and deletion
 * - Network and account switching
 * - Password-based encryption
 * - Trusted apps and custom tokens
 *
 * @returns A tuple of [state, actions]
 *
 * @example
 * ```tsx
 * function WalletComponent() {
 *   const [state, actions] = useAccounts();
 *
 *   if (!state.ready) return <Loading />;
 *   if (state.locked) return <UnlockScreen onUnlock={actions.unlockAccounts} />;
 *
 *   return (
 *     <div>
 *       <p>Active: {state.activeAccount?.name}</p>
 *       <p>Address: {state.activeBlockchainAccount?.getReceiveAddress()}</p>
 *     </div>
 *   );
 * }
 * ```
 */
export function useAccounts(): [UseAccountsState, UseAccountsActions] {
  const [ready, setReady] = useState(false);
  const [_loaded, setLoaded] = useState(false);
  const [locked, setLocked] = useState(false);
  const [requiredLock, setRequiredLock] = useState(false);
  const [counter, setCounter] = useState(0);
  const [accounts, setAccountsState] = useState<Account[]>([]);
  // Memory as the last update left it, ahead of the render: a change reads it
  // under the write lock, where the render's copy can miss another change.
  const heldAccounts = useRef(accounts);
  const setAccounts = useCallback<Dispatch<SetStateAction<Account[]>>>((next) => {
    heldAccounts.current = typeof next === 'function' ? next(heldAccounts.current) : next;
    setAccountsState(heldAccounts.current);
  }, []);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [networkId, setNetworkId] = useState<string | null>(null);
  const [pathIndex, setPathIndex] = useState(0);
  const [trustedApps, setTrustedApps] = useState<TrustedApps>({});
  const [tokens, setTokens] = useState<CustomTokens>({});
  const [switchingNetwork, setSwitchingNetwork] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unprotectedAddresses, setUnprotectedAddresses] = useState<string[] | null>(null);

  // --------------------------------------------------------------------------
  // Account Loading
  // --------------------------------------------------------------------------

  const { loadMetadata, loadAccounts } = useAccountsLoader({
    setLoaded,
    setCounter,
    setAccounts,
    setAccountId,
    setNetworkId,
    setPathIndex,
    setTrustedApps,
    setTokens,
    restoreManyAccounts,
  });

  const {
    checkPassword,
    changePassword,
    lockAccounts,
    unlockAccounts,
    unlockWithCachedKey,
    initAccounts,
    protectWallet,
  } = useAccountsSecurity({
    setLocked,
    setRequiredLock,
    setReady,
    setLoaded,
    setError,
    setUnprotectedAddresses,
    loadMetadata,
    loadAccounts,
    restoreAccount,
    formatAccountForStorage,
  });

  useEffect(() => {
    initAccounts();
  }, [initAccounts]);

  // --------------------------------------------------------------------------
  // Computed Values
  // --------------------------------------------------------------------------

  const {
    activeAccount,
    activeBlockchainAccount,
    changeAccount,
    clearSwitchingNetwork,
    changeNetwork,
    switchNetwork,
    getNetworkId,
    changePathIndex,
  } = useAccountsSelection({
    accounts,
    accountId,
    setAccountId,
    networkId,
    setNetworkId,
    pathIndex,
    setPathIndex,
    setSwitchingNetwork,
  });

  const { activeTrustedApps, activeTokens, addTrustedApp, removeTrustedApp, importTokens } =
    useAccountsNetworkPreferences({
      networkId,
      trustedApps,
      setTrustedApps,
      tokens,
      setTokens,
    });

  useAccountsConnection({
    activeBlockchainAccount,
    networkId,
  });

  // Memory catches up with storage after a list write that could not be
  // settled. Unlike `unlockWithCachedKey` it sets no global error and no lock
  // (a global error trips mobile's init-failed gate) and writes nothing back:
  // the change already failed, and the caller reports that.
  const refreshFromStorage = useCallback(async (): Promise<void> => {
    try {
      const keyCache = await getStashItem<DerivedKeyCache>(STASH_KEYS.DERIVED_KEY);
      if (!isKeyCacheValid(keyCache)) return;
      const storedMnemonics = await getStoredMnemonics();
      if (!storedMnemonics) return;
      const mnemonics = await resolveMnemonicsWithCachedKey(storedMnemonics, keyCache);
      await loadAccounts(mnemonics, { persist: false });
    } catch (err) {
      console.warn('[accounts] could not reload the wallets from storage:', err);
    }
  }, [loadAccounts]);

  const { addAccount, editAccount, removeAccount, removeAllAccounts, forgetAccounts } =
    useAccountsMutations({
      counter,
      setCounter,
      accounts,
      heldAccounts,
      setAccounts,
      accountId,
      setAccountId,
      networkId,
      setNetworkId,
      setPathIndex,
      setLocked,
      setRequiredLock,
      setTrustedApps,
      setTokens,
      setUnprotectedAddresses,
      formatAccountForStorage,
      refreshFromStorage,
    });

  const resetError = useCallback(() => setError(null), []);

  // --------------------------------------------------------------------------
  // Return State and Actions
  // --------------------------------------------------------------------------

  const state: UseAccountsState = {
    ready,
    locked,
    requiredLock,
    counter,
    accounts,
    accountId,
    networkId,
    pathIndex,
    activeAccount,
    activeBlockchainAccount,
    activeTrustedApps,
    activeTokens,
    switchingNetwork,
    error,
    isError: error !== null,
    unprotectedAddresses,
  };

  const actions: UseAccountsActions = {
    checkPassword,
    changePassword,
    lockAccounts,
    unlockAccounts,
    unlockWithCachedKey,
    protectWallet,
    changeAccount,
    clearSwitchingNetwork,
    changeNetwork,
    switchNetwork,
    getNetworkId,
    changePathIndex,
    addAccount,
    editAccount,
    removeAccount,
    removeAllAccounts,
    forgetAccounts,
    addTrustedApp,
    removeTrustedApp,
    importTokens,
    resetError,
    retryInit: initAccounts,
  };

  return [state, actions];
}

export type { UseAccountsActions, UseAccountsState } from '../contexts';
