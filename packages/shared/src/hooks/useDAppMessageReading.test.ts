/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import bs58 from 'bs58';
import {
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';
import { getAddMemoInstruction } from '@solana-program/memo';
import { parseOffchainMessageForApproval } from '../utils';
import { useDAppMessageReading } from './useDAppMessageReading';

const TEXT = Array.from(new TextEncoder().encode('hello'));
// TEST-ONLY address: 32 constant bytes, no key behind it.
const SIGNER = bs58.encode(new Uint8Array(32).fill(7));

/** The bytes of a real transaction message: what a site would smuggle as "text". */
function transactionMessage(): number[] {
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(SIGNER), m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: blockhash('11111111111111111111111111111111'), lastValidBlockHeight: 1n },
        m
      ),
    (m) => appendTransactionMessageInstructions([getAddMemoInstruction({ memo: 'x' })], m)
  );
  return Array.from(compileTransaction(message).messageBytes);
}

describe('useDAppMessageReading', () => {
  it('reads plain text as a raw message that is no transaction', () => {
    const { result } = renderHook(() => useDAppMessageReading(TEXT, undefined));
    expect(result.current).toEqual({
      isOffchainMessage: false,
      offchainParsed: null,
      isLookalikeTransaction: false,
    });
  });

  it('flags raw bytes that decode as a transaction', () => {
    const bytes = transactionMessage();
    const { result } = renderHook(() => useDAppMessageReading(bytes, undefined));
    expect(result.current.isLookalikeTransaction).toBe(true);
  });

  it('decodes an off-chain message with the builder the signing path uses', () => {
    const { result } = renderHook(() => useDAppMessageReading(TEXT, [SIGNER]));
    expect(result.current.isOffchainMessage).toBe(true);
    expect(result.current.offchainParsed).toEqual(parseOffchainMessageForApproval(TEXT, [SIGNER]));
    expect(result.current.offchainParsed?.content).toBe('hello');
    expect(result.current.offchainParsed?.requiredSignatories).toEqual([{ address: SIGNER }]);
  });

  it('reads nothing from an off-chain message it cannot decode', () => {
    const { result } = renderHook(() => useDAppMessageReading(TEXT, ['not-an-address']));
    expect(result.current).toEqual({
      isOffchainMessage: true,
      offchainParsed: null,
      isLookalikeTransaction: false,
    });
  });

  it('reads nothing from off-chain bytes that are no text', () => {
    const { result } = renderHook(() => useDAppMessageReading([0xff, 0xfe, 0xfd], [SIGNER]));
    expect(result.current.offchainParsed).toBeNull();
  });

  it('leaves the transaction check to the raw path', () => {
    const bytes = transactionMessage();
    const { result } = renderHook(() => useDAppMessageReading(bytes, [SIGNER]));
    expect(result.current.isLookalikeTransaction).toBe(false);
  });

  it('reads nothing without bytes', () => {
    expect(renderHook(() => useDAppMessageReading(undefined, undefined)).result.current).toEqual({
      isOffchainMessage: false,
      offchainParsed: null,
      isLookalikeTransaction: false,
    });
    expect(
      renderHook(() => useDAppMessageReading(undefined, [SIGNER])).result.current.offchainParsed
    ).toBeNull();
  });
});
