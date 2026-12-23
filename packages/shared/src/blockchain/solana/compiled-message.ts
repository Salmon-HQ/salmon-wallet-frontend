/**
 * A compiled Solana transaction message as a dApp sends it: decoding it,
 * telling it apart from text, and putting a signature back in its slot.
 * Nothing here touches a key or the network.
 *
 * @module blockchain/solana/compiled-message
 */
import bs58 from 'bs58';
import {
  assertIsTransactionWithinSizeLimit,
  getCompiledTransactionMessageDecoder,
  getTransactionEncoder,
  isSolanaError,
  SOLANA_ERROR__TRANSACTION__VERSION_NUMBER_NOT_SUPPORTED,
} from '@solana/kit';
import type {
  Address,
  CompiledTransactionMessage,
  CompiledTransactionMessageWithLifetime,
  ReadonlyUint8Array,
  SignatureBytes,
  TransactionMessageBytes,
} from '@solana/kit';

export interface ParsedSolanaTransaction {
  /** Raw compiled-message bytes, exactly as received. Never re-serialized. */
  messageBytes: Uint8Array;
  /** Decoded compiled message. `message.version` is `'legacy'`, `0` or `1`. */
  message: CompiledTransactionMessage & CompiledTransactionMessageWithLifetime;
}

/**
 * Builds the signature map for a compiled message, with every required signer
 * slot empty. Insertion order is the wire order — kit serializes
 * `Object.values(signatures)` and never looks a signer up against the message —
 * so the map is always built from the message's own signer order.
 */
export function emptySignatureMap(
  message: ParsedSolanaTransaction['message']
): Record<Address, SignatureBytes | null> {
  const signatures: Record<Address, SignatureBytes | null> = {};
  for (const signer of message.staticAccounts.slice(0, message.header.numSignerAccounts)) {
    signatures[signer] = null;
  }
  return signatures;
}

/**
 * Thrown when a dApp sends a transaction message whose version this build of
 * the wallet cannot decode. Distinct from a malformed message on purpose: the
 * bytes may be a perfectly valid transaction of a newer format, and the user
 * should hear "unsupported", not "broken".
 */
export class UnsupportedTransactionVersionError extends Error {
  constructor(readonly version: number) {
    super(
      `Transaction version ${version} is not supported by this version of Salmon. ` +
        'Supported versions are legacy, 0 and 1.'
    );
    this.name = 'UnsupportedTransactionVersionError';
    Object.setPrototypeOf(this, UnsupportedTransactionVersionError.prototype);
  }
}

/**
 * Decodes a base58-encoded compiled transaction message. Legacy, v0 and v1
 * messages all decode through the same codec — `message.version` tells them
 * apart — and the raw bytes are carried alongside so callers never have to
 * re-serialize.
 *
 * Also refuses a message that could never fit on the wire once its signature
 * slots are added (1232 bytes for legacy/v0, 4096 for v1), so an oversized
 * payload fails here instead of at the node after the key was used.
 */
export function buildTransactionFromEncodedMessage(
  encodedMessage: string
): ParsedSolanaTransaction {
  const messageBytes = bs58.decode(encodedMessage);
  let message: ParsedSolanaTransaction['message'];
  try {
    message = getCompiledTransactionMessageDecoder().decode(messageBytes);
  } catch (error) {
    if (isSolanaError(error, SOLANA_ERROR__TRANSACTION__VERSION_NUMBER_NOT_SUPPORTED)) {
      throw new UnsupportedTransactionVersionError(error.context.unsupportedVersion);
    }
    throw error;
  }
  assertIsTransactionWithinSizeLimit({
    messageBytes: messageBytes as ReadonlyUint8Array as TransactionMessageBytes,
    signatures: emptySignatureMap(message),
  });
  return { messageBytes, message };
}

/**
 * Thrown by `approveSolanaSignMessage` when the requested bytes deserialize as a
 * valid Solana transaction message. Refusing to sign is the point: a dApp asking
 * the raw `signMessage` path to sign transaction bytes is trying to obtain what
 * looks like a message signature but is structurally a valid transaction
 * signature — the exact blind-signing attack OCMS (`solana:signOffchainMessage`)
 * exists to prevent.
 */
export class TransactionLookalikeMessageError extends Error {
  constructor() {
    super(
      'This message cannot be signed as plain text because it decodes as a Solana ' +
        'transaction. Signing it here would let this app move funds without a proper ' +
        'transaction approval. Ask the app to use signTransaction or ' +
        'solana:signOffchainMessage instead.'
    );
    this.name = 'TransactionLookalikeMessageError';
    Object.setPrototypeOf(this, TransactionLookalikeMessageError.prototype);
  }
}

/**
 * Returns true when `bytes` deserialize as a valid Solana `Message`/`VersionedMessage`.
 *
 * A dApp can smuggle a real transaction through the raw `signMessage` flow,
 * disguised as arbitrary data to sign — tricking a wallet into producing what looks
 * like a message signature but is structurally a valid transaction signature. OCMS's
 * domain-separated buffer format (see `blockchain/solana/offchain-message.ts`)
 * prevents this for new-style messages by construction; this guard detects the
 * lookalike case for the legacy raw `signMessage` path so callers can block or warn
 * before invoking `approveSolanaSignMessage`.
 */
export function isTransactionLookalike(bytes: Uint8Array): boolean {
  try {
    getCompiledTransactionMessageDecoder().decode(bytes);
    return true;
  } catch (error) {
    // A version this build cannot decode is the one shape the decoder cannot
    // vouch for either way, and it is exactly the gap that reopens every time
    // the network ships a new format. Non-ASCII text also starts with a high
    // byte, so the tie-breaker is whether the bytes are text at all: a real
    // transaction message (pubkeys, instruction data) is never valid UTF-8
    // end to end, while legitimate text always is.
    if (isSolanaError(error, SOLANA_ERROR__TRANSACTION__VERSION_NUMBER_NOT_SUPPORTED)) {
      return !isValidUtf8(bytes);
    }
    return false;
  }
}

function isValidUtf8(bytes: Uint8Array): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

export function serializeSignedTransactionFromApproval(
  encodedMessage: string,
  publicKey: string,
  signature: string
): Uint8Array {
  const { messageBytes, message } = buildTransactionFromEncodedMessage(encodedMessage);
  const signatures = emptySignatureMap(message);

  if (signatures[publicKey as Address] === undefined) {
    throw new Error('Signer public key not found in transaction message');
  }
  signatures[publicKey as Address] = bs58.decode(signature) as SignatureBytes;

  return new Uint8Array(
    getTransactionEncoder().encode({
      messageBytes: messageBytes as ReadonlyUint8Array as TransactionMessageBytes,
      signatures,
    })
  );
}
