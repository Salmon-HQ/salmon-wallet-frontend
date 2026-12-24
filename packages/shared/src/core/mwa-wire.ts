/**
 * Mobile Wallet Adapter wire transactions ↔ the requests the approval path
 * signs (spec 036). MWA hands the wallet raw transaction bytes; nothing here
 * touches a key.
 */
import bs58 from 'bs58';
import {
  getBase58Decoder,
  getTransactionDecoder,
  getTransactionEncoder,
  type Address,
  type SignatureBytes,
} from '@solana/kit';
import type { DAppSignAllTransactionsRequest, DAppSignAndSendTransactionRequest } from '../types';

/**
 * Puts this wallet's signature into the dApp's wire transaction, keeping every
 * other signature the dApp already applied. MWA `sign_transactions` returns full
 * transactions, and rebuilding one from its message would drop co-signers.
 */
export function withSignature(wire: Uint8Array, signer: string, signatureBs58: string): Uint8Array {
  const tx = decodeWire(wire);
  if (!(signer in tx.signatures)) {
    throw new Error(`${signer} is not a required signer of this transaction`);
  }
  const signatures = {
    ...tx.signatures,
    [signer as Address]: bs58.decode(signatureBs58) as SignatureBytes,
  };
  return new Uint8Array(getTransactionEncoder().encode({ ...tx, signatures }));
}

function decodeWire(wire: Uint8Array) {
  try {
    return getTransactionDecoder().decode(wire);
  } catch {
    throw new Error('The dApp sent bytes that are not a valid transaction');
  }
}

const encodedMessage = (wire: Uint8Array) =>
  getBase58Decoder().decode(decodeWire(wire).messageBytes);

/** MWA `sign_transactions` payloads → the request the extension's approval path signs. */
export function toSignAllTransactionsRequest(
  id: string,
  wires: Uint8Array[]
): DAppSignAllTransactionsRequest {
  return { id, method: 'signAllTransactions', params: { messages: wires.map(encodedMessage) } };
}

/** Send options a dApp may attach to `sign_and_send_transactions`. */
export interface MwaSendOptions {
  minContextSlot?: number;
  commitment?: string;
  skipPreflight?: boolean;
  maxRetries?: number;
}

/**
 * One MWA `sign_and_send_transactions` payload → the extension's signAndSend request.
 * The full transaction travels with its message so co-signer signatures survive and
 * the approval path's what-you-see-is-what-you-sign check applies.
 */
export function toSignAndSendRequest(
  id: string,
  wire: Uint8Array,
  options: MwaSendOptions
): DAppSignAndSendTransactionRequest {
  return {
    id,
    method: 'signAndSendTransaction',
    params: {
      message: encodedMessage(wire),
      transaction: bs58.encode(wire),
      // The send path honours `preflightCommitment`; MWA names it `commitment`.
      options: { ...options, preflightCommitment: options.commitment },
    },
  };
}
