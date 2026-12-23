/**
 * AccountsContext - Shared state context for account management
 *
 * This context solves the shared state problem where multiple components
 * calling useAccounts() each have their own isolated state. By wrapping
 * the app with AccountsProvider (`providers/AccountsProvider.tsx`), all
 * components share the same state instance.
 *
 * This file holds the context, the shape of its value and the hook that reads
 * it. The provider, which runs `useAccounts`, lives above the hooks.
 *
 * @module contexts/AccountsContext
 */

import { createContext, useContext } from 'react';
import type { DerivedKeyCache } from '../crypto';
import type {
  Account,
  BlockchainAccount,
  EditAccountParams,
  TokenInfo,
  TokenToImport,
  TrustedApp,
} from '../types';

// ============================================================================
// Types
// ============================================================================

export interface AddAccountOptions {
  /** Created without the phrase check: marked backup-pending before the vault is written. */
  unconfirmed?: boolean;
}

/**
 * State returned by useAccounts hook.
 */
export interface UseAccountsState {
  /** Whether the hook has completed initialization */
  ready: boolean;
  /** Whether accounts are locked (password required) */
  locked: boolean;
  /** Whether password protection is enabled */
  requiredLock: boolean;
  /** Counter for generating unique account IDs */
  counter: number;
  /** All loaded accounts */
  accounts: Account[];
  /** Currently selected account ID */
  accountId: string | null;
  /** Currently selected network ID */
  networkId: string | null;
  /** Currently selected path index */
  pathIndex: number;
  /** The currently active account */
  activeAccount: Account | undefined;
  /** The currently active blockchain account (can be Solana, Bitcoin, or Ethereum) */
  activeBlockchainAccount: BlockchainAccount | undefined;
  /** Trusted apps for the current network */
  activeTrustedApps: Record<string, TrustedApp>;
  /** Custom tokens for the current network */
  activeTokens: Record<string, TokenInfo>;
  /** Whether a network switch is in progress (shows skeletons) */
  switchingNetwork: boolean;
  /** Last error from an account operation, null when no error */
  error: string | null;
  /** Whether an error is present (derived from error !== null) */
  isError: boolean;
  /**
   * Set while the stored seeds have no password: the mainnet addresses those
   * seeds derive, for the owner to recognise before choosing one
   * (`protectWallet`). Nothing else may open until then. `null` otherwise.
   */
  unprotectedAddresses: string[] | null;
}

/**
 * Actions returned by useAccounts hook.
 */
export interface UseAccountsActions {
  /** Check if a password is valid */
  checkPassword: (password: string) => Promise<boolean>;
  /** Change the wallet password (re-encrypts all stored mnemonics) */
  changePassword: (oldPassword: string, newPassword: string) => Promise<boolean>;
  /** Lock accounts (require password to unlock) */
  lockAccounts: () => Promise<void>;
  /** Unlock accounts with password */
  unlockAccounts: (password: string) => Promise<boolean>;
  /** Unlock accounts with a cached derived key (for biometric unlock) */
  unlockWithCachedKey: (keyCache: DerivedKeyCache) => Promise<boolean>;
  /** Encrypt a wallet stored without a password under a newly chosen one; whether it worked */
  protectWallet: (password: string) => Promise<boolean>;
  /** Change the active account */
  changeAccount: (targetId: string) => Promise<void>;
  /** Clear the network switching flag */
  clearSwitchingNetwork: () => void;
  /** Change the active network */
  changeNetwork: (targetId: string) => Promise<void>;
  /** Switch to a different network (alias for changeNetwork) */
  switchNetwork: (networkId: string) => Promise<void>;
  /** Get the current network ID */
  getNetworkId: () => string | null;
  /** Change the active path index */
  changePathIndex: (targetIndex: number) => Promise<void>;
  /** Add a new account; it replaces stored Seed Vault wallets with its address */
  addAccount: (account: Account, password?: string, options?: AddAccountOptions) => Promise<void>;
  /** Edit an existing account */
  editAccount: (targetId: string, params: EditAccountParams) => Promise<void>;
  /** Remove an account */
  removeAccount: (targetId: string, password?: string) => Promise<void>;
  /** Remove all accounts */
  removeAllAccounts: () => Promise<void>;
  /** Drop the wallets held in memory, keys included, without touching storage */
  forgetAccounts: () => void;
  /** Add a trusted app */
  addTrustedApp: (domain: string, app?: TrustedApp, targetNetworkId?: string) => Promise<void>;
  /** Remove a trusted app */
  removeTrustedApp: (domain: string) => Promise<void>;
  /** Import custom tokens */
  importTokens: (targetNetworkId: string, tokenList?: TokenToImport[]) => Promise<void>;
  /** Clear the current error */
  resetError: () => void;
  /**
   * Re-run wallet initialization after a failed startup. The init error is
   * only cleared when the retry succeeds, so gates stay up while retrying.
   */
  retryInit: () => Promise<void>;
}

/**
 * Context value type - tuple of [state, actions] matching useAccounts return type
 */
type AccountsContextValue = [UseAccountsState, UseAccountsActions];

// ============================================================================
// Context
// ============================================================================

/**
 * The accounts context - holds the shared [state, actions] tuple from useAccounts
 */
const AccountsContext = createContext<AccountsContextValue | null>(null);

// ============================================================================
// Hook
// ============================================================================

/**
 * useAccountsContext - Hook to access shared account state from context
 *
 * This hook returns the same [state, actions] tuple as useAccounts(),
 * but retrieves it from context so all components share the same instance.
 *
 * @throws Error if used outside of AccountsProvider
 *
 * @example
 * ```tsx
 * function HomeScreen() {
 *   const [state, actions] = useAccountsContext();
 *
 *   if (!state.ready) return <Loading />;
 *   if (state.locked) return <UnlockScreen onUnlock={actions.unlockAccounts} />;
 *
 *   return (
 *     <div>
 *       <p>Active: {state.activeAccount?.name}</p>
 *     </div>
 *   );
 * }
 * ```
 */
export function useAccountsContext(): AccountsContextValue {
  const context = useContext(AccountsContext);

  if (!context) {
    throw new Error(
      'useAccountsContext must be used within an AccountsProvider. ' +
        'Make sure to wrap your app with <AccountsProvider>.'
    );
  }

  return context;
}

// ============================================================================
// Exports
// ============================================================================

export { AccountsContext };
export type { AccountsContextValue };
