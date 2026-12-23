/**
 * @vitest-environment jsdom
 */
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createKeyPairSignerFromPrivateKeyBytes } from '@solana/kit';
import type { BlockchainAccount } from '../types';
import { useSolanaDAppSigner } from './useSolanaDAppSigner';

const ORIGIN = 'https://dapp.example';
const TEXT = Array.from(new TextEncoder().encode('hello'));

// TEST-ONLY key, made per run; it holds no funds.
async function solanaAccount(canSign: boolean): Promise<BlockchainAccount> {
  const signer = await createKeyPairSignerFromPrivateKeyBytes(
    crypto.getRandomValues(new Uint8Array(32)),
    false
  );
  return {
    getRpc: () => ({}),
    canSign,
    signer,
    getReceiveAddress: () => signer.address as string,
  } as unknown as BlockchainAccount;
}

describe('useSolanaDAppSigner', () => {
  it('signs a message with the account it was given', async () => {
    const account = await solanaAccount(true);
    const { result } = renderHook(() => useSolanaDAppSigner(account));

    const signed = await result.current.signMessage(TEXT, ORIGIN);

    expect(signed.publicKey).toBe(account.getReceiveAddress());
    expect(
      nacl.sign.detached.verify(
        Uint8Array.from(TEXT),
        bs58.decode(signed.signature),
        bs58.decode(signed.publicKey)
      )
    ).toBe(true);
  });

  it('refuses every signature without an account, or for one that cannot sign', async () => {
    for (const account of [undefined, await solanaAccount(false)]) {
      const { result } = renderHook(() => useSolanaDAppSigner(account));
      const refused = 'Solana account not available';
      await expect(result.current.signIn({}, ORIGIN)).rejects.toThrow(refused);
      await expect(result.current.signMessage(TEXT, ORIGIN)).rejects.toThrow(refused);
      await expect(result.current.signOffchainMessage(TEXT, [], ORIGIN)).rejects.toThrow(refused);
      await expect(
        result.current.signTransactionRequest({
          id: 'req-1',
          method: 'signTransaction',
          params: { message: 'x' },
        })
      ).rejects.toThrow(refused);
    }
  });

  it('keeps the same functions while the account is the same', async () => {
    const account = await solanaAccount(true);
    const { result, rerender } = renderHook(() => useSolanaDAppSigner(account));
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});
