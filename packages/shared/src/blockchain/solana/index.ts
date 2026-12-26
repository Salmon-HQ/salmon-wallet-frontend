// Solana Account
export { SolanaAccount } from './solana-account';
export type { SolanaAccountOptions, SolanaBalance, SolanaSigningKey } from './solana-account';
export { SolanaReadAccount } from './solana-read-account';
export type { SolanaReadAccountOptions } from './solana-read-account';
export { WatchOnlySolanaAccount } from './watch-only-solana-account';
export type { WatchOnlySolanaAccountOptions } from './watch-only-solana-account';

// Factory functions and utilities
export {
  createSolanaAccount,
  createSolanaAccountFromKeyPair,
  createSolanaAccountFromSecretKey,
  createWatchOnlySolanaAccount,
  createSeedVaultSolanaAccount,
  deriveSolanaAccounts,
  generateKeyPair,
  getSolanaDerivationPath,
  SOLANA_COIN_TYPE,
  SOLANA_NETWORKS,
} from './factory';
export type { CreateSolanaAccountOptions, DeriveSolanaAccountsOptions } from './factory';

// Networks
export { SOLANA_TRANSACTION_VERSION, solanaRpcFor, transactionVersionFor } from './networks';
export { USDC_DECIMALS, USDC_MINT_BY_NETWORK } from './known-mints';

// Solana Pay transfer requests (the wallet asks and pays on the standard)
export {
  TRANSFER_REQUEST_MEMO_MAX_BYTES,
  encodeTransferRequest,
  isTransferRequestUri,
  parseTransferRequest,
} from './transfer-request';
export type {
  TransferRequest,
  TransferRequestParseReason,
  TransferRequestParseResult,
} from './transfer-request';
// Solana Pay transaction requests (a merchant builds the transaction, spec 043)
export {
  TransactionRequestError,
  fetchMerchantDetails,
  fetchMerchantTransaction,
  parseTransactionRequestLink,
  setMerchantFetch,
  SOLANA_PAY_ERROR_KEY,
} from './transaction-request';
export type {
  TransactionRequestLink,
  TransactionRequestLinkResult,
  TransactionRequestRefusal,
  MerchantDetails,
  MerchantTransactionResponse,
} from './transaction-request';
export {
  assertReceivedTransactionSignable,
  opensWithAdvanceNonce,
  prepareMerchantTransaction,
} from './transaction-request-checks';
export type { PreparedMerchantTransaction } from './transaction-request-checks';
export { findTransferRequestSettlement } from './transfer-request-settlement';
export type {
  TransferRequestSettlement,
  TransferRequestSettlementQuery,
} from './transfer-request-settlement';

// Transfer functions
export {
  createTransfer,
  createSolTransaction,
  createSplTransaction,
  estimateFee,
  calculateTransferFee,
  requiresMemo,
  SOL_ADDRESS,
} from './transfer';
// Note: applyDecimals, removeDecimals, isNativeSol are now canonical in utils/
export type {
  TransferOptions,
  TransferResult,
  EstimateFeeOptions,
  TransferFeeInfo,
} from './transfer';

// NFT functions
export {
  getAll as getAllNfts,
  getAllPaginated as getAllNftsPaginated,
  getAllGroupedByCollection,
  getNftByAddress,
  getCollections,
  getNftsByCollection,
  getNftsWithoutCollection,
  isCollection,
  isMoreThanOne,
  isBlacklisted,
} from './nft';
// NFT types are defined in types/nft.ts — import from there directly

// Domain name services
export {
  getSnsDomain,
  resolveSnsDomain,
  isSnsDomain,
  SolDomainPausedError,
  getAllDomain,
  resolveAllDomain,
  getDomain,
  getDomainFromPublicKey,
  getPublicKeyFromDomain,
} from './domains';

// Transaction history functions
export {
  getRecentTransactions,
  isTransferTransaction,
  isNftTransaction,
  isSuccessful,
  isFailed,
  getNetTokenAmount,
  getInvolvedTokens,
  getTransactionDate,
  getTimeAgo,
  isStakingTransaction,
  isTokenMintOrBurn,
} from './transactions';
// Note: getExplorerUrl, getSolscanUrl are now canonical in utils/
export type {
  // Solana transaction types
  SolanaTransactionPaging,
  SolanaTransactionListResponse,
  GetSolanaTransactionsFn,
  // Re-exported from API service (backend-transformed format)
  SolanaTransaction,
  SolanaTransactionsResponse,
  SolanaPagingParams,
  TransactionTokenAmount,
  TransactionFee,
  TransactionType,
  TransactionDisplayStatus,
} from './transactions';

// Validation functions
export { validateDestinationAccount } from './validation';
// Noventia recipient check (the send review)
export {
  NOVENTIA_API_HOST_PATTERN,
  checkRecipientOutcome,
  isRecipientCheckEnabled,
  prewarmNoventiaConnection,
} from './noventia-recipient';
export type {
  NoventiaProof,
  RecipientAdvice,
  RecipientCheckAccess,
  RecipientCheckOutcome,
  RecipientNote,
} from './noventia-recipient';
export type {
  ValidationResult,
  ValidationResultType,
  ValidationResultCode,
  AddressType,
} from './validation';

// OCMS (Off-Chain Message Signing) v1
export {
  buildOffchainMessageV1,
  signOffchainMessage,
  verifyOffchainMessage,
  parseOffchainMessageV1,
} from './offchain-message';
export type { SignedOffchainMessage } from './offchain-message';

// A compiled transaction message as a dApp sends it
export {
  buildTransactionFromEncodedMessage,
  emptySignatureMap,
  isTransactionLookalike,
  serializeSignedTransactionFromApproval,
  TransactionLookalikeMessageError,
  UnsupportedTransactionVersionError,
} from './compiled-message';
export type { ParsedSolanaTransaction } from './compiled-message';

// Sign-In-With-Solana (`solana:signIn`)
export {
  assertSiwsTextBoundToOrigin,
  buildSiwsMessageText,
  getSiwsDomain,
  prepareSignInMessage,
  signSiwsMessage,
  SiwsDomainMismatchError,
} from './sign-in';
export type {
  PreparedSignInMessage,
  ResolvedSiwsFields,
  SignedSignInMessage,
  SolanaSignInInputFields,
} from './sign-in';

// Pre-signature transaction effect preview (balance/approval derivation)
export {
  U64_MAX,
  classifyApprovalScope,
  decodeAccountState,
  deriveEffects,
  previewTransactionEffects,
  readTransactionReach,
} from './simulation';
export type {
  AccountState,
  ApprovalGrant,
  ApprovalScope,
  DerivationInput,
  EffectDetails,
  Effects,
  MintState,
  NoEffect,
  PreviewOptions,
  ResolveSymbolFn,
  SolChange,
  TokenAccountState,
  BatchItemReading,
  TokenChange,
  TransactionEffects,
  TransactionReach,
  TransactionWouldFail,
  UndeterminedEffects,
  UndeterminedReason,
} from './simulation';

// Cold-start-safe signature status lookup (background pending-transaction poller)
export { getSolanaSignatureOutcomes, BLOCKHASH_EXPIRY_CEILING_MS } from './signature-status';
export type {
  SignatureOutcome,
  SignatureOutcomeLookup,
  SignatureOutcomeQuery,
} from './signature-status';

export {
  signBytesWith,
  signTransactionWith,
  signTransactionsWith,
  type SolanaSigner,
} from './signing';
export {
  createSeedVaultSigner,
  registerSeedVault,
  releaseSeedVaultAccess,
  SeedVaultError,
  isSeedVaultError,
  type SeedVaultBridge,
  type SeedVaultFailure,
  type SeedVaultRegistration,
} from './seed-vault-signer';
export { confirmSolanaSignature, sendExpectingOutcome, SolanaOutcomeUnknownError } from './confirm';
