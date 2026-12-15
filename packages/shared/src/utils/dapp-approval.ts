import bs58 from 'bs58';
import {
  assertIsTransactionWithinSizeLimit,
  decompileTransactionMessage,
  getBase58Decoder,
  getBase64Decoder,
  getBase64EncodedWireTransaction,
  getCompiledTransactionMessageDecoder,
  getSignatureFromTransaction,
  getTransactionDecoder,
  getTransactionEncoder,
  isSolanaError,
  SOLANA_ERROR__TRANSACTION__VERSION_NUMBER_NOT_SUPPORTED,
} from '@solana/kit';
import type {
  Address,
  Base64EncodedWireTransaction,
  Commitment,
  CompiledTransactionMessage,
  CompiledTransactionMessageWithLifetime,
  ReadonlyUint8Array,
  SignatureBytes,
  Slot,
  TransactionMessageBytes,
  TransactionMessageBytesBase64,
  V1TransactionConfig,
} from '@solana/kit';
import { address } from '@solana/addresses';
import { fetchAndMergeNetworkConfigs } from '../hooks/useAvailableNetworks';
import {
  buildOffchainMessageV1,
  parseOffchainMessageV1,
  previewTransactionEffects,
  readTransactionReach,
  signOffchainMessage,
  signSiwsMessage,
} from '../blockchain/solana';
import { sendExpectingOutcome } from '../blockchain/solana/confirm';
import { opensWithAdvanceNonce } from '../blockchain/solana/transaction-request-checks';
import { assertSiwsTextBoundToOrigin } from '../blockchain/solana/sign-in';
import {
  signBytesWith,
  signTransactionWith,
  signTransactionsWith,
} from '../blockchain/solana/signing';
import type {
  BatchItemReading,
  ResolveSymbolFn,
  SolanaAccount,
  SolanaSignInInputFields,
  TransactionEffects,
} from '../blockchain/solana';
import type {
  DAppSignAllTransactionsApprovalPayload,
  DAppSignInApprovalPayload,
  DAppSignMessageApprovalPayload,
  DAppSignOffchainMessageApprovalPayload,
  DAppSignTransactionApprovalPayload,
  DAppSignAndSendTransactionApprovalPayload,
  DAppTransactionRequest,
} from '../types/dapp-approval';

export interface DecodedDAppMessage {
  text: string;
  isHex: boolean;
}

export interface ParsedSolanaTransaction {
  /** Raw compiled-message bytes, exactly as received. Never re-serialized. */
  messageBytes: Uint8Array;
  /** Decoded compiled message. `message.version` is `'legacy'`, `0` or `1`. */
  message: CompiledTransactionMessage & CompiledTransactionMessageWithLifetime;
}

interface SolanaTransactionSummary {
  instructionCount: number;
  feeLamports: number | null;
}

/**
 * Above this many transactions the per-transaction fees are not read: each is
 * one RPC call, and the size of a batch is the requesting site's choice.
 * Mobile Wallet Adapter caps a request at 10; a page calling the extension
 * has no cap.
 */
const MAX_FEE_READS = 20;

export interface SolanaTransactionApprovalDetails {
  /** How many transactions the request carries. */
  transactionCount: number;
  /**
   * One entry per transaction, in signing order: what each one is, read from
   * the message itself. A batch is listed in full because every message in it
   * is signed, and a count alone would let one outsized transaction hide
   * behind an ordinary first one.
   */
  transactions: SolanaTransactionSummary[];
  /** The fee of the whole request; `null` when any transaction's is unknown. */
  feeLamports: number | null;
  /** Of the first transaction. A batch reads `transactions` instead. */
  instructionCount: number | null;
  /** Who pays, when every transaction names the same payer; `null` when they differ. */
  feePayer: string | null;
  /** Of the first transaction. */
  recentBlockhash: string | null;
  /**
   * Resource settings a version-1 message carries in its `transactionConfig`
   * (`priorityFeeLamports` is a total, not a per-compute-unit price). `null`
   * for legacy/v0, whose limits live in ComputeBudget instructions instead.
   */
  transactionConfig: V1TransactionConfig | null;
}

/**
 * Builds the signature map for a compiled message, with every required signer
 * slot empty. Insertion order is the wire order — kit serializes
 * `Object.values(signatures)` and never looks a signer up against the message —
 * so the map is always built from the message's own signer order.
 */
function emptySignatureMap(
  message: ParsedSolanaTransaction['message']
): Record<Address, SignatureBytes | null> {
  const signatures: Record<Address, SignatureBytes | null> = {};
  for (const signer of message.staticAccounts.slice(0, message.header.numSignerAccounts)) {
    signatures[signer] = null;
  }
  return signatures;
}

/** Signs an approved compiled message, leaving every other signer slot empty. */
/** An approved compiled message as an unsigned transaction, every signer slot empty. */
function approvedTransaction(encodedMessage: string) {
  const { messageBytes, message } = buildTransactionFromEncodedMessage(encodedMessage);
  return {
    messageBytes: messageBytes as ReadonlyUint8Array as TransactionMessageBytes,
    signatures: emptySignatureMap(message),
  };
}

function signApprovedMessage(account: SolanaAccount, encodedMessage: string) {
  return signTransactionWith(account.signer, approvedTransaction(encodedMessage));
}

const SEND_COMMITMENTS: readonly Commitment[] = ['processed', 'confirmed', 'finalized'];

/**
 * Narrows the dApp-supplied `options` to the send parameters the wallet is
 * willing to honour. The object is untrusted JSON off the bridge, so unknown
 * keys are dropped instead of reaching the RPC node.
 */
function toSendConfig(options: Record<string, unknown> | undefined) {
  const { skipPreflight, preflightCommitment, maxRetries, minContextSlot } = options ?? {};
  return {
    encoding: 'base64' as const,
    ...(typeof skipPreflight === 'boolean' ? { skipPreflight } : {}),
    ...(SEND_COMMITMENTS.includes(preflightCommitment as Commitment)
      ? { preflightCommitment: preflightCommitment as Commitment }
      : {}),
    ...(Number.isInteger(maxRetries) ? { maxRetries: BigInt(maxRetries as number) } : {}),
    ...(Number.isInteger(minContextSlot)
      ? { minContextSlot: BigInt(minContextSlot as number) as Slot }
      : {}),
  };
}

/**
 * Broadcasts a dApp's signAndSend. A lost answer still returns the signature,
 * which is what the method promises: the dApp follows it to a verdict, where
 * an error would make it rebuild and send a second transaction.
 */
async function broadcastForDApp(
  rpc: ReturnType<SolanaAccount['getRpc']>,
  signed: Parameters<typeof getSignatureFromTransaction>[0],
  sendConfig: ReturnType<typeof toSendConfig>
) {
  const send = () =>
    rpc.sendTransaction(getBase64EncodedWireTransaction(signed), sendConfig).send();
  let signature;
  try {
    signature = getSignatureFromTransaction(signed);
  } catch {
    // No fee-payer signature yet: the cluster can never accept it, so there
    // is no outcome to lose.
    return send();
  }
  return sendExpectingOutcome(send, signature);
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
 * Resource settings a v1 message carries in its `transactionConfig`. `null`
 * for legacy/v0: their limits are ComputeBudget instructions, which v1 runs as
 * no-ops, so reading them from a v1 message would report the wrong numbers.
 */
function readTransactionConfig(
  message: ParsedSolanaTransaction['message']
): V1TransactionConfig | null {
  if (message.version !== 1) return null;
  const decompiled = decompileTransactionMessage(message);
  return 'config' in decompiled && decompiled.config ? decompiled.config : {};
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

/** True when the message is a durable-nonce transaction (see `opensWithAdvanceNonce`). */
function usesDurableNonce(encodedMessage: string): boolean {
  let message: ParsedSolanaTransaction['message'];
  try {
    message = buildTransactionFromEncodedMessage(encodedMessage).message;
  } catch {
    // Not a nonce question: the preview decodes the message again and
    // reports one it cannot read as malformed.
    return false;
  }
  return opensWithAdvanceNonce(message);
}

export function getDAppTransactionRequestSummary(
  method: DAppTransactionRequest['method']
): DAppTransactionRequest['method'] {
  return method;
}

export async function loadSolanaTransactionApprovalDetails(
  account: SolanaAccount,
  request: DAppTransactionRequest
): Promise<SolanaTransactionApprovalDetails> {
  await fetchAndMergeNetworkConfigs();

  const encodedMessages =
    request.method === 'signAllTransactions'
      ? (request.params?.messages ?? [])
      : [request.params?.message ?? ''];
  if (!encodedMessages[0]) {
    throw new Error(
      request.method === 'signAllTransactions' ? 'Missing messages' : 'Missing message'
    );
  }

  // Every message is decoded, not just the first: one that cannot be read
  // fails the whole request here, before anything is shown as signable.
  const parsed = encodedMessages.map(buildTransactionFromEncodedMessage);
  const readFee = async ({ messageBytes }: ParsedSolanaTransaction): Promise<number | null> => {
    const { value } = await account
      .getRpc()
      .getFeeForMessage(getBase64Decoder().decode(messageBytes) as TransactionMessageBytesBase64)
      .send();
    return value != null ? Number(value) : null;
  };
  const fees =
    parsed.length <= MAX_FEE_READS
      ? await Promise.all(parsed.map(readFee))
      : parsed.map(() => null);

  const transactions = parsed.map(({ message }, index) => ({
    instructionCount:
      'instructions' in message ? message.instructions.length : message.numInstructions,
    feeLamports: fees[index],
  }));
  const [first] = parsed;
  const payers = new Set(parsed.map(({ message }) => message.staticAccounts[0] ?? null));

  return {
    transactionCount: parsed.length,
    transactions,
    feeLamports: fees.reduce<number | null>(
      (total, fee) => (total == null || fee == null ? null : total + fee),
      0
    ),
    instructionCount: transactions[0].instructionCount,
    feePayer: payers.size === 1 ? (first.message.staticAccounts[0] ?? null) : null,
    recentBlockhash: first.message.lifetimeToken ?? null,
    transactionConfig: readTransactionConfig(first.message),
  };
}

/**
 * Previews what a dApp's transaction request would do to the approving
 * account's balances, before anything is signed.
 *
 * This is the answer to blind signing: fee, instruction count and blockhash
 * describe the *shape* of a transaction, and an unlimited USDC approval to an
 * attacker has the same shape as an exchange. The preview describes the *effect*.
 *
 * The transaction is assembled with every signature slot empty and simulated
 * with `sigVerify: false`, so no key is touched and nothing is broadcast.
 *
 * The preview runs strict: a transaction that runs a program the diff cannot
 * read, or changes an account it does not show, answers `undetermined`, so
 * the screen never offers its numbers as the whole story.
 *
 * @param account - The account being asked to sign, and the account the deltas
 * are reported for.
 * @param request - The dApp request, exactly as received over the bridge.
 * @param options - Optional ticker lookup for the mints in the preview.
 * @returns One of the four {@link TransactionEffects} variants. Anything other
 * than `effects` must never be rendered as an empty list of changes.
 */
export async function previewSolanaApprovalEffects(
  account: SolanaAccount,
  request: DAppTransactionRequest,
  options: { resolveSymbol?: ResolveSymbolFn } = {}
): Promise<TransactionEffects> {
  // Both approval screens read a missing preview as "still simulating", so
  // this must answer, never throw. The warning keeps a real bug visible.
  try {
    return await previewApprovalEffects(account, request, options);
  } catch (error) {
    console.warn('[dapp-approval] preview failed', error);
    return {
      kind: 'undetermined',
      account: account.getReceiveAddress() as Address,
      reason: 'simulation-unavailable',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

async function previewApprovalEffects(
  account: SolanaAccount,
  request: DAppTransactionRequest,
  options: { resolveSymbol?: ResolveSymbolFn }
): Promise<TransactionEffects> {
  const previewedAccount = address(account.getReceiveAddress());

  const encodedMessages =
    request.method === 'signAllTransactions'
      ? (request.params?.messages ?? [])
      : [request.params?.message ?? ''];

  // Checked first, batch included: of everything the screen can say about
  // such a request, that the signature never expires matters most.
  if (encodedMessages.some(usesDurableNonce)) {
    return {
      kind: 'undetermined',
      account: previewedAccount,
      reason: 'durable-nonce',
      detail: 'The request uses a durable nonce, so its signature does not expire.',
    };
  }

  // Each transaction in a batch executes against the state the previous one
  // left, so previewing them one by one would produce numbers that are right
  // only for the first. Saying so is the honest outcome.
  if (encodedMessages.length > 1) {
    return {
      kind: 'undetermined',
      account: previewedAccount,
      reason: 'batch-not-previewable',
      detail: `This request contains ${encodedMessages.length} transactions that run in sequence, so their combined effect cannot be previewed.`,
    };
  }

  return previewEncodedMessage(account, encodedMessages[0] ?? '', options);
}

/** The message with every signature slot empty, as the node takes it for a preview. */
function unsignedWireTransaction(encodedMessage: string): Base64EncodedWireTransaction {
  const { messageBytes, message } = buildTransactionFromEncodedMessage(encodedMessage);
  const unsigned = getTransactionEncoder().encode({
    messageBytes: messageBytes as ReadonlyUint8Array as TransactionMessageBytes,
    signatures: emptySignatureMap(message),
  });
  return getBase64Decoder().decode(unsigned) as Base64EncodedWireTransaction;
}

async function previewEncodedMessage(
  account: SolanaAccount,
  encodedMessage: string,
  options: { resolveSymbol?: ResolveSymbolFn }
): Promise<TransactionEffects> {
  const previewedAccount = address(account.getReceiveAddress());
  if (!encodedMessage) {
    return {
      kind: 'undetermined',
      account: previewedAccount,
      reason: 'malformed-transaction',
      detail: 'The request carries no transaction message.',
    };
  }

  let wireTransaction: Base64EncodedWireTransaction;
  try {
    wireTransaction = unsignedWireTransaction(encodedMessage);
  } catch (error) {
    return {
      kind: 'undetermined',
      account: previewedAccount,
      reason:
        error instanceof UnsupportedTransactionVersionError
          ? 'unsupported-transaction-version'
          : 'malformed-transaction',
      detail: error instanceof Error ? error.message : String(error),
    };
  }

  await fetchAndMergeNetworkConfigs();
  return previewTransactionEffects(account.getRpc(), wireTransaction, previewedAccount, {
    ...options,
    strict: true,
  });
}

/**
 * What can be said about each transaction of a batch, in signing order; empty
 * for a single transaction.
 *
 * The first runs on the state the chain is in, so it is simulated like a lone
 * transaction. Each later one runs on whatever the ones before it leave, which
 * no simulation of it alone can know, so it gets the ceiling instead: what it
 * is able to move, read from the accounts it declares. `null` where neither
 * could be read; the screen then says only what the message itself shows.
 */
export async function readSolanaBatch(
  account: SolanaAccount,
  request: DAppTransactionRequest,
  options: { resolveSymbol?: ResolveSymbolFn } = {}
): Promise<(BatchItemReading | null)[]> {
  const encodedMessages =
    request.method === 'signAllTransactions' ? (request.params?.messages ?? []) : [];
  if (encodedMessages.length < 2) return [];
  // A signature that never expires lands on a state nobody can read today.
  if (encodedMessages.some(usesDurableNonce)) return encodedMessages.map(() => null);
  await fetchAndMergeNetworkConfigs();
  const owner = address(account.getReceiveAddress());

  return Promise.all(
    encodedMessages.map(async (encodedMessage, index): Promise<BatchItemReading | null> => {
      // The same cap as the fee reads: the size of a batch is the site's choice.
      if (index >= MAX_FEE_READS) return null;
      try {
        // Whatever the simulation answers is the first one's line, a reason
        // it could not tell included: a ceiling would word that reason away.
        if (index === 0) {
          return {
            kind: 'simulated',
            effects: await previewEncodedMessage(account, encodedMessage, options),
          };
        }
        const reach = await readTransactionReach(
          account.getRpc(),
          unsignedWireTransaction(encodedMessage),
          owner
        );
        return reach && { kind: 'reach', ...reach };
      } catch (error) {
        console.warn('[dapp-approval] batch reading failed', error);
        return null;
      }
    })
  );
}

export async function approveSolanaSignMessage(
  account: SolanaAccount,
  data: number[],
  origin: string
): Promise<DAppSignMessageApprovalPayload> {
  const messageBytes = Uint8Array.from(data);
  if (isTransactionLookalike(messageBytes)) {
    throw new TransactionLookalikeMessageError();
  }
  assertSiwsTextBoundToOrigin(messageBytes, origin, account.getReceiveAddress());
  const signature = await signBytesWith(account.signer, messageBytes);

  return {
    signature: bs58.encode(signature),
    publicKey: account.getReceiveAddress(),
  };
}

/**
 * Approves an OCMS v1 `solana:signOffchainMessage` request (Wallet Standard PR#92).
 * Builds the domain-separated signing buffer via `signOffchainMessage` and returns
 * a payload that is field-name-compatible with the Wallet Standard output shape —
 * see `DAppSignOffchainMessageApprovalPayload` for the string-encoding rationale.
 *
 * @param account - The signing account
 * @param data - Raw UTF-8-encoded message bytes, as received from a dApp
 * @param requiredSigners - Required signer addresses, base58-encoded. Validated
 *   here by `address()`, which rejects anything that is not a well-formed
 *   Solana address — same contract as `parseOffchainMessageForApproval`.
 * @param origin - The real requesting origin; SIWS text for another domain is refused
 */
export async function approveSolanaSignOffchainMessage(
  account: SolanaAccount,
  data: number[],
  requiredSigners: string[],
  origin: string
): Promise<DAppSignOffchainMessageApprovalPayload> {
  const messageBytes = Uint8Array.from(data);
  assertSiwsTextBoundToOrigin(messageBytes, origin, account.getReceiveAddress());
  const signers = requiredSigners.map((signer) => address(signer));
  const { signature, buffer } = await signOffchainMessage(account, messageBytes, signers);

  return {
    signedOffchainMessage: bs58.encode(buffer),
    signature: bs58.encode(signature),
    signatureType: 'ed25519',
  };
}

/**
 * Rebuilds and decodes an OCMS v1 signing buffer for approval-UI display, using the
 * same `buildOffchainMessageV1` -> `parseOffchainMessageV1` round-trip that
 * `approveSolanaSignOffchainMessage` signs — so the approval screen shows exactly what
 * the user is about to sign, not a separately-derived decode that could drift from it.
 * Throws if `data` is not valid UTF-8 or `requiredSigners` are not well-formed base58
 * addresses (mirrors `buildOffchainMessageV1`/`parseOffchainMessageV1`'s own contract).
 *
 * @param data - Raw UTF-8-encoded message bytes, as received from a dApp
 * @param requiredSigners - Required signer addresses, base58-encoded
 */
export function parseOffchainMessageForApproval(
  data: number[],
  requiredSigners: string[]
): ReturnType<typeof parseOffchainMessageV1> {
  const contentBytes = Uint8Array.from(data);
  const signers = requiredSigners.map((signer) => address(signer));
  const buffer = buildOffchainMessageV1(contentBytes, signers);
  return parseOffchainMessageV1(buffer);
}

/**
 * Approves a `solana:signIn` (Sign-In-With-Solana) request. The wallet builds
 * the SIWS message itself via `signSiwsMessage`, binding the `domain` line to
 * the real requesting `origin` — dApp-claimed domains or addresses that differ
 * are rejected there (see `SiwsDomainMismatchError`). When
 * `input.useOffchainMessage` is set (Wallet Standard PR#93), the message is
 * signed wrapped in an OCMS v1 envelope and `signedMessageFormat` marks it.
 *
 * @param account - The signing account (also the account being signed in)
 * @param input - The dApp's `SolanaSignInInput`, as received over the bridge
 * @param origin - The REAL requesting origin (from the connection, never the dApp)
 */
export async function approveSolanaSignIn(
  account: SolanaAccount,
  input: SolanaSignInInputFields,
  origin: string
): Promise<DAppSignInApprovalPayload> {
  const { signedMessage, signature, signedMessageFormat } = await signSiwsMessage(
    account,
    input,
    origin
  );

  return {
    address: account.getReceiveAddress(),
    signedMessage: bs58.encode(signedMessage),
    signature: bs58.encode(signature),
    signatureType: 'ed25519',
    ...(signedMessageFormat ? { signedMessageFormat } : {}),
  };
}

export async function approveSolanaTransactionRequest(
  account: SolanaAccount,
  request: DAppTransactionRequest
): Promise<
  | DAppSignTransactionApprovalPayload
  | DAppSignAllTransactionsApprovalPayload
  | DAppSignAndSendTransactionApprovalPayload
> {
  const publicKey = account.getReceiveAddress();

  if (request.method === 'signTransaction') {
    const encodedMessage = request.params?.message ?? '';
    if (!encodedMessage) throw new Error('Missing message');

    const signed = await signApprovedMessage(account, encodedMessage);
    const signature = signed.signatures[account.signer.address];
    if (!signature) throw new Error('Failed to sign transaction');
    return {
      signature: bs58.encode(signature),
      publicKey,
    };
  }

  if (request.method === 'signAllTransactions') {
    const encodedMessages = request.params?.messages ?? [];
    if (!encodedMessages.length) throw new Error('Missing messages');

    // One request for the whole batch: a Seed Vault account then confirms in
    // groups instead of once per transaction, and nothing races.
    const signed = await signTransactionsWith(
      account.signer,
      encodedMessages.map(approvedTransaction)
    );
    const signatures = signed.map((tx) => {
      const signature = tx.signatures[account.signer.address];
      if (!signature) {
        throw new Error('Failed to sign one of the transactions');
      }
      return bs58.encode(signature);
    });

    return {
      signatures,
      publicKey,
    };
  }

  const encodedMessage = request.params?.message ?? '';
  if (!encodedMessage) throw new Error('Missing message');

  await fetchAndMergeNetworkConfigs();
  const rpc = account.getRpc();
  const sendConfig = toSendConfig(request.params?.options as Record<string, unknown> | undefined);

  // Signing the transaction the dApp sent preserves signatures it already
  // applied; rebuilding from the message alone silently drops them, producing a
  // transaction the cluster rejects. The decoder reads both wire formats and
  // `signTransactionWith` only ever fills this wallet's own slot.
  const encodedTransaction = request.params?.transaction;
  if (encodedTransaction) {
    const decoded = getTransactionDecoder().decode(bs58.decode(encodedTransaction));

    // WYSIWYS: the approval screen previews `message`, but this branch signs and
    // broadcasts `transaction`. Without this check a page could preview benign
    // bytes and have entirely different ones signed, so the two must agree
    // exactly before the key is ever used. The comparison is against the raw
    // message slice carried by the transaction, never a re-serialization of it.
    if (getBase58Decoder().decode(decoded.messageBytes) !== encodedMessage) {
      throw new Error(
        'Transaction does not match the approved message. The app sent transaction ' +
          'bytes that differ from the transaction shown for approval, so it was not signed.'
      );
    }

    const signed = await signTransactionWith(account.signer, decoded);
    return { signature: await broadcastForDApp(rpc, signed, sendConfig) };
  }

  const signed = await signApprovedMessage(account, encodedMessage);
  return { signature: await broadcastForDApp(rpc, signed, sendConfig) };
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
