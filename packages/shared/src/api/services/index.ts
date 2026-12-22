/**
 * API Services
 *
 * Core adapter services for connecting to the Salmon backend API.
 *
 * Services re-exported from this barrel:
 * - Price Service (./price)
 * - Exchange Rates Service (./exchange-rates)
 * - Token Service (./tokens)
 * - NFT Burn Service (./nft-burn)
 * - Bitcoin Service (./bitcoin)
 * - Solana Service (./solana)
 * - DApp Service (./dapp)
 * - Ethereum Service (./ethereum)
 * - Solana NFT Service (./solana-nft)
 * - Network Service (./network)
 */

// ============================================================================
// Price Service
// ============================================================================

export {
  // Functions
  getMarketChart,
  getContractMarketChart,
  getTokenMarketChart,
  getCoinInfo,
  getContractCoinInfo,
  getTokenCoinInfo,
} from './price';

// ============================================================================
// Exchange Rates Service
// ============================================================================

export { getExchangeRates, FALLBACK_RATES } from './exchange-rates';

// ============================================================================
// Token Service
// ============================================================================

export {
  // Functions
  getTokenList,
  searchTokens,
} from './tokens';

// ============================================================================
// NFT Burn Service
// ============================================================================

export {
  // Functions
  createBurnTransaction,
} from './nft-burn';

export { createNftTransferTransaction, type TransferNftParams } from './nft-transfer';

// ============================================================================
// Bitcoin Service
// ============================================================================

export {
  // DI adapters (transfer)
  fetchUtxos,
  fetchTransactionHex,
  broadcastTransaction,
  // DI adapters (account)
  fetchBitcoinAccountBalance,
  fetchBitcoinAccountRecentTransactions,
  bitcoinApiFunctions,
} from './bitcoin';

// ============================================================================
// Solana Service
// ============================================================================

export {
  // Types - Transaction (backend-transformed format)
  // Note: SolanaTransaction uses TransactionTokenAmount, TransactionFee,
  // TransactionDisplayStatus, TransactionType from types/transaction.ts
  type SolanaTransaction,
  // Types - Transaction (legacy/raw format for blockchain module)
  type SolanaTokenTransfer,
  type SolanaNativeTransfer,
  type SolanaAccountData,
  type SolanaInstruction,
  type SolanaTransactionStatus,
  type SolanaTransactionType,
  // Types - Pagination
  type SolanaPagingParams,
  type SolanaTransactionsResponse,
  // Functions - Transactions
  getSolanaTransactions,
  // DI adapter
  solanaApiFunctions,
} from './solana';

// ============================================================================
// DApp Service
// ============================================================================

export {
  // Functions
  getMetadata as getDappMetadata,
} from './dapp';

// ============================================================================
// Ethereum Service (ERC-20 Token Detection)
// ============================================================================

export {
  // Types
  type AlchemyTokenBalance,
  type AlchemyTokenMetadata,
  type DetectedERC20Token,
  // Functions
  getERC20TokenBalances,
  getTokenMetadataBatch,
  // DI adapter (account)
  ethereumApiFunctions,
} from './ethereum';

// ============================================================================
// Solana NFT Service
// ============================================================================

export {
  // Functions
  getSolanaNfts,
  type SolanaNftPageWalk,
} from './solana-nft';

// ============================================================================
// Network Service
// ============================================================================

export {
  // Functions
  getNetworks,
  getNetwork,
  getEnabledNetworkIds,
  isBackendNetworkEnabled,
} from './network';

// ============================================================================
// Powerups availability (spec 018)
// ============================================================================

export { getPowerupAvailability } from './powerups';
export type { PowerupAvailabilityEntry } from './powerups';

// ============================================================================
// Store release (the mobile store update gate)
// ============================================================================

export { STORE_RELEASE_URL, readPublishedStoreRelease } from './store-release';

// ============================================================================
// Staking Service (read-only)
// ============================================================================

export { getStakeAccounts, getSkrStake } from './staking';
export type {
  StakeAccount,
  StakeAccountsResponse,
  StakeState,
  SkrPosition,
  SkrStakeResponse,
} from './staking';
