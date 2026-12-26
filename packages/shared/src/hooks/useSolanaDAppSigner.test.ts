/**
 * @vitest-environment jsdom
 */
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createKeyPairSignerFromPrivateKeyBytes } from '@solana/kit';
import { parseOffchainMessageV1 } from '../blockchain';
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

  it('signs with the new account once the account changes', async () => {
    const first = await solanaAccount(true);
    const second = await solanaAccount(true);
    const { result, rerender } = renderHook(({ account }) => useSolanaDAppSigner(account), {
      initialProps: { account: first },
    });
    rerender({ account: second });

    const signed = await result.current.signMessage(TEXT, ORIGIN);

    expect(signed.publicKey).toBe(second.getReceiveAddress());
  });

  it('signs an off-chain message and a sign-in with the account, for the site that asked', async () => {
    const account = await solanaAccount(true);
    const address = account.getReceiveAddress();
    const { result } = renderHook(() => useSolanaDAppSigner(account));

    const offchain = await result.current.signOffchainMessage(TEXT, [address], ORIGIN);
    const parsed = parseOffchainMessageV1(bs58.decode(offchain.signedOffchainMessage));
    expect(parsed.content).toBe('hello');
    expect(parsed.requiredSignatories).toEqual([{ address }]);

    const signIn = await result.current.signIn({ statement: 'Sign in' }, ORIGIN);
    expect(signIn.address).toBe(address);
    expect(new TextDecoder().decode(bs58.decode(signIn.signedMessage))).toBe(
      `dapp.example wants you to sign in with your Solana account:\n${address}\n\nSign in`
    );
  });
});
