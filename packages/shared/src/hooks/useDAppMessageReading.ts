/**
 * What a message approval shows about the bytes a dApp wants signed.
 *
 * With `requiredSigners` the request is an off-chain message
 * (`solana:signOffchainMessage`): it is rebuilt and decoded with the builder
 * the signing path uses, so the screen shows what gets signed; `null` when it
 * cannot be read, and the view then blocks approval. Without them it is a raw
 * `signMessage`, where bytes that decode as a transaction are flagged: the
 * off-chain format rules that collision out by construction.
 */
import { useMemo } from 'react';
import { isTransactionLookalike } from '../blockchain';
import { parseOffchainMessageForApproval } from '../core';

export function useDAppMessageReading(
  data: number[] | undefined,
  requiredSigners: string[] | undefined
) {
  const isOffchainMessage = requiredSigners !== undefined;

  const offchainParsed = useMemo(() => {
    if (requiredSigners === undefined || !data) return null;
    try {
      return parseOffchainMessageForApproval(data, requiredSigners);
    } catch {
      return null;
    }
  }, [data, requiredSigners]);

  const isLookalikeTransaction = useMemo(() => {
    if (isOffchainMessage || !data) return false;
    return isTransactionLookalike(Uint8Array.from(data));
  }, [isOffchainMessage, data]);

  return { isOffchainMessage, offchainParsed, isLookalikeTransaction };
}
