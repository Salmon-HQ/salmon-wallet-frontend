/**
 * What the wallet does with a dApp's request: describe it before the user
 * decides (fee, effects, each transaction of a batch) and, once approved, sign
 * it with the account's signer. Every signature a site or another app obtains
 * goes through an `approveSolana*` function here, with its checks:
 * what-you-see-is-what-you-sign, transaction lookalikes, sign-in bound to the
 * requesting origin.
 *
 * @module core/dapp-approval
 */
import bs58 from 'bs58';
import {
  decompileTransactionMessage,
  getBase58Decoder,
  getBase64Decoder,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  getTransactionDecoder,
  getTransactionEncoder,
} from '@solana/kit';
import type {
  Address,
  Base64EncodedWireTransaction,
  Commitment,
  ReadonlyUint8Array,
  Slot,
  TransactionMessageBytes,
  TransactionMessageBytesBase64,
  V1TransactionConfig,
} from '@solana/kit';
import { address } from '@solana/addresses';
import {
  assertSiwsTextBoundToOrigin,
  buildOffchainMessageV1,
  buildTransactionFromEncodedMessage,
  emptySignatureMap,
  fetchAndMergeNetworkConfigs,
  isTransactionLookalike,
  opensWithAdvanceNonce,
  parseOffchainMessageV1,
  previewTransactionEffects,
  readTransactionReach,
  sendExpectingOutcome,
  signBytesWith,
  signOffchainMessage,
  signSiwsMessage,
  signTransactionsWith,
  signTransactionWith,
  TransactionLookalikeMessageError,
  UnsupportedTransactionVersionError,
} from '../blockchain';
import type {
  BatchItemReading,
  ParsedSolanaTransaction,
  ResolveSymbolFn,
  SolanaAccount,
  SolanaSignInInputFields,
  TransactionEffects,
} from '../blockchain';
import type {
  DAppSignAllTransactionsApprovalPayload,
  DAppSignInApprovalPayload,
  DAppSignMessageApprovalPayload,
  DAppSignOffchainMessageApprovalPayload,
  DAppSignTransactionApprovalPayload,
  DAppSignAndSendTransactionApprovalPayload,
  DAppTransactionRequest,
} from '../types';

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
