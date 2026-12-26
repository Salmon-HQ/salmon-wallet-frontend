/**
 * @vitest-environment jsdom
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SeedVaultError } from '../blockchain';
import type { Account, SeedVaultAccess, SeedVaultListedAccount } from '../types';
import { useSeedVaultListing } from './useSeedVaultListing';

const listed = (index: number, isUserWallet = false): SeedVaultListedAccount => ({
  authToken: 'token-1',
  address: `address-${index}`,
  name: `Account ${index}`,
  derivationPath: `bip32:/m/44'/501'/${index}'/0'`,
  isUserWallet,
});

const access = (listAccounts: SeedVaultAccess['listAccounts']): SeedVaultAccess => ({
  listAccounts,
  authorizeAnother: vi.fn(async () => {}),
  createSeed: vi.fn(async () => {}),
  importSeed: vi.fn(async () => {}),
});

const NO_WALLETS: Account[] = [];

describe('useSeedVaultListing', () => {
  it('reads nothing and keeps its state while the device is still being checked', async () => {
    const { result } = renderHook(() => useSeedVaultListing(undefined, NO_WALLETS, true));

    await act(() => result.current.load());

    expect(result.current).toMatchObject({ rows: [], loading: true, failure: null });
  });

  it('fails as unavailable on a device without Seed Vault', async () => {
    const { result } = renderHook(() => useSeedVaultListing(null, NO_WALLETS, true));

    await act(() => result.current.load());

    expect(result.current).toMatchObject({ loading: false, failure: 'unavailable' });
  });

  it("lists the seed's own wallets first, then the first five indexes, marking the ones already added", async () => {
    const noIndex = { ...listed(1), address: 'address-no-index', derivationPath: 'bip32:/m' };
    const seedVault = access(async () => [
      listed(0),
      listed(1),
      listed(5),
      listed(7, true),
      noIndex,
    ]);
    const wallets = [
      { secret: { kind: 'seedVault', address: 'address-0', authToken: 'token-1' } },
      // Same address held another way: not this Seed Vault access.
      { secret: { kind: 'mnemonic', address: 'address-1', authToken: 'token-1' } },
    ] as unknown as Account[];
    const { result } = renderHook(() => useSeedVaultListing(seedVault, wallets));

    expect(result.current.loading).toBe(false);
    await act(() => result.current.load());

    expect(result.current.rows.map(({ address, added }) => ({ address, added }))).toEqual([
      { address: 'address-7', added: false },
      { address: 'address-0', added: true },
      { address: 'address-1', added: false },
    ]);
    expect(result.current).toMatchObject({ loading: false, failure: null });
  });

  it("gives Seed Vault's own reason when the read is refused", async () => {
    const seedVault = access(async () => {
      throw new SeedVaultError('revoked');
    });
    const { result } = renderHook(() => useSeedVaultListing(seedVault, NO_WALLETS));

    await act(() => result.current.load());

    expect(result.current).toMatchObject({ loading: false, failure: 'revoked' });
  });

  it('gives failed for an error that is not from Seed Vault', async () => {
    const seedVault = access(async () => {
      throw new Error('bridge gone');
    });
    const { result } = renderHook(() => useSeedVaultListing(seedVault, NO_WALLETS));

    await act(() => result.current.load());

    expect(result.current.failure).toBe('failed');
  });

  it('runs the step it is given before reading, and does not read when that step fails', async () => {
    const order: string[] = [];
    const listAccounts = vi.fn(async () => {
      order.push('list');
      return [listed(1)];
    });
    const { result } = renderHook(() => useSeedVaultListing(access(listAccounts), NO_WALLETS));

    await act(() =>
      result.current.load(async () => {
        order.push('before');
      })
    );
    expect(order).toEqual(['before', 'list']);
    expect(result.current.rows).toHaveLength(1);

    await act(() =>
      result.current.load(async () => {
        throw new SeedVaultError('cancelled');
      })
    );
    expect(listAccounts).toHaveBeenCalledTimes(1);
    expect(result.current.failure).toBe('cancelled');
  });

  it('clears the earlier failure when a later read works', async () => {
    const listAccounts = vi
      .fn<SeedVaultAccess['listAccounts']>()
      .mockRejectedValueOnce(new SeedVaultError('no-seeds'))
      .mockResolvedValueOnce([listed(2)]);
    const { result } = renderHook(() => useSeedVaultListing(access(listAccounts), NO_WALLETS));

    await act(() => result.current.load());
    expect(result.current.failure).toBe('no-seeds');

    await act(() => result.current.load());
    expect(result.current).toMatchObject({ failure: null, loading: false });
    expect(result.current.rows).toHaveLength(1);
  });
});
