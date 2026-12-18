export * from './solana';
export * from './bitcoin';
// Note: ethereum exports have name collisions with solana/bitcoin (e.g. createTransferTransaction)
// Import from './ethereum' directly: import { ... } from '@salmon/shared/blockchain/ethereum';
export * as ethereum from './ethereum';
export type { EthereumAccount } from './ethereum';
export type { SolanaRpc, SolanaRpcSubscriptions } from './solana/networks';
export type { AccountChange } from './solana/simulation-types';
export { fetchAndMergeNetworkConfigs } from './network-configs';
