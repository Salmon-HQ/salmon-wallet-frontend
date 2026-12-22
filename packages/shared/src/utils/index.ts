// URL utilities
export { normalizeIpfsUrl, DEAD_DOMAINS, getExplorerUrl, getSolscanUrl, formatOrigin } from './url';
// Store update gate: is the installed app older than the published minimum?
export {
  isUpdateRequired,
  isBelowVersion,
  parseVersion,
  readMinimumVersion,
} from './store-release';
export type { StorePlatform } from './store-release';
export {
  approveSolanaSignIn,
  approveSolanaSignMessage,
  approveSolanaSignOffchainMessage,
  approveSolanaTransactionRequest,
  buildTransactionFromEncodedMessage,
  decodeDAppMessage,
  getDAppTransactionRequestSummary,
  isTransactionLookalike,
  loadSolanaTransactionApprovalDetails,
  parseOffchainMessageForApproval,
  previewSolanaApprovalEffects,
  serializeSignedTransactionFromApproval,
  TransactionLookalikeMessageError,
  UnsupportedTransactionVersionError,
  readSolanaBatch,
} from './dapp-approval';
export type { SolanaTransactionApprovalDetails } from './dapp-approval';
export {
  encodeMwaAuthToken,
  isMwaAuthorizationValid,
  MWA_MAX_PAYLOADS,
  mwaAuthorizedAccount,
  mwaChainToNetworkId,
  mwaDeauthorizeOrigin,
  mwaDisplayName,
  mwaIconUrl,
  mwaIdentityOrigin,
  mwaNetworkSwitch,
  mwaPrecheck,
  newMwaAuthToken,
  toSignAllTransactionsRequest,
  toSignAndSendRequest,
  withSignature,
  isInsecureOrigin,
} from './mwa';
export type { MwaFailReason, MwaPrecheck, MwaSendOptions } from './mwa';
export { mwaSignAndSend, mwaSignIn, mwaSignMessages, mwaSignTransactions } from './mwa-sign';
export type { MwaSignInResult } from './mwa-sign';
export {
  batchItemReadingText,
  dappTransactionDisplay,
  dappTransactionGate,
  formatSigningAccount,
  simulatedMovementLine,
  UNDETERMINED_REASON_KEYS,
} from './dapp-transaction-display';
export type { DAppTransactionDisplayInput } from './dapp-transaction-display';

// Account utilities
export {
  getPathIndex,
  getBlockchainFromNetworkId,
  getChainDisplayName,
  getAccountBlockchainType,
  isSolanaAccount,
  isSignableSolanaAccount,
  isSignableAccount,
  isBitcoinAccount,
  isEthereumAccount,
  generateAccountId,
  generateAccountName,
  createBlockchainAccountForNetwork,
  createBlockchainAccountFromPrivateKey,
  createBlockchainAccountForWatchOnly,
  createBlockchainAccountForSeedVault,
  collectSolanaAddresses,
  buildNetworkListFromAccount,
  getAccountKeysForNetwork,
  getAccountAddress,
  getActiveSolanaApprovalAccount,
  mainnetReceiveAddresses,
} from './account';

// Active selection — the network and slot a wallet can be read on
export {
  getHeldNetworkIds,
  getHeldPathIndex,
  isSlotResolved,
  resolveActiveSlot,
} from './active-selection';
export type { ActiveSlot, PreferredSlot } from './active-selection';

// Account secret / vault serialization
export {
  toAccountSecret,
  toStoredSecret,
  buildSecretVault,
  getAccountMnemonic,
  isWatchOnlyAccount,
  seedVaultAccessToRelease,
  isSeedVaultAccount,
  sealAccountSecret,
} from './account-secret';
export type { StoredSecret, SecretVault } from './account-secret';

// Recovery-phrase check
export { buildPhraseQuiz, PHRASE_QUIZ_OPTIONS, PHRASE_QUIZ_QUESTIONS } from './phrase-quiz';
export type { PhraseQuizQuestion } from './phrase-quiz';

// Native-fee requirements
export {
  getRequiredSol,
  getSolShortfall,
  SOLANA_BASE_FEE_LAMPORTS,
  SOLANA_TOKEN_ACCOUNT_RENT_LAMPORTS,
} from './sol-fees';
export type { SolRequirementParams } from './sol-fees';

// Avatar utilities
export {
  getAvatar,
  getRandomAvatar,
  getInitials,
  AVATAR_BASE_URL,
  PRESET_AVATAR_COUNT,
  PRESET_AVATAR_URLS,
} from './avatar';

// Address utilities
export { chunkAddress, getShortAddress, truncateHash, truncatedAddress } from './address';
export { classifyTransactionError, describeTransactionError } from './transaction-errors';
export type { TransactionFailure } from './transaction-errors';
export { sendFailureReport } from './send-failure-report';
export type { SendFailureReport } from './send-failure-report';
export { sanitizeDecimalInput } from './decimal-input';

// How a pasted recovery phrase lays out across one-word boxes. Shared so the
// mobile grid, the DOM grid and both paste buttons cannot disagree.
export { distributePhrase, splitPhrase, LONG_PHRASE, SHORT_PHRASE } from './seed-phrase';
export type { DistributedPhrase } from './seed-phrase';

// Clipboard utilities (web only - use expo-clipboard for native)
export { copyToClipboard, pasteFromClipboard } from './clipboard';
export { SECRET_CLIPBOARD_CLEAR_MS, createSecretClipboard } from './secret-clipboard';
export type { SecretClipboard, SecretClipboardPlatform } from './secret-clipboard';

// Responsive scaling utilities
export { DESIGN_WIDTH, DESIGN_HEIGHT, s, vs, ms, mvs } from './scaling';

// Formatting utilities
export {
  // Types
  type LabelType,
  type Currency,
  // Constants
  hiddenValue,
  // Amount formatting
  formatAmount,
  formatBaseUnits,
  formatTokenAmount,
  formatTokenAmountSignificant,
  showAmount,
  showValue,
  // Percentage utilities
  isPositive,
  isNegative,
  isNeutral,
  getLabelValue,
  formatPercentage,
  showPercentage,
  // Currency formatting
  formatCurrency,
  // Change formatting
  showAbsoluteChange,
  // Display formatting
  formatLargeNumber,
  formatUSD,
  formatRawAmount,
  formatTokenBalance,
  formatUsdPrecise,
  formatAmountWithSymbol,
  formatPercentageCompact,
  formatPercent,
  formatSolFee,
  // Balance/price display formatting
  formatBalance,
  formatPercentChange,
  // Price performance
  isPositivePerformance,
} from './formatting';
export { tokenRowDisplay } from './token-row-display';

// Decimal & unit conversion utilities
export {
  // Constants
  SATOSHIS_PER_BTC,
  WEI_PER_ETH_BIGINT,
  // Generic conversions
  applyDecimals,
  removeDecimals,
  parseAmount,
  withinDecimals,
  isSendableAmount,
  // ETH conversions
  ethToWei,
  weiToEth,
  weiToEthNumber,
  // BTC conversions
  btcToSatoshis,
  satoshisToBtc,
  toBaseUnits,
  fromBaseUnits,
  resolveUiAmount,
} from './decimals';

// Token utilities
export {
  // Token search
  filterTokensLocally,
  // CoinGecko
  KNOWN_COINGECKO_IDS,
  lookupCoingeckoId,
  hexToBalance,
  formatERC20TokenBalance,
  mergeTokenLists,
  getTokenKey,
  // ETH constants
  ETH_CONSTANTS,
  ETH_ADDRESS,
  ETH_ADDRESS_ALT,
  ERC20_ABI,
  // Native token checks
  isNativeSol,
  isNativeEth,
  // Ethereum transfer token types & factories
  type TokenType,
  type TransferToken,
  createNativeToken,
  createERC20Token,
  createERC721Token,
  createERC1155Token,
  // Feature badge colors
  DEFAULT_FEATURE_COLORS,
} from './tokens';

// Currency formatting utilities
export {
  getCurrencySymbol,
  getCurrencyLabel,
  formatFiatValue,
  formatFiatPrice,
  formatFiatLarge,
  formatFiatChange,
  formatFiatPrecise,
  formatFiatIntl,
  roundToCurrency,
} from './currency-formatting';

// Date utilities
export {
  formatRelativeTime,
  formatDate,
  formatTime,
  formatDateTime,
  formatBlockNumber,
  formatRelativeTimeCompact,
} from './date';

// Balance decoration & calculation utilities
export {
  // Types
  type TokenBalance,
  type TokenBalanceWithPrice,
  type WalletBalance,
  // Constants
  SOL_CONSTANTS,
  LAMPORTS_PER_SOL,
  // Bigint helpers
  isZeroBalance,
  compareBalances,
} from './balance';

// Cache utilities
export { SmartCache } from './cache';
export type { SmartCacheOptions } from './cache';

// Platform detection utilities
export { isReactNative, isWebEnvironment, isExtension } from './platform';

// Network utilities
export {
  MAINNET_NETWORK_ID,
  MIRROR_NETWORK_IDS,
  sortNetworks,
  getNetworkLabel,
  getNetworkName,
  isMainnetNetworkId,
  getMainnetSibling,
  visibleNetworkIds,
  getChainSelectorTrigger,
  getChainSelectorOptions,
  getChainSelectorTabs,
  isNetworkChosen,
} from './network';
export type {
  VisibleNetworkIdsParams,
  ChainSelectorTrigger,
  ChainSelectorOption,
  ChainSelectorTab,
  ChainSelectorState,
} from './network';

// Validation utilities
export { VALIDATION_MESSAGES, getValidationState, getMessageType } from './validation';

// Transaction transform utilities
export {
  transformSolanaTransaction,
  transformMultichainTransaction,
  getTransactionDescription,
} from './transactions';

// Content loader (platform-split: native uses react-content-loader/native, web uses SVG)
export { ContentLoader, Rect, Circle } from './content-loader';

// NFT utilities
export {
  isImageContent,
  isSvgImage,
  isAnimatedImage,
  solanaNftToNftData,
  canonicalNftToSolanaNftData,
  isFrozenNft,
  isSolanaNft,
  isBitcoinNft,
  getSatRarityColor,
} from './nft';

// Unlock throttling (failed-password backoff)
export {
  getUnlockPenalty,
  recordFailedUnlock,
  clearUnlockPenalty,
  unlockDelayMs,
  UNLOCK_FREE_ATTEMPTS,
  UNLOCK_DELAY_SCHEDULE_MS,
  UnlockThrottledError,
  passwordCheckErrorKey,
} from './unlock-throttle';
export type { UnlockPenalty } from './unlock-throttle';

// Legacy migration (v2 -> v3)
export { migrateLegacyWallets } from './legacy-migration';
export type { MigrationDeps, MigrationResult } from './legacy-migration';

// Price constants & helpers
export { BLOCKCHAIN_TO_COINGECKO, PERIOD_TO_DAYS, coinInfoToMarketData } from './price-constants';

// Legacy local blockchain config helpers.
// Backend `/v1/networks` is the runtime source of truth for enablement.
export { ENABLED_BLOCKCHAINS, isBlockchainEnabled } from '../config';

export { readNetworkId } from './network-display';

// Derived-accounts scanning utilities (shared between mobile and extension)
export {
  // Constants
  GAP_LIMIT,
  NETWORK_DISPLAY,
  // Types
  type NetworkDisplayInfo,
  type DerivedAccountInfo,
  type ScanDerivedAccountsResult,
  // Functions
  getAccountFunds,
  getScanNetworks,
  getMirrorNetworks,
  getScanNetworksWithMirrors,
  ensureMirrorNetworks,
  formatDerivedAccountBalance,
  scanDerivedAccounts,
} from './derived-accounts';
export { ACTIVITY_FILTER_KEYS, GROUP_LABEL_KEYS, groupByDay, matchesFilter } from './activity-rows';
export { balanceCues } from './balance-cues';
export type { BalanceCue, BalanceCues } from './balance-cues';
export {
  CONFIRMATION_CONFIG,
  CONFIRMATION_LABEL_KEYS,
  COUNTERPARTY_ADDRESS_CHARS,
  STATUS_LABEL_KEYS,
  TYPE_LABEL_KEYS,
  describeTransactionRow,
  transactionCounterparty,
  transactionStatusDisplayFor,
  transactionTypeDisplayFor,
  withPlatformGlyphs,
  transactionVerbKey,
} from './transaction-display';
export type {
  ConfirmationTone,
  TransactionSentence,
  TransactionStatusDisplay,
  TransactionStatusGlyph,
  TransactionTypeDisplay,
  TransactionTypeGlyph,
} from './transaction-display';
export { groupWalletFamilies } from './wallet-cards';
export type { WalletFamily } from './wallet-cards';
export { MAX_RECENTS, recipientOptions } from './recipient-options';
export type { RecipientOption, RecipientOptions } from './recipient-options';
export { RESAMPLE_POINTS, buildLinePath, getDataBounds, resampleYs } from './price-chart-path';
export type { ChartBounds } from './price-chart-path';
export { APPEARANCE_OPTIONS, appearanceRows } from './appearance-options';
export type { AppearanceRow } from './appearance-options';
export type { AppearanceOption } from './appearance-options';
export type { ActivityFilter, ActivityGroup, ActivityRow } from './activity-rows';
export type {
  // NftAttribute is exported from blockchain/solana/nft
  SolanaNftFromHelius,
  NftSectionKey,
  NftSection,
  NftsBySection,
} from './nft';
export {
  ACCOUNT_ADD_METHODS,
  accountAddMethods,
  ACCOUNT_ADD_STEP_TITLE_KEYS,
  ACCOUNT_ADD_STEP_SUBTITLE_KEYS,
} from './account-add-panel-copy';
export type { AccountAddMethodId, AccountAddMethodCopy } from './account-add-panel-copy';
export { buildTransactionDeveloperSections } from './transaction-developer-rows';
export type {
  TransactionDeveloperRow,
  TransactionDeveloperSection,
  TransactionDeveloperTranslate,
} from './transaction-developer-rows';

export {
  EMPTY_POWERUP_ALLOWLIST,
  parsePowerupSwitches,
  toPowerupAllowlist,
  allowlistForDevice,
} from './powerup-switches';
export type { DeviceCapability, PowerupAllowlist } from './powerup-switches';
export { powerupFactRows } from './powerup-facts';
export { overflowEdges } from './overflow-edges';
export type { OverflowEdges, OverflowEdgesInput } from './overflow-edges';

// What a scanned or pasted payload is (the mobile scanner and the DOM paste field)
export { classifyScanPayload, readSettledPaymentLink } from './scan-payload';
export { isSendRequestUnderfunded, sendRequestReviewRows } from './send-request-review';
export type { SendRequestReviewRow } from './send-request-review';
export { sendReceiptRows } from './send-receipt-rows';
export type { ScanClassification, SettledPaymentLink } from './scan-payload';

export { stakeAccountCards, stakingSummary, STAKED_SOL_KEY, STAKED_SKR_KEY } from './staking';
export type { StakingSummary } from './staking';
export {
  DEFAULT_TOKEN_LIST_PREFERENCE,
  foldTokenList,
  normalizeTokenListPreference,
  TOKEN_LIST_COUNT_PRESETS,
  TOKEN_LIST_MIN_VALUE_PRESETS,
} from './token-list-fold';
export type { TokenListPreference } from './token-list-fold';
export { stakeAccountsBlocks, stakingSectionBlocks } from './staking-blocks';
export { powerupBadgeTier } from './powerup-badge-tier';
export type { PowerupBadgeLook } from './powerup-badge-tier';
export { createPersistedStore } from './persisted-store';
export { DuplicateAccountError, findStoredClash } from './stored-clash';
export type { TokenSelectorToken } from './tokens';
