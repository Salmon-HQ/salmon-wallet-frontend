/**
 * A blockchain account for a network, built by that chain's creator and wired
 * to the API functions it reads through.
 *
 * @module factories/blockchain-account
 */

import bs58 from 'bs58';
import {
  BITCOIN_NETWORKS,
  createBitcoinAccount,
  createSeedVaultSolanaAccount,
  createSolanaAccount,
  createSolanaAccountFromSecretKey,
  createWatchOnlySolanaAccount,
  ethereum,
  fetchAndMergeNetworkConfigs,
  SOLANA_NETWORKS,
} from '../blockchain';
import {
  bitcoinApiFunctions,
  ethereumApiFunctions,
  isBackendNetworkEnabled,
  solanaApiFunctions,
} from '../api';
import { getBlockchainFromNetworkId } from '../config';
import type { AccountSecret, BlockchainAccount } from '../types';

const { createEthereumAccount, ETHEREUM_NETWORKS } = ethereum;

/**
 * Creates a blockchain account for a specific network.
 * Routes to the appropriate blockchain factory based on the network ID.
 *
 * @param networkId - The network identifier (e.g., 'solana-mainnet', 'bitcoin-testnet')
 * @param mnemonic - BIP39 mnemonic phrase
 * @param index - Account derivation index
 * @returns Promise resolving to the blockchain account, or null if network not found
 */
export async function createBlockchainAccountForNetwork(
  networkId: string,
  mnemonic: string,
  index: number
): Promise<BlockchainAccount | null> {
  await fetchAndMergeNetworkConfigs();

  // Backend network catalog is the source of truth.
  if (!(await isBackendNetworkEnabled(networkId))) {
    console.warn(`Blockchain disabled for network: ${networkId}`);
    return null;
  }

  const blockchainType = getBlockchainFromNetworkId(networkId);

  switch (blockchainType) {
    case 'bitcoin': {
      const network = BITCOIN_NETWORKS[networkId];
      if (!network) {
        console.warn(`Unknown Bitcoin network: ${networkId}`);
        return null;
      }
      return createBitcoinAccount({ network, mnemonic, index, apiFunctions: bitcoinApiFunctions });
    }

    case 'ethereum': {
      const network = ETHEREUM_NETWORKS[networkId];
      if (!network) {
        console.warn(`Unknown Ethereum network: ${networkId}`);
        return null;
      }
      return createEthereumAccount({
        network,
        mnemonic,
        index,
        apiFunctions: ethereumApiFunctions,
      });
    }

    case 'solana':
    default: {
      const network = SOLANA_NETWORKS[networkId];
      if (!network) {
        console.warn(`Unknown Solana network: ${networkId}`);
        return null;
      }
      return createSolanaAccount({ network, mnemonic, index, apiFunctions: solanaApiFunctions });
    }
  }
}

/**
 * Builds a blockchain account from an imported private key.
 *
 * Only Solana is supported: Bitcoin and Ethereum export key material in
 * formats of their own (WIF, 32-byte hex) that the import UI does not accept,
 * so pretending to handle them here would produce an account that fails at
 * signing time rather than at import time.
 *
 * @param networkId - Solana network the key is being imported on
 * @param privateKey - Base58-encoded 64-byte ed25519 secret key
 * @returns The Solana account controlled by that key
 * @throws When the network is unknown, not a Solana network, or disabled
 */
export async function createBlockchainAccountFromPrivateKey(
  networkId: string,
  privateKey: string
): Promise<BlockchainAccount> {
  await fetchAndMergeNetworkConfigs();

  if (getBlockchainFromNetworkId(networkId) !== 'solana') {
    throw new Error(`Private key import is not supported for network: ${networkId}`);
  }

  const network = SOLANA_NETWORKS[networkId];
  if (!network) {
    throw new Error(`Unknown Solana network: ${networkId}`);
  }

  // The key is stored base58-encoded (the same form the wallet exports), so it
  // is decoded here rather than kept as bytes in the vault — bytes would
  // serialise to a JSON object of numbered keys and quietly change the vault
  // format for every existing user.
  return createSolanaAccountFromSecretKey(network, bs58.decode(privateKey), 0, solanaApiFunctions);
}

/**
 * Creates a watch-only blockchain account for an address the wallet does not
 * hold the key to.
 *
 * @param networkId - Solana network the address is watched on
 * @param watchedAddress - Base58 Solana address
 * @returns A read-only account for that address
 * @throws When the network is unknown, not a Solana network, or disabled
 */
export async function createBlockchainAccountForWatchOnly(
  networkId: string,
  watchedAddress: string
): Promise<BlockchainAccount> {
  await fetchAndMergeNetworkConfigs();

  if (getBlockchainFromNetworkId(networkId) !== 'solana') {
    throw new Error(`Watch-only import is not supported for network: ${networkId}`);
  }

  const network = SOLANA_NETWORKS[networkId];
  if (!network) {
    throw new Error(`Unknown Solana network: ${networkId}`);
  }

  return createWatchOnlySolanaAccount(network, watchedAddress, solanaApiFunctions);
}

/**
 * Builds the Solana account for a Seed Vault wallet. Seed Vault holds Solana
 * keys only, so any other network is refused.
 */
export async function createBlockchainAccountForSeedVault(
  secret: Extract<AccountSecret, { kind: 'seedVault' }>
): Promise<BlockchainAccount> {
  await fetchAndMergeNetworkConfigs();

  const network = SOLANA_NETWORKS[secret.networkId];
  if (getBlockchainFromNetworkId(secret.networkId) !== 'solana' || !network) {
    throw new Error(`Seed Vault holds Solana keys only, not: ${secret.networkId}`);
  }

  return createSeedVaultSolanaAccount(network, secret, solanaApiFunctions);
}
