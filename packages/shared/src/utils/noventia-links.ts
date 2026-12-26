/** The links the recipient check's notice opens, one place for both twins. */
import type { NoventiaProof } from '../blockchain';

/** Where a proof opens: the transaction, or the account it was read at. */
export function noventiaProofUrl(proof: NoventiaProof): string {
  return proof.kind === 'solana-tx'
    ? `https://explorer.solana.com/tx/${encodeURIComponent(proof.signature)}`
    : `https://explorer.solana.com/address/${encodeURIComponent(proof.address)}`;
}

/**
 * Noventia's recipient check for an address, on its site: the page runs the
 * check of the address with its reasons and proofs. The address travels in
 * the fragment, so it never reaches Noventia's server logs as part of a URL.
 */
export function noventiaAddressUrl(address: string): string {
  return `https://noventia.app/check/recipient#recipient=${encodeURIComponent(address)}`;
}
