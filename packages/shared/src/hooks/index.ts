/**
 * Hooks module for shared React hooks.
 *
 * Domain types (BlockchainType, Account, TokenInfo, etc.) are now exported
 * from '../types' rather than from individual hooks. Only hook-specific
 * contract types (Use* prefixed) are re-exported here.
 *
 * @module hooks
 */

// Account management hook
export { useAccounts } from './useAccounts';
export type { UseAccountsState, UseAccountsActions } from './useAccounts';
export {
  DuplicateAccountError,
  isOwnStoredAccountsWrite,
  storedAccountsChange,
  VaultReadRefusedError,
  withVaultWriteLock,
} from './useAccountsMutationHelpers';
export { useStoredKeyCacheUnlock } from './useStoredKeyCacheUnlock';

// User configuration hook
export { saveBitcoinChoice, useUserConfig } from './useUserConfig';
export type {
  ToggleDeveloperNetworksOptions,
  UseUserConfigParams,
  UseUserConfigResult,
} from './useUserConfig';

// Language management hook
export { useLanguage } from './useLanguage';
export type { UseLanguageResult } from './useLanguage';

// Inactivity timeout hook
export { useInactivityTimeout } from './useInactivityTimeout';
export type {
  UseInactivityTimeoutParams,
  UseInactivityTimeoutResult,
} from './useInactivityTimeout';

// Unlock throttling (failed-password backoff, for the lock screens)
export { useUnlockThrottle } from './useUnlockThrottle';
export type { UseUnlockThrottleResult } from './useUnlockThrottle';

// Available networks hook
export { useAvailableNetworks } from './useAvailableNetworks';
export type { UseAvailableNetworksResult } from './useAvailableNetworks';

// Balance hook
export { useBalance } from './useBalance';
export type { UseBalanceParams, UseBalanceResult, BalanceLoadState } from './useBalance';
export { usePrefetchBalances } from './usePrefetchBalances';
export type { UsePrefetchBalancesParams } from './usePrefetchBalances';

// Transactions hook
export { useTransactions } from './useTransactions';
export type { UseTransactionsParams, UseTransactionsResult } from './useTransactions';

// Wait-screen gate — 400ms before a wait screen may mount, 600ms minimum once
// it has. Keeps a short wait from flickering a screen at the user.
export { useWaitGate } from './useWaitGate';
export type { UseWaitGateOptions } from './useWaitGate';
export { useWaitExit } from './useWaitExit';
export type { WaitExit } from './useWaitExit';

// Copied-confirmation state for copy buttons — the call site does the actual
// clipboard write, then calls trigger(); the hook holds `copied` for
// motionMs.feedbackHold and reverts.
export { useCopyFeedback } from './useCopyFeedback';
export type { CopyFeedbackKey, UseCopyFeedbackResult } from './useCopyFeedback';

export { useExplorerLink } from './useExplorerLink';
export { usePendingAction } from './usePendingAction';
export type { UsePendingActionResult } from './usePendingAction';
export type {
  ExplorerLinkRow,
  ExplorerLinkTranslate,
  UseExplorerLinkParams,
  UseExplorerLinkResult,
} from './useExplorerLink';

// Send transaction hook
export { usePendingActivity } from './usePendingActivity';
export type { UsePendingActivityResult } from './usePendingActivity';

export { useSendTransaction } from './useSendTransaction';
export type { UseSendTransactionParams, UseSendTransactionResult } from './useSendTransaction';

// The send flow's state (token, recipient, amount, fee, submit) — one
// implementation; mobile wraps it in a provider, the DOM calls it directly.
export { useSendFlowState } from './useSendFlowState';
export { useRecipientWarning } from './useRecipientWarning';
export type {
  UseSendFlowStateParams,
  SendFlowState,
  StartFromRequestResult,
} from './useSendFlowState';

// The NFT flow's state (recipient, transfer, burn preview, receipt) — the
// transaction hooks are the same ones both platforms always called
export { useNftFlowState } from './useNftFlowState';
export type { UseNftFlowStateParams, NftFlowState, NftSuccessKind } from './useNftFlowState';

// Completes an older wallet's mirror addresses when Developer Networks asks
export { useEnsureMirrorNetworks } from './useEnsureMirrorNetworks';

// Private-key import hook
export { useImportPrivateKey } from './useImportPrivateKey';
export type { UseImportPrivateKeyParams, UseImportPrivateKeyResult } from './useImportPrivateKey';
export { useImportWatchOnly } from './useImportWatchOnly';
export type { UseImportWatchOnlyParams, UseImportWatchOnlyResult } from './useImportWatchOnly';

export { useDAppMetadata } from './useDAppMetadata';
export type { UseDAppMetadataResult } from './useDAppMetadata';

export { useSolanaTransactionApproval } from './useSolanaTransactionApproval';
export type {
  UseSolanaTransactionApprovalParams,
  UseSolanaTransactionApprovalResult,
} from './useSolanaTransactionApproval';

// Coin market data hook (BTC + selected token detail in web/extension)
export { useCoinMarketData } from './useCoinMarketData';
export type {
  UseCoinMarketDataParams,
  UseCoinMarketDataResult,
  MarketChartPoint,
} from './useCoinMarketData';

// Verified token catalogue hook
export { useTokenCatalog } from './useTokenCatalog';
export type { UseTokenCatalogParams, UseTokenCatalogResult } from './useTokenCatalog';

// Multi-chain tokens hook
export { useMultiChainTokens } from './useMultiChainTokens';
export type {
  ChainType,
  UseMultiChainTokensParams,
  UseMultiChainTokensResult,
} from './useMultiChainTokens';

// Token search hook (used by TokenSelector in ui and ui-extension)
export { useTokenSearch } from './useTokenSearch';
export { tokenBalanceLabel, useTokenSelectList } from './useTokenSelectList';
export type { UseTokenSelectListOptions } from './useTokenSelectList';
export type { UseTokenSearchResult } from './useTokenSearch';

// Address validation hook (used by InputAddress in ui and ui-extension)
export { useAddressValidation } from './useAddressValidation';
export type {
  UseAddressValidationResult,
  UseAddressValidationParams,
} from './useAddressValidation';

// Open link hook (used by settings screens)
export { useOpenLink } from './useOpenLink';
export type { UseOpenLinkParams, UseOpenLinkResult } from './useOpenLink';
export { useDataAttribution } from './useDataAttribution';

// NFT transfer hook (shared between mobile & extension)
export { useNftTransfer } from './useNftTransfer';
export type {
  UseNftTransferParams,
  UseNftTransferResult,
  NftTransferStatus,
} from './useNftTransfer';

export { useNftBurn } from './useNftBurn';
export type { UseNftBurnParams, UseNftBurnResult, NftBurnStatus } from './useNftBurn';

// Send contacts hook (address book + own wallets for send flow)
export { useSendContacts } from './useSendContacts';

// Address book hook
export { useAddressbook, AddressbookError } from './useAddressbook';
export type {
  UseAddressbookParams,
  UseAddressbookState,
  UseAddressbookActions,
  UseAddressbookResult,
  AddressbookErrorKind,
} from './useAddressbook';

// Address book form hook (shared form logic for Add/Edit screens)
export { useAddressBookForm } from './useAddressBookForm';
export { useAddressAddPanel, useAddressEditPanel } from './useAddressBookPanel';
export { useValidationDirty } from './useValidationDirty';
export { useSettledPaymentLink, PAYMENT_LINK_SETTLE_MS } from './useSettledPaymentLink';
export { useScanClassifier } from './useScanClassifier';
export {
  solanaPaySheetAction,
  useSolanaPayRequest,
  useSolanaPayTransactionRequest,
} from './useSolanaPayTransactionRequest';
export type {
  MerchantIdentity,
  MerchantPaymentState,
  UseSolanaPayTransactionRequestParams,
  UseSolanaPayTransactionRequestResult,
} from './useSolanaPayTransactionRequest';
export { useAvatarPicker } from './useAvatarPicker';
export type { AvatarPickerTab } from './useAvatarPicker';
export type { UseAddressBookPanelResult } from './useAddressBookPanel';
export type { AddressBookFormInitial } from './useAddressBookForm';

// Avatar NFTs hook (shared between mobile & extension)
export { useAvatarNfts } from './useAvatarNfts';
export type { UseAvatarNftsParams, UseAvatarNftsResult } from './useAvatarNfts';

// Solana NFT list hook (shared between mobile, web, extension collectibles screens)
export { useAccountActivity } from './useAccountActivity';
export { useSolanaNfts } from './useSolanaNfts';
export { useHomeStaking, useStakeAccountsScreen, useStaking, useSkrStake } from './useStaking';
export type {
  UseStakeAccountsScreenResult,
  UseStakingParams,
  UseStakingResult,
} from './useStaking';
export type { UseSolanaNftsParams, UseSolanaNftsResult } from './useSolanaNfts';

// Settings panel stack hook
export { useWalletTotals, sumIncludedTotals } from './useWalletTotals';
export type { UseWalletTotalsParams, UseWalletTotalsResult } from './useWalletTotals';

export { useAccountNameDraft } from './useAccountNameDraft';
export type { UseAccountNameDraftParams, UseAccountNameDraftResult } from './useAccountNameDraft';
export { useFieldFocus } from './useFieldFocus';
export type { FieldFocus } from './useFieldFocus';
export { useSettingsPanelData } from './useSettingsPanelData';
export type { UseSettingsPanelDataParams } from './useSettingsPanelData';
export { useSettingsPanelStack } from './useSettingsPanelStack';
export type { UseSettingsPanelStackResult } from './useSettingsPanelStack';

// Anonymous usage-analytics consent
export { useAnalyticsConsent } from './useAnalyticsConsent';
export type { UseAnalyticsConsentResult } from './useAnalyticsConsent';

// Currency context (re-export for discoverability)
export { useCurrencyContext } from '../contexts';
export type { CurrencyState, CurrencyActions } from '../contexts';

// Home sub-tab order (persisted arrangement + reconciliation)
export { useHomeTabOrder, reconcileTabOrder } from './useHomeTabOrder';
export { useInstalledPowerups, resetInstalledPowerupsForTest } from './useInstalledPowerups';
export type { UseInstalledPowerupsResult } from './useInstalledPowerups';
export { usePowerupState, resetPowerupStateForTest } from './usePowerupState';
export type { PowerupStateUpdater } from './usePowerupState';
export type { UseHomeTabOrderResult } from './useHomeTabOrder';

// Derived-account scan (finds a seed's funded paths; the user picks)
export { useDerivedAccountsScan, findDerivedAccounts } from './useDerivedAccountsScan';
export type {
  UseDerivedAccountsScanOptions,
  UseDerivedAccountsScanResult,
} from './useDerivedAccountsScan';
export { useDerivedFindRows } from './useDerivedFindRows';
export { useCheckDerivables } from './useCheckDerivables';
export type { UseCheckDerivablesResult } from './useCheckDerivables';
export type { DerivedFindRow, UseDerivedFindRowsResult } from './useDerivedFindRows';

// Form state the kit renders on both platforms; the vault calls are injected
export { usePasswordConfirm } from './usePasswordConfirm';
export { useOpenAfterClosed } from './useOpenAfterClosed';
export { useSecretCopied } from './useSecretCopied';
export { usePhraseBackupSheet } from './usePhraseBackupSheet';
export type { PhraseBackupStep, UsePhraseBackupSheetResult } from './usePhraseBackupSheet';
export type { PasswordConfirmState, UsePasswordConfirmParams } from './usePasswordConfirm';
export { useNftsGrid } from './useNftsGrid';
export type { NftSpamNotice, UseNftsGridParams } from './useNftsGrid';
export { useCreateWallet } from './useCreateWallet';
export type { CreateWalletErrorWording } from './useCreateWallet';
export { useNewRecoveryPhrase } from './useNewRecoveryPhrase';
export { usePasswordStrengthLabel } from './usePasswordStrengthLabel';
export { usePendingPhrase } from './usePendingPhrase';
export { useRecoveryPhraseEntry } from './useRecoveryPhraseEntry';
export { useSetupPasswordForm } from './useSetupPasswordForm';
export type { UseSetupPasswordFormParams } from './useSetupPasswordForm';
export { useChangePassword } from './useChangePassword';
export type { UseChangePasswordParams } from './useChangePassword';

// Home shell (page index, per-page balances, offered sub-tabs, the change's owner)
export {
  useHomeShell,
  HOME_CORE_TAB_KEYS,
  blockchainIdOf,
  mapBalanceToToken,
  buildBitcoinToken,
} from './useHomeShell';
export type {
  HomeCoreTabKey,
  HomePowerupTab,
  HomeSubTabKey,
  HomeChangeCause,
  UseHomeShellParams,
  UseHomeShellResult,
} from './useHomeShell';
export { useAccountRemoval, useAccountDeleteConfirm } from './useAccountRemoval';
export type { UseAccountRemovalResult, AccountDeleteConfirm } from './useAccountRemoval';
export { useAccountAddFlow } from './useAccountAddFlow';
export { useSeedVaultListing } from './useSeedVaultListing';
export type { SeedVaultListing, SeedVaultRow } from './useSeedVaultListing';
export type {
  AccountAddFlow,
  UseAccountAddFlowOptions,
  SeedErrorKey,
  ReauthErrorKey,
  SeedVaultErrorKey,
} from './useAccountAddFlow';
export { useWaitTips } from './useWaitTips';
export type { UseWaitTipsOptions, WaitTips } from './useWaitTips';

// Private key / seed reveal panels — reveal/copy/reauth state machines
export { usePrivateKeyPanelLogic } from './usePrivateKeyPanelLogic';
export type {
  UsePrivateKeyPanelLogicParams,
  UsePrivateKeyPanelLogicResult,
} from './usePrivateKeyPanelLogic';
export { useBackupPanelLogic, SEED_WORD_MASK } from './useBackupPanelLogic';
export type { UseBackupPanelLogicParams, UseBackupPanelLogicResult } from './useBackupPanelLogic';
export { useSeedPhraseEntryLogic } from './useSeedPhraseEntryLogic';
export type {
  FocusableRef,
  UseSeedPhraseEntryLogicParams,
  UseSeedPhraseEntryLogicResult,
} from './useSeedPhraseEntryLogic';
export { useDeveloperModeToggles } from './useDeveloperModeToggles';
export type { UseDeveloperModeTogglesResult } from './useDeveloperModeToggles';
export {
  useTokenListFold,
  useTokenListFoldLabel,
  useTokenListLabels,
} from './useTokenListPreference';
export type { TokenListOption } from './useTokenListPreference';

// Home Powerups (installed-ids -> sub-tabs, and the catalogue drawer's state)
export {
  hasInstalledPowerupTab,
  useHomePowerupTabs,
  useHomePowerupsCatalog,
} from './useHomePowerups';
export type {
  UseHomePowerupTabsParams,
  UseHomePowerupsCatalogParams,
  UseHomePowerupsCatalogResult,
} from './useHomePowerups';
export { useTransactionDetailDerived } from './useTransactionDetailDerived';
export { useTransactionItemDerived } from './useTransactionItemDerived';
export type {
  TransactionItemTranslate,
  UseTransactionItemDerivedResult,
} from './useTransactionItemDerived';

// Wallets screen (aggregated total, include-in-total set, families) and its
// per-card derived-path/rescan-eligibility twin
export { useWalletsScreen, useWalletCardDerived } from './useWalletsScreen';
export type {
  UseWalletsScreenParams,
  UseWalletsScreenResult,
  UseWalletCardDerivedParams,
  UseWalletCardDerivedResult,
  WalletDerivedPath,
} from './useWalletsScreen';

export { useAmountShortcuts, AMOUNT_SHORTCUTS } from './useAmountShortcuts';
export type {
  AmountShortcutKey,
  UseAmountShortcutsParams,
  UseAmountShortcutsResult,
} from './useAmountShortcuts';

export { useNetworkPowerups, resetNetworkPowerupsCache } from './useNetworkPowerups';

// Send derivations both twins render and neither computes
export { useSendCommitState } from './useSendCommitState';
export type { SendCommitState } from './useSendCommitState';
export { useRecipientOptions } from './useRecipientOptions';
export type { UseRecipientOptionsParams, UseRecipientOptionsResult } from './useRecipientOptions';
export { useFiatLine } from './useFiatLine';
export { useTotalNote } from './useTotalNote';
export { useDeferredFeeEstimate } from './useDeferredFeeEstimate';
export { useHeldSheetSize } from './useHeldSheetSize';

// The confirmation window's state, controls and receipt, read by both hosts
export { useSignatureRequestHost } from './useSignatureRequestHost';
export type { SignatureRequestHost } from './useSignatureRequestHost';

// The Sign-In With Solana message an approval previews, built as it is signed
export { useSignInMessage } from './useSignInMessage';

// What a dApp approval signs with, and what it reads from a message's bytes
export { useSolanaDAppSigner } from './useSolanaDAppSigner';
export type { SolanaDAppSigner } from './useSolanaDAppSigner';
export {
  isSeedVaultCancel,
  mwaTransactionsPreview,
  useMwaDeauthorize,
  useMwaSigner,
} from './useMwaSigner';
export type { MwaSigner } from './useMwaSigner';
export { useDAppMessageReading } from './useDAppMessageReading';
