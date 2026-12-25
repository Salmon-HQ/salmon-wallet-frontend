/**
 * @vitest-environment jsdom
 */
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createKeyPairSignerFromPrivateKeyBytes } from '@solana/kit';

import { SeedVaultError, type SolanaAccount } from '../blockchain';
import { getStorageItem } from '../storage';
import { encodeMwaAuthToken } from '../utils';
import { isSeedVaultCancel, useMwaDeauthorize, useMwaSigner } from './useMwaSigner';

const removeTrustedApp = vi.fn(async () => {});

vi.mock('../contexts', () => ({
  useAccountsContext: () => [{}, { removeTrustedApp }],
}));

vi.mock('../storage', async (original) => ({
  ...(await original<typeof import('../storage')>()),
  getStorageItem: vi.fn(),
}));

const ORIGIN = 'https://dapp.example';
const TOKEN = new Uint8Array([1, 2, 3]);

// TEST-ONLY key, made per run; it holds no funds.
async function solanaAccount(): Promise<SolanaAccount> {
  const signer = await createKeyPairSignerFromPrivateKeyBytes(
    crypto.getRandomValues(new Uint8Array(32)),
    false
  );
  return {
    getRpc: () => ({}),
    canSign: true,
    signer,
    getReceiveAddress: () => signer.address as string,
  } as unknown as SolanaAccount;
}

describe('useMwaSigner', () => {
  it('signs each message with the account it was given and appends the signature', async () => {
    const account = await solanaAccount();
    const { result } = renderHook(() => useMwaSigner(account));
    const payload = Uint8Array.from([104, 101, 108, 108, 111]);

    const [signed] = await result.current.signMessages([payload], ORIGIN);

    expect(Array.from(signed.slice(0, payload.length))).toEqual(Array.from(payload));
    expect(
      nacl.sign.detached.verify(
        payload,
        Uint8Array.from(signed.slice(payload.length)),
        bs58.decode(account.getReceiveAddress())
      )
    ).toBe(true);
  });

  it('refuses to preview a payload that is not a transaction', async () => {
    const { result } = renderHook(() => useMwaSigner({} as SolanaAccount));

    expect(() => result.current.previewRequest('id', [new Uint8Array([1, 2, 3])])).toThrow();
  });

  it('keeps the same signer while the account is the same', async () => {
    const account = await solanaAccount();
    const { result, rerender } = renderHook(() => useMwaSigner(account));
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });
});

describe('isSeedVaultCancel', () => {
  it("is true only for Seed Vault's own cancel", () => {
    expect(isSeedVaultCancel(new SeedVaultError('cancelled'))).toBe(true);
    expect(isSeedVaultCancel(new SeedVaultError('revoked'))).toBe(false);
    expect(isSeedVaultCancel(new Error('cancelled'))).toBe(false);
  });
});

describe('useMwaDeauthorize', () => {
  const input = { chain: 'solana:mainnet', identityUri: ORIGIN, authorizationScope: TOKEN };
  const stored = (authToken: string) => ({ 'solana-mainnet': { [ORIGIN]: { authToken } } });

  beforeEach(() => {
    removeTrustedApp.mockClear();
  });

  it('forgets the dApp whose token Salmon issued, read from storage', async () => {
    vi.mocked(getStorageItem).mockResolvedValue(stored(encodeMwaAuthToken(TOKEN)));
    const { result } = renderHook(() => useMwaDeauthorize());

    await expect(result.current(input)).resolves.toBe(true);

    expect(removeTrustedApp).toHaveBeenCalledWith(ORIGIN);
  });

  it('forgets nothing for a token Salmon did not issue', async () => {
    vi.mocked(getStorageItem).mockResolvedValue(stored('another-token'));
    const { result } = renderHook(() => useMwaDeauthorize());

    await expect(result.current(input)).resolves.toBe(false);

    expect(removeTrustedApp).not.toHaveBeenCalled();
  });

  it('forgets nothing when no dApp is stored', async () => {
    vi.mocked(getStorageItem).mockResolvedValue(null);
    const { result } = renderHook(() => useMwaDeauthorize());

    await expect(result.current(input)).resolves.toBe(false);
  });

  it('fails when the stored list cannot be read', async () => {
    vi.mocked(getStorageItem).mockRejectedValue(new Error('storage gone'));
    const { result } = renderHook(() => useMwaDeauthorize());

    await expect(result.current(input)).rejects.toThrow('storage gone');
    expect(removeTrustedApp).not.toHaveBeenCalled();
  });
});
