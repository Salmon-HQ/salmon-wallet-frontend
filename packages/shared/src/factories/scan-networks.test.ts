import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMirrorNetworks, getScanNetworks, getScanNetworksWithMirrors } from './scan-networks';

const mockEnabled = vi.fn<() => Promise<string[]>>();

vi.mock('../api/services/network', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getEnabledNetworkIds: () => mockEnabled(),
}));
vi.mock('../blockchain/network-configs', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchAndMergeNetworkConfigs: async () => undefined,
}));

describe('scan networks', () => {
  beforeEach(() => {
    // Ethereum's mirror is off in the catalog; Bitcoin is off altogether.
    mockEnabled.mockResolvedValue([
      'solana-mainnet',
      'solana-devnet',
      'ethereum-mainnet',
      'bitcoin-testnet',
    ]);
  });

  it('keeps the mainnets the catalog enables', async () => {
    expect(await getScanNetworks()).toEqual(['solana-mainnet', 'ethereum-mainnet']);
  });

  it('pairs a mainnet with its mirror only when the catalog enables both', async () => {
    expect(await getMirrorNetworks()).toEqual({ 'solana-mainnet': 'solana-devnet' });
  });

  it('lists the mainnets, then each mirror: the same list as both halves joined', async () => {
    const joined = [...(await getScanNetworks()), ...Object.values(await getMirrorNetworks())];

    expect(await getScanNetworksWithMirrors()).toEqual(joined);
    expect(joined).toEqual(['solana-mainnet', 'ethereum-mainnet', 'solana-devnet']);
  });

  it('keeps the mainnets first and the mirrors in the same order when all are on', async () => {
    mockEnabled.mockResolvedValue([
      'ethereum-sepolia',
      'bitcoin-testnet',
      'solana-devnet',
      'ethereum-mainnet',
      'bitcoin-mainnet',
      'solana-mainnet',
    ]);

    expect(await getScanNetworksWithMirrors()).toEqual([
      'solana-mainnet',
      'bitcoin-mainnet',
      'ethereum-mainnet',
      'solana-devnet',
      'bitcoin-testnet',
      'ethereum-sepolia',
    ]);
    expect([...(await getScanNetworks()), ...Object.values(await getMirrorNetworks())]).toEqual(
      await getScanNetworksWithMirrors()
    );
  });

  it('lists nothing when the catalog enables nothing', async () => {
    mockEnabled.mockResolvedValue([]);

    expect(await getScanNetworksWithMirrors()).toEqual([]);
  });
});
