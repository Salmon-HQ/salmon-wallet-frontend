import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  SignatureRequestProvider,
  isSignableSolanaAccount,
  useAccountsContext,
  useAnalyticsConsent,
  useInactivityTimeout,
  useSettleAfterTx,
  useWaitExit,
  useWaitGate,
  DerivedKeyCache,
  getStashItem,
  isKeyCacheValid,
  STASH_KEYS,
  withVaultWriteLock,
  type NetworkId,
  type TrustedApp,
} from '@salmon/shared';
import { getActiveSolanaApprovalAccount } from '@salmon/shared/utils/account';
import {
  ConfirmationHost,
  LoadingScreen,
  PhraseBackupSheet,
  WalletInitErrorScreen,
  useSecretClipboardResume,
  useTaskChrome,
} from '@salmon/ui';
import { LockPage } from '../../pages/lock/LockPage';
import { HomePage } from '../../pages/home/HomePage';
import {
  DAppConnectPage,
  type DAppApprovalRequest,
  type DAppConnectRequest,
  DAppTransactionApprovalPage,
  type DAppTransactionRequest,
  DAppSignMessageApprovalPage,
  DAppSignInApprovalPage,
  type DAppSignInRequest,
  type DAppSignMessageRequest,
  type DAppSignOffchainMessageRequest,
} from '../../pages/dapp';
import { SelectOptionsPage } from '../../pages/auth/SelectOptionsPage';
import { CreateWalletPage } from '../../pages/auth/CreateWalletPage';
import { RecoverWalletPage } from '../../pages/auth/RecoverWalletPage';
import { NetworkChoicePage } from '../../pages/auth/NetworkChoicePage';
import { PasswordPage } from '../../pages/auth/PasswordPage';
import { SuccessPage } from '../../pages/auth/SuccessPage';
import { AnalyticsConsentPage } from '../../pages/auth/AnalyticsConsentPage';
import { clearSessionKey } from '../../utils/sessionKeyCache';
import { useLockAcrossWindows } from './useLockAcrossWindows';
import { isDAppApprovalLaunch } from '../../analytics';

// ============================================================================
// Types
// ============================================================================

type AuthStep =
  'select' | 'create' | 'recover' | 'networks' | 'password' | 'success' | 'analytics-consent';

const noop = () => {};

interface AuthData {
  mnemonic: string;
  flowType: 'create' | 'recover';
}

// ============================================================================
// Main App
// ============================================================================

/**
 * Main App component that handles wallet state and routing.
 *
 * State machine:
 * 1. Loading (ready = false) -> Show loading spinner
 * 2. Locked (ready = true, locked = true) -> Show lock screen
 * 3. No accounts (ready = true, accounts.length = 0) -> Show auth flow
 * 4. Auth flow in progress (justCreated = true) -> Show auth flow
 * 5. Unlocked (ready = true, locked = false) -> Show home
 */
function App() {
  const [state, actions] = useAccountsContext();
  const {
    ready,
    locked,
    accounts,
    error: initError,
    activeAccount,
    activeBlockchainAccount,
    networkId,
    pathIndex,
    unprotectedAddresses,
  } = state;
  const settleAfterTx = useSettleAfterTx();
  // A recovery phrase or private key copied 60 s ago or more leaves the
  // clipboard when the panel opens and whenever it comes back into focus.
  useSecretClipboardResume();
  // `useWaitGate` first: below `motionMs.waitDelay` the wait never mounts at
  // all, so a boot that resolves in 200ms shows nothing rather than a 2s wave
  // train that would make the extension feel slower than the spinner it
  // replaces. `useWaitExit` second: once it has mounted, it leaves on a wave,
  // and unmounting it the instant `ready` flips would cut the crossing.
  const showBootWait = useWaitGate(!ready);
  const { held: waitHeld, onExited: onWaitExited } = useWaitExit(showBootWait);
  const solanaApprovalAccount = useMemo(
    () => getActiveSolanaApprovalAccount(activeAccount, activeBlockchainAccount, pathIndex),
    [activeAccount, activeBlockchainAccount, pathIndex]
  );
  const solanaAddress = solanaApprovalAccount?.getReceiveAddress() ?? '';
  const solanaApprovalNetworkId = solanaApprovalAccount?.network.id ?? null;

  // Bedrock Rule, ported from web's DAppApprovalGate: a wait *inside the dApp
  // approval flow* stands on flat ground, showing nothing living through
  // itself. The extension has no /dapp/* routes — the popup knows it was
  // launched for an approval from its URL hash, before accounts are ready.
  const approvalLaunch = useMemo(() => isDAppApprovalLaunch(window.location.hash), []);

  // dApp connection flow (when popup is launched for connect approval)
  const [pendingDAppRequest, setPendingDAppRequest] = useState<{
    origin: string;
    request: DAppConnectRequest;
  } | null>(null);

  // dApp transaction flow (when popup is launched for tx approval)
  const [pendingDAppTxRequest, setPendingDAppTxRequest] = useState<{
    origin: string;
    request: DAppTransactionRequest;
    approvedAddress: string | null;
  } | null>(null);

  // dApp sign message / sign-in flow (when popup is launched for message signing)
  const [pendingDAppSignMessageRequest, setPendingDAppSignMessageRequest] = useState<{
    origin: string;
    request: DAppSignMessageRequest | DAppSignOffchainMessageRequest | DAppSignInRequest;
    approvedAddress: string | null;
  } | null>(null);

  useEffect(() => {
    const hash = window.location.hash?.slice(1);
    if (!hash) return;
    const params = new URLSearchParams(hash);
    const origin = params.get('origin') ?? '';
    const requestStr = params.get('request');
    // Set by the background for signing requests: the account it checked.
    const approvedAddress = params.get('address');
    if (origin && requestStr) {
      try {
        const request = JSON.parse(requestStr) as DAppApprovalRequest;
        if (request.method === 'connect' && request.id != null) {
          setPendingDAppRequest({ origin, request });
        } else if (
          (request.method === 'sign' ||
            request.method === 'signOffchain' ||
            request.method === 'signIn') &&
          request.id != null
        ) {
          setPendingDAppSignMessageRequest({ origin, request, approvedAddress });
        } else if (
          (request.method === 'signTransaction' ||
            request.method === 'signAllTransactions' ||
            request.method === 'signAndSendTransaction') &&
          request.id != null
        ) {
          setPendingDAppTxRequest({ origin, request, approvedAddress });
        }
      } catch {
        // Ignore malformed request
      }
    }
  }, []);

  // Dismiss the current approval. Requests arrive only through this window's
  // URL hash; the session-storage queue that also fed this window had no
  // producer left, and it accepted the local area, which content scripts can
  // write, with the origin taken from storage.
  const dismissApproval = useCallback(() => {
    setPendingDAppRequest(null);
    setPendingDAppTxRequest(null);
    setPendingDAppSignMessageRequest(null);
  }, []);

  // After a dApp approval, settle balance + transactions for the active account/network
  // so HomePage re-fetches without a legacy refreshKey prop bridge.
  const dismissApprovalWithRefresh = useCallback(
    (approved: boolean) => {
      dismissApproval();
      if (approved && solanaAddress) {
        settleAfterTx({
          accountId: solanaAddress,
          networkId: (solanaApprovalNetworkId ?? networkId ?? undefined) as NetworkId | undefined,
          kinds: ['balance', 'transactions'],
        }).catch((err) => {
          console.warn('[App] settleAfterTx failed:', err);
        });
      }
    },
    [dismissApproval, networkId, settleAfterTx, solanaAddress, solanaApprovalNetworkId]
  );

  // Auth flow state
  const [authStep, setAuthStep] = useState<AuthStep>('select');
  const [authData, setAuthData] = useState<AuthData | null>(null);

  // First-run analytics consent — resolved on the onboarding consent step.
  const { resolveConsentPrompt } = useAnalyticsConsent();

  // Prevents premature transition to HomePage after account creation
  // (accounts.length becomes > 0 but we're still in the auth flow)
  const [justCreated, setJustCreated] = useState(false);

  // When user clicks "Add Account" from HomePage's WalletSwitcherSheet
  const [isAddingAccount, setIsAddingAccount] = useState(false);
  const closeLockTriggeredRef = useRef(false);

  // Set up inactivity timeout for auto-lock
  useInactivityTimeout({
    timeoutMs: 5 * 60 * 1000,
    onTimeout: () => {
      void clearSessionKey();
      actions.lockAccounts();
    },
    // Not suspended while adding an account. Switching it off for the life of
    // the panel left an unlocked wallet unlocked indefinitely — the background
    // alarm that fires instead cannot lock a panel that is already open. The
    // flow generates plenty of real activity, which is what should hold the
    // timer off. Off while a wallet with no password waits for one: a lock
    // there could only be answered with a password the wallet does not have.
    enabled: ready && !locked && accounts.length > 0 && !justCreated && !unprotectedAddresses,
  });

  // A lock here locks every other open wallet window, and theirs locks this
  // one. Declared before the close handler below: that effect clears the
  // closing flag as soon as this window is locked, and this one must read it
  // first so closing a window does not lock the rest.
  // Not while a wallet with no password waits for one, for the same reason as
  // the inactivity lock above.
  const lockThisWindow = useCallback(() => {
    if (unprotectedAddresses) return;
    void clearSessionKey();
    void actions.lockAccounts();
  }, [actions, unprotectedAddresses]);
  // A wallet added or removed in another window is re-read here through the
  // cached key; without one this window cannot re-read, and is locked instead.
  // Every wallet removed elsewhere is forgotten here too.
  const accountIds = useMemo(() => accounts.map(({ id }) => id), [accounts]);
  // Read inside a write turn of its own: a save holds the lock, and one landing
  // between the vault read and the list read would fail the reload and lock
  // the window. Nothing on this path takes the lock again.
  const reloadWallets = useCallback(
    () =>
      withVaultWriteLock(async () => {
        const keyCache = await getStashItem<DerivedKeyCache>(STASH_KEYS.DERIVED_KEY);
        return isKeyCacheValid(keyCache) ? actions.unlockWithCachedKey(keyCache) : false;
      }),
    [actions]
  );
  useLockAcrossWindows({
    ready,
    locked,
    closing: closeLockTriggeredRef,
    lock: lockThisWindow,
    accountIds,
    reload: reloadWallets,
    forget: actions.forgetAccounts,
  });

  useEffect(() => {
    if (!ready || locked || accounts.length === 0) {
      closeLockTriggeredRef.current = false;
      return;
    }

    const handleClose = () => {
      if (closeLockTriggeredRef.current) {
        return;
      }

      closeLockTriggeredRef.current = true;
      void clearSessionKey();
      void actions.lockAccounts();
    };

    window.addEventListener('pagehide', handleClose);
    window.addEventListener('beforeunload', handleClose);

    return () => {
      window.removeEventListener('pagehide', handleClose);
      window.removeEventListener('beforeunload', handleClose);
    };
  }, [actions, accounts.length, locked, ready]);

  // Handler for removing all accounts from lock screen
  const handleRemoveAllAccounts = useCallback(async () => {
    await clearSessionKey();
    await actions.removeAllAccounts();
    setAuthStep('select');
    setAuthData(null);
  }, [actions]);

  // Handler for unlocking with a cached derived key
  const handleUnlockWithCachedKey = useCallback(
    async (keyCache: DerivedKeyCache): Promise<boolean> => {
      return actions.unlockWithCachedKey(keyCache);
    },
    [actions]
  );

  /**
   * The parked unlock release, the same hold the mobile app shell keeps.
   *
   * `locked` flips inside `unlockAccounts`, and this component chooses its
   * branch on `locked` alone — so the lock page used to be swapped out for
   * Home in the same commit the crypto resolved, unmounting the unlock wait
   * mid-wave. Two things were lost with it: the closing wave, which played
   * nowhere, and `onUnlocked` — the callback that caches the session key —
   * which fires from the wait's exit and therefore never fired at all.
   *
   * Held from *before* the await, because `locked` flips in an earlier
   * microtask than anything set after it.
   */
  const { surface } = useTaskChrome();
  const [unlockHeld, setUnlockHeld] = useState(false);
  const handleLockUnlock = useCallback(
    async (password: string): Promise<boolean> => {
      setUnlockHeld(true);
      try {
        const success = await actions.unlockAccounts(password);
        if (!success) setUnlockHeld(false);
        return success;
      } catch (error) {
        console.error('Unlock failed:', error);
        setUnlockHeld(false);
        return false;
      }
    },
    [actions]
  );
  /**
   * The gate opens and the screen surfaces in one commit, as on mobile.
   *
   * Today the bump changes nothing visible: `HomePage` mounts fresh on this
   * change (it is not rendered behind the lock the way mobile's Home is), and
   * `SinkFloat`'s first phase carries its `from { opacity: 0 }` as a fill
   * state, so the float already plays once with no at-rest frame. That is
   * correct by accident — it holds only while `HomePage` stays below the lock
   * branch. Bumping here states the invariant instead of inheriting it
   * (spec 031 §7).
   */
  const handleUnlockExited = useCallback(() => {
    setUnlockHeld(false);
    surface();
  }, [surface]);

  // ---- Auth flow handlers ----

  const handleCreateWallet = useCallback(() => {
    setAuthStep('create');
  }, []);

  const handleRecoverWallet = useCallback(() => {
    setAuthStep('recover');
  }, []);

  const handleAuthBack = useCallback(() => {
    setAuthStep('select');
    setAuthData(null);
  }, []);

  const handleCreateComplete = useCallback((mnemonic: string) => {
    setAuthData({ mnemonic, flowType: 'create' });
    setAuthStep('networks');
  }, []);

  const handleRecoverComplete = useCallback((mnemonic: string) => {
    setAuthData({ mnemonic, flowType: 'recover' });
    setAuthStep('networks');
  }, []);

  const handleCreating = useCallback(() => {
    setJustCreated(true);
  }, []);

  const handlePasswordSuccess = useCallback(() => {
    setAuthStep('success');
    setAuthData(null);
  }, []);

  // Consent is the final step, after success — success's one exit funnels
  // through it, so it is asked exactly once. Resolving it is what leaves the
  // auth flow.
  const handleConsentResolve = useCallback(
    (enabled: boolean) => {
      void resolveConsentPrompt(enabled);
      setJustCreated(false);
      setIsAddingAccount(false);
      setAuthStep('select');
      setAuthData(null);
    },
    [resolveConsentPrompt]
  );

  const handleNetworksBack = useCallback(() => {
    if (authData?.flowType === 'create') {
      setAuthStep('create');
    } else {
      setAuthStep('recover');
    }
  }, [authData]);

  const handleNetworksChosen = useCallback(() => {
    setAuthStep('password');
  }, []);

  const handlePasswordBack = useCallback(() => {
    setAuthStep('networks');
  }, []);

  const handleGoToWallet = useCallback(() => {
    setAuthStep('analytics-consent');
  }, []);

  // "Add Account" from HomePage's WalletSwitcherSheet
  const handleAddAccountFromHome = useCallback(() => {
    setIsAddingAccount(true);
    setAuthStep('select');
    setAuthData(null);
  }, []);

  // "Access Existing Account" from SelectOptionsPage (cancel add account flow)
  const handleAccessExisting = useCallback(() => {
    setIsAddingAccount(false);
    setAuthStep('select');
    setAuthData(null);
  }, []);

  // dApp connect approval
  const handleDAppApprove = useCallback(
    async (origin: string, app?: TrustedApp) => {
      if (!solanaApprovalAccount) {
        throw new Error('Solana account not available');
      }

      // The grant names the address the connect screen showed, so a silent
      // connect after an account switch does not hand the site the new one.
      await actions.addTrustedApp(
        origin,
        { ...app, address: solanaApprovalAccount.getReceiveAddress() },
        solanaApprovalAccount.network.id
      );
    },
    [actions, solanaApprovalAccount]
  );

  const handleDAppDeny = useCallback(() => {
    setPendingDAppRequest(null);
  }, []);

  // ---- Rendering ----

  // The extension's first frame. It used to be a bespoke CSS spinner that
  // named the ground a second time and bypassed the shared wait entirely,
  // which is why the new treatment showed on unlock but not on boot. It goes
  // through `LoadingScreen` like every other wait now — and through the same
  // gate, so a boot that resolves in 200ms still shows nothing at all rather
  // than flashing 2s of wave to say so.
  if (waitHeld) {
    return (
      <LoadingScreen visible={showBootWait} bedrock={approvalLaunch} onExited={onWaitExited} />
    );
  }

  // Not ready, and too fast to deserve a screen. Paint nothing rather than a
  // branch chosen from state that has not finished loading.
  if (!ready) {
    return null;
  }

  // A wallet stored without a password opens to nothing but its addresses and
  // the password that protects it; once protected, this screen gives way. It
  // comes before the lock screen, which could only refuse every password and
  // offer to remove the wallet: its seeds have no other copy.
  if (unprotectedAddresses) {
    return (
      <PasswordPage
        flowType="protect"
        addresses={unprotectedAddresses}
        onSuccess={noop}
        // The lock screen's reset: the same removal, then the welcome screen.
        onRemoveWallet={handleRemoveAllAccounts}
      />
    );
  }

  // Wallet is locked — show lock screen even if account metadata failed to load.
  // This must be checked BEFORE accounts.length === 0 to prevent showing onboarding
  // when encrypted mnemonics exist but account metadata is missing from storage.
  if (locked || unlockHeld) {
    return (
      <LockPage
        onUnlock={handleLockUnlock}
        onUnlockWithCachedKey={handleUnlockWithCachedKey}
        onRemoveAllAccounts={handleRemoveAllAccounts}
        onUnlockExited={handleUnlockExited}
      />
    );
  }

  // Wallet initialization failed and nothing loaded — block instead of showing
  // onboarding: sending a user with broken storage into "create wallet" risks
  // overwriting an existing vault. Checked AFTER `locked` (lock wins) and only
  // when no accounts loaded (a secondary failure with accounts must not block).
  if (initError && accounts.length === 0 && !justCreated && !isAddingAccount) {
    return <WalletInitErrorScreen onRetry={actions.retryInit} />;
  }

  // Show auth flow when no accounts exist, just created one, or adding a new account
  if (accounts.length === 0 || justCreated || isAddingAccount) {
    switch (authStep) {
      case 'create':
        return <CreateWalletPage onComplete={handleCreateComplete} onBack={handleAuthBack} />;
      case 'recover':
        return <RecoverWalletPage onComplete={handleRecoverComplete} onBack={handleAuthBack} />;
      case 'networks':
        if (!authData)
          return (
            <SelectOptionsPage
              onCreateWallet={handleCreateWallet}
              onRecoverWallet={handleRecoverWallet}
              hasAccounts={accounts.length > 0}
              onAccessExisting={handleAccessExisting}
            />
          );
        return (
          <NetworkChoicePage
            flowType={authData.flowType}
            onBack={handleNetworksBack}
            onContinue={handleNetworksChosen}
          />
        );
      case 'password':
        if (!authData)
          return (
            <SelectOptionsPage
              onCreateWallet={handleCreateWallet}
              onRecoverWallet={handleRecoverWallet}
              hasAccounts={accounts.length > 0}
              onAccessExisting={handleAccessExisting}
            />
          );
        return (
          <PasswordPage
            mnemonic={authData.mnemonic}
            flowType={authData.flowType}
            onCreating={handleCreating}
            onSuccess={handlePasswordSuccess}
            onBack={handlePasswordBack}
            onResetSalmon={handleRemoveAllAccounts}
          />
        );
      case 'analytics-consent':
        return (
          <AnalyticsConsentPage
            onAccept={() => handleConsentResolve(true)}
            onDecline={() => handleConsentResolve(false)}
          />
        );
      case 'success':
        return <SuccessPage onGoToWallet={handleGoToWallet} />;
      default:
        return (
          <SelectOptionsPage
            onCreateWallet={handleCreateWallet}
            onRecoverWallet={handleRecoverWallet}
            hasAccounts={accounts.length > 0}
            onAccessExisting={handleAccessExisting}
          />
        );
    }
  }

  // dApp connection approval (popup launched by dApp connect request)
  // dApp sign message approval
  if (pendingDAppSignMessageRequest && !locked && accounts.length > 0 && solanaApprovalAccount) {
    if (pendingDAppSignMessageRequest.request.method === 'signIn') {
      return (
        <DAppSignInApprovalPage
          origin={pendingDAppSignMessageRequest.origin}
          request={pendingDAppSignMessageRequest.request}
          account={solanaApprovalAccount}
          onDismiss={dismissApprovalWithRefresh}
          onConnect={handleDAppApprove}
        />
      );
    }
    return (
      <DAppSignMessageApprovalPage
        origin={pendingDAppSignMessageRequest.origin}
        request={pendingDAppSignMessageRequest.request}
        account={solanaApprovalAccount}
        accountName={activeAccount?.name}
        approvedAddress={pendingDAppSignMessageRequest.approvedAddress}
        onDismiss={dismissApprovalWithRefresh}
      />
    );
  }

  // dApp transaction approval
  if (pendingDAppTxRequest && !locked && accounts.length > 0 && solanaApprovalAccount) {
    return (
      <>
        <DAppTransactionApprovalPage
          origin={pendingDAppTxRequest.origin}
          request={pendingDAppTxRequest.request}
          account={solanaApprovalAccount}
          accountName={activeAccount?.name}
          approvedAddress={pendingDAppTxRequest.approvedAddress}
          networkId={solanaApprovalNetworkId}
          onDismiss={dismissApprovalWithRefresh}
        />
        {/* Approving waits on the recovery-phrase check (DEV-208). */}
        <PhraseBackupSheet />
      </>
    );
  }

  if (
    pendingDAppRequest &&
    !locked &&
    accounts.length > 0 &&
    solanaApprovalAccount &&
    solanaAddress
  ) {
    return (
      <DAppConnectPage
        origin={pendingDAppRequest.origin}
        request={pendingDAppRequest.request}
        address={solanaAddress}
        networkId={solanaApprovalNetworkId}
        onApprove={handleDAppApprove}
        onDeny={handleDAppDeny}
        onDismiss={dismissApproval}
      />
    );
  }

  // Wallet is unlocked. Core's signature request sits above Home: a Powerup
  // proposes from a page, the confirmation covers the panel, and the account
  // that signs is the active one when it can sign on Solana (spec 027 §2).
  const signingAccount =
    activeBlockchainAccount && isSignableSolanaAccount(activeBlockchainAccount)
      ? activeBlockchainAccount
      : null;
  return (
    <SignatureRequestProvider account={signingAccount}>
      <HomePage onAddAccount={handleAddAccountFromHome} />
      <ConfirmationHost />
      <PhraseBackupSheet />
    </SignatureRequestProvider>
  );
}

export default App;
