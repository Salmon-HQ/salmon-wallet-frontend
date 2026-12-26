/**
 * The networks a wallet's accounts are derived for: the mainnets the scan
 * covers and their mirrors, as far as the backend catalog enables them.
 *
 * @module factories/scan-networks
 */

import { getEnabledNetworkIds } from '../api';
import { fetchAndMergeNetworkConfigs } from '../blockchain';
import { MIRROR_NETWORK_IDS } from '../utils';

/**
 * Mainnet networks to scan and create accounts for.
 * Backend catalog decides which of these candidates are actually enabled.
 */
const SCAN_NETWORK_CANDIDATES: readonly string[] = [
  'solana-mainnet',
  'bitcoin-mainnet',
  'ethereum-mainnet',
] as const;

/** The scan's mainnets that the backend catalog enables. */
export async function getScanNetworks(): Promise<string[]> {
  await fetchAndMergeNetworkConfigs();
  const enabledNetworkIds = new Set(await getEnabledNetworkIds());

  return SCAN_NETWORK_CANDIDATES.filter((networkId) => enabledNetworkIds.has(networkId));
}

/** Each enabled mainnet mapped to its mirror, where the catalog enables both. */
export async function getMirrorNetworks(): Promise<Record<string, string>> {
  await fetchAndMergeNetworkConfigs();
  const enabledNetworkIds = new Set(await getEnabledNetworkIds());

  return Object.fromEntries(
    Object.entries(MIRROR_NETWORK_IDS).filter(
      ([source, target]) => enabledNetworkIds.has(source) && enabledNetworkIds.has(target)
    )
  );
}

/**
 * Every network a freshly created wallet should hold: the mainnets the scan
 * covers plus each of their mirrors.
 *
 * Onboarding has always derived both halves so a later flip of the developer
 * flag finds the addresses already there; this is that same list, named once
 * so the add-account panel and the derived-account import cannot drift from
 * it.
 */
export async function getScanNetworksWithMirrors(): Promise<string[]> {
  const [scanNetworks, mirrors] = await Promise.all([getScanNetworks(), getMirrorNetworks()]);
  return [...scanNetworks, ...scanNetworks.map((id) => mirrors[id]).filter(Boolean)];
}
