/**
 * The text side of a dApp request: the bytes of a message as the approval
 * shows them, and the method a transaction request names.
 *
 * @module utils/dapp-message
 */
import type { DAppTransactionRequest } from '../types';

export interface DecodedDAppMessage {
  text: string;
  isHex: boolean;
}

function toHex(bytes: Uint8Array): string {
  return `0x${Array.from(bytes)
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`;
}

export function decodeDAppMessage(data: number[]): DecodedDAppMessage {
  const bytes = Uint8Array.from(data);
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // eslint-disable-next-line no-control-regex
    if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(decoded)) {
      return { text: toHex(bytes), isHex: true };
    }
    return { text: decoded, isHex: false };
  } catch {
    return { text: toHex(bytes), isHex: true };
  }
}

export function getDAppTransactionRequestSummary(
  method: DAppTransactionRequest['method']
): DAppTransactionRequest['method'] {
  return method;
}
