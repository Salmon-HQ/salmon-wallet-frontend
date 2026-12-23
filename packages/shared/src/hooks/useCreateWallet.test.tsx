/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api';
import { SeedVaultError, type SeedVaultFailure } from '../blockchain';
import { IncorrectPasswordError } from '../crypto';
import { UnlockThrottledError } from '../utils';
import { DuplicateAccountError } from './useAccountsMutationHelpers';
import { useCreateWallet } from './useCreateWallet';

const mockCreateAccount = vi.fn();
const mockImportSeedVaultAccount = vi.fn();
const mockScanNetworks = vi.fn<() => Promise<string[]>>();

// The factory builds the account from the chains and the backend.
vi.mock('../factories/account-factory', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createAccount: (...args: unknown[]) => mockCreateAccount(...args),
  importSeedVaultAccount: (...args: unknown[]) => mockImportSeedVaultAccount(...args),
}));

// The list of networks comes from the backend's catalog.
vi.mock('../factories/scan-networks', () => ({
  getScanNetworksWithMirrors: () => mockScanNetworks(),
}));

const t = (key: string) => key;
const MOBILE = { seedVault: true, fallback: 'Failed to recover account.' };
const EXTENSION = { seedVault: false, fallback: 'Failed to create account.' };

describe('useCreateWallet', () => {
  it('returns the same functions on every render', () => {
    const { result, rerender } = renderHook(() => useCreateWallet());
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });

  it('creates the account on every network a new wallet holds', async () => {
    mockScanNetworks.mockResolvedValue(['solana-mainnet', 'solana-devnet']);
    const { result } = renderHook(() => useCreateWallet());
    const options = {
      id: 'id-1',
      avatar: 'avatar-1',
      name: 'Account 1',
      mnemonic: 'words',
      startIndex: 0,
    };

    await result.current.create(options);

    expect(mockCreateAccount).toHaveBeenCalledWith({
      ...options,
      networkIds: ['solana-mainnet', 'solana-devnet'],
    });
  });

  it('creates nothing when the list of networks cannot be read', async () => {
    mockCreateAccount.mockClear();
    const unreachable = new ApiError('Network error: Unable to reach the server', 0);
    mockScanNetworks.mockRejectedValueOnce(unreachable);
    const { result } = renderHook(() => useCreateWallet());

    await expect(
      result.current.create({ name: 'Account 1', mnemonic: 'words', startIndex: 0 })
    ).rejects.toBe(unreachable);
    expect(mockCreateAccount).not.toHaveBeenCalled();
  });

  it('imports the Seed Vault account from the options it is given', async () => {
    const { result } = renderHook(() => useCreateWallet());
    const options = {
      id: 'id-1',
      avatar: 'avatar-1',
      name: 'Account 1',
      authToken: 'token-1',
      derivationPath: 'bip32:/m/44',
      address: 'VaultAddr',
      networkId: 'solana-mainnet',
    };

    await result.current.importSeedVault(options);

    expect(mockImportSeedVaultAccount).toHaveBeenCalledWith(options);
  });

  it('says Seed Vault failed when it no longer lists the account picked', () => {
    const { result } = renderHook(() => useCreateWallet());
    const picked = { derivationPath: 'bip32:/m/44', address: 'VaultAddr' };

    expect(() => result.current.confirmSeedVaultListed([picked], picked)).not.toThrow();
    let thrown: unknown;
    try {
      result.current.confirmSeedVaultListed([{ ...picked, address: 'Other' }], picked);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(SeedVaultError);
    expect((thrown as SeedVaultError).reason).toBe('failed');
  });

  it('treats a wrong password and a throttled check as a rejected password, nothing else', () => {
    const { result } = renderHook(() => useCreateWallet());

    expect(result.current.isPasswordRejection(new IncorrectPasswordError())).toBe(true);
    expect(result.current.isPasswordRejection(new UnlockThrottledError(5000))).toBe(true);
    expect(result.current.isPasswordRejection(new Error('other'))).toBe(false);
  });

  it.each([
    ['a duplicate', new DuplicateAccountError(), 'wallet.import.errors.duplicate'],
    ['a wrong password', new IncorrectPasswordError(), 'wallet.create.invalid_password'],
    ['a throttled check', new UnlockThrottledError(5000), 'errors.password_throttled'],
    ['an unreachable server', new ApiError('Network', 0), 'wallet.create.recovery_network_error'],
    ['a server failure', new ApiError('Server', 500), 'wallet.create.recovery_error'],
    ['anything else', new Error('other'), 'wallet.create.recovery_error'],
  ])('words %s the same on both apps', (_, error, message) => {
    const { result } = renderHook(() => useCreateWallet());

    expect(result.current.errorMessage(error, t, MOBILE)).toBe(message);
    expect(result.current.errorMessage(error, t, EXTENSION)).toBe(message);
  });

  it.each(['cancelled', 'revoked', 'unavailable', 'no-seeds', 'blocked', 'failed'] as const)(
    'gives the reason for a Seed Vault %s where the app has Seed Vault, and the phrase message where it has not',
    (reason: SeedVaultFailure) => {
      const { result } = renderHook(() => useCreateWallet());
      const error = new SeedVaultError(reason);

      expect(result.current.errorMessage(error, t, MOBILE)).toBe(
        `wallet.seedVault.errors.${reason}`
      );
      expect(result.current.errorMessage(error, t, EXTENSION)).toBe('wallet.create.recovery_error');
    }
  );

  it('falls back to English when the translation is empty, each app its own words', () => {
    const { result } = renderHook(() => useCreateWallet());
    const empty = () => '';

    expect(result.current.errorMessage(new Error('x'), empty, MOBILE)).toBe(MOBILE.fallback);
    expect(result.current.errorMessage(new Error('x'), empty, EXTENSION)).toBe(EXTENSION.fallback);
    expect(result.current.errorMessage(new ApiError('Network', 0), empty, MOBILE)).toBe(
      'Could not reach the server. Check your connection and try again. Your seed phrase is fine.'
    );
  });
});
