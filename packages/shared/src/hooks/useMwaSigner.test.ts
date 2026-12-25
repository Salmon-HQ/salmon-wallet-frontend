/**
 * @vitest-environment jsdom
 */
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createKeyPairSignerFromPrivateKeyBytes } from '@solana/kit';

import { SeedVaultError, type SolanaAccount } from '../blockchain';
import { mwaSignAndSend, mwaSignIn, mwaSignMessages, mwaSignTransactions } from '../core';
import { getStorageItem, STORAGE_KEYS } from '../storage';
import { encodeMwaAuthToken } from '../utils';
import {
  isSeedVaultCancel,
  mwaTransactionsPreview,
  useMwaDeauthorize,
  useMwaSigner,
} from './useMwaSigner';

const removeTrustedApp = vi.fn(async () => {});

vi.mock('../contexts', () => ({
  useAccountsContext: () => [{}, { removeTrustedApp }],
}));

// The real functions, watched: one test signs for real, the others pin what
// each method hands on.
vi.mock('../core/mwa-sign', async (original) => {
  const actual = await original<typeof import('../core/mwa-sign')>();
  return {
    ...actual,
    mwaSignIn: vi.fn(actual.mwaSignIn),
    mwaSignMessages: vi.fn(actual.mwaSignMessages),
    mwaSignTransactions: vi.fn(actual.mwaSignTransactions),
    mwaSignAndSend: vi.fn(actual.mwaSignAndSend),
  };
});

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

    // The origin goes with it: core binds a sign-in message to its site by it.
    expect(mwaSignMessages).toHaveBeenCalledWith(account, [payload], ORIGIN);

    expect(Array.from(signed.slice(0, payload.length))).toEqual(Array.from(payload));
    expect(
      nacl.sign.detached.verify(
        payload,
        Uint8Array.from(signed.slice(payload.length)),
        bs58.decode(account.getReceiveAddress())
      )
    ).toBe(true);
  });

  it('hands each request to core with the account first, and what it returns back', async () => {
    const account = {} as SolanaAccount;
    const { result } = renderHook(() => useMwaSigner(account));
    const payloads = [Uint8Array.from([1])];
    const options = { maxRetries: 2 };
    const stillWanted = () => false;
    vi.mocked(mwaSignIn).mockResolvedValueOnce('in' as never);
    vi.mocked(mwaSignTransactions).mockResolvedValueOnce('signed' as never);
    vi.mocked(mwaSignAndSend).mockResolvedValueOnce('sent' as never);

    await expect(result.current.signIn({ domain: 'dapp.example' }, ORIGIN)).resolves.toBe('in');
    await expect(result.current.signTransactions(payloads)).resolves.toBe('signed');
    await expect(result.current.signAndSend(payloads, options, stillWanted)).resolves.toBe('sent');

    expect(mwaSignIn).toHaveBeenCalledWith(account, { domain: 'dapp.example' }, ORIGIN);
    expect(mwaSignTransactions).toHaveBeenCalledWith(account, payloads);
    expect(mwaSignAndSend).toHaveBeenCalledWith(account, payloads, options, stillWanted);
  });

  it('keeps the same signer while the account is the same, and signs with a new one at once', async () => {
    const first = {} as SolanaAccount;
    const second = {} as SolanaAccount;
    const { result, rerender } = renderHook(({ account }) => useMwaSigner(account), {
      initialProps: { account: first },
    });
    const signer = result.current;

    rerender({ account: first });
    expect(result.current).toBe(signer);

    rerender({ account: second });
    vi.mocked(mwaSignTransactions).mockResolvedValueOnce([]);
    await result.current.signTransactions([]);
    expect(vi.mocked(mwaSignTransactions).mock.lastCall?.[0]).toBe(second);
  });
});

describe('mwaTransactionsPreview', () => {
  it('refuses a payload that is not a transaction', () => {
    expect(() => mwaTransactionsPreview('id', [Uint8Array.from([1, 2, 3])])).toThrow();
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
    expect(getStorageItem).toHaveBeenCalledWith(STORAGE_KEYS.TRUSTED_APPS);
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

    expect(removeTrustedApp).not.toHaveBeenCalled();
  });

  it('fails when the stored list cannot be read', async () => {
    vi.mocked(getStorageItem).mockRejectedValue(new Error('storage gone'));
    const { result } = renderHook(() => useMwaDeauthorize());

    await expect(result.current(input)).rejects.toThrow('storage gone');
    expect(removeTrustedApp).not.toHaveBeenCalled();
  });
});
