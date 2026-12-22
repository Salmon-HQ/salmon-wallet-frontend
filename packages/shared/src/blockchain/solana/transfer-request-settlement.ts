/**
 * Did anyone pay this transfer request? Asked of the network by the wallet
 * that issued it (spec 033, research §R4).
 *
 * The rule is Salmon Pay's: a signature that names the reference is not a
 * payment. The transfer is final, it carries the requested mint, it lands in
 * an account the receiver owns, and it moves at least the requested amount —
 * all four, or the request stays pending. `finalized`, not the wallet's usual
 * `confirmed`, because this credits someone else's transfer.
 */
import { address } from '@solana/kit';
import type { Signature } from '@solana/kit';
import type { SolanaRpc } from './networks';

export interface TransferRequestSettlementQuery {
  /** The request's reference key. */
  reference: string;
  /** The requested mint. */
  mint: string;
  /** The receiver's own address: the owner of the token account, never the token account itself. */
  recipientOwner: string;
  /** The requested amount in atomic units. */
  amountAtomic: string;
  /** The last signature an earlier check examined: this one looks only at what came after it. */
  after?: string;
  /**
   * Where earlier checks ran out of pages on their way down to `after`, newest
   * first: this one goes on down from the last of them.
   */
  marks?: string[];
}

/** Where the next check takes up: handed back as `query.after` and `query.marks`. */
export interface TransferRequestResumePoint {
  after?: string;
  marks?: string[];
}

export interface TransferRequestSettlement {
  signature: string;
  /**
   * Whose tokens left: the owner of the token account this mint was debited
   * from. The fee payer is not that party whenever a relayer or a third
   * account pays the fee, so it is only the fallback.
   */
  payer: string;
  /** Seconds, as the RPC reports it; null when the node has none. */
  blockTime: number | null;
  /** What the receiver gained, atomic units; absent on a settlement stored before it was recorded. */
  receivedAtomic?: string;
}

/** One page of the signature list, at the RPC's own maximum. */
const SIGNATURE_PAGE_LIMIT = 1000;

/**
 * Pages walked per check. Ten thousand finalized signatures naming one fresh
 * reference is an attack, not use, and the wallet stops rather than paging
 * forever on someone else's dime.
 */
const MAX_SIGNATURE_PAGES = 10;

/**
 * A walk that runs out of pages leaves its mark one page short of where it
 * stopped. The walk that later starts at the mark above then reads this mark
 * as an ordinary entry and still has a page left to meet the resume point
 * right under it.
 */
const MARK_AFTER_PAGES = MAX_SIGNATURE_PAGES - 1;

/** Marks kept per request; past this the newest are dropped, and walked again later. */
const MAX_WALK_MARKS = 128;

/**
 * Transactions fetched per check. The signature list is one call per thousand
 * entries, but deciding whether an entry settles the request costs a
 * `getTransaction` each, so a reference buried under thousands of signatures
 * would otherwise turn a five-second poll into a flood against the receiver's
 * own node.
 *
 * Signatures that only name the reference, posted *before* the payer pays, are
 * read through at this pace: each check tells its caller where it stopped
 * (`onResume`) and the next one goes on from there (`after`), so they delay a
 * payment and cannot hide it. Posting them afterwards changes nothing for a
 * search that advances, because it runs oldest first.
 *
 * When the pages run out before the list reaches the resume point, the point
 * stays where it was rather than skip what lies between, and the check tells
 * its caller how far down it got (`marks`): the next ones go on down from
 * there, then read the stretches between the marks from the oldest up, so a
 * list longer than one check can walk delays a payment and cannot hide it
 * either.
 */
const MAX_TRANSACTION_LOOKUPS = 60;

interface TokenBalanceLike {
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string };
}

/** The owner whose account this mint was debited from, when the meta names one. */
function debitedOwner(
  pre: readonly TokenBalanceLike[] | undefined,
  post: readonly TokenBalanceLike[] | undefined,
  mint: string,
  recipientOwner: string
): string | null {
  for (const before of pre ?? []) {
    if (before.mint !== mint || !before.owner || before.owner === recipientOwner) continue;
    const after = (post ?? []).find(
      (balance) => balance.mint === mint && balance.owner === before.owner
    );
    const left = BigInt(before.uiTokenAmount.amount) - BigInt(after?.uiTokenAmount.amount ?? '0');
    if (left > 0n) return before.owner;
  }
  return null;
}

function ownedDelta(
  balances: readonly TokenBalanceLike[] | undefined,
  mint: string,
  owner: string
): bigint {
  let total = 0n;
  for (const balance of balances ?? []) {
    if (balance.mint === mint && balance.owner === owner) {
      total += BigInt(balance.uiTokenAmount.amount);
    }
  }
  return total;
}

type SignatureEntry = { signature: string; err: unknown };

/**
 * The finalized signatures that name the reference, from `from` (or the
 * newest) down, oldest first, and where the walk ended:
 * - `floor`: it met `after`, so the entries are everything between the two.
 * - `bottom`: the list ended. With no `after` that is everything; with one,
 *   the node answered with a list that lacks it.
 * - `budget`: the pages ran out; `mark` is where the next walk goes on from.
 *
 * `after` is looked for in the answers rather than handed to the node as
 * `until`: a node that does not know a signature ignores it or answers with
 * an empty list, and only seeing the entry proves nothing lies between.
 *
 * Reading only the newest page hides a payment from the receiver: anyone who
 * sees the request's QR knows the reference, and transactions that merely name
 * it — failed ones included — push the real payment out of the page. Whoever
 * buries a payment has to do it before that payment is made, so the oldest
 * entries are examined first.
 */
async function referenceSignatures(
  rpc: SolanaRpc,
  reference: string,
  after: string | undefined,
  from: string | undefined
): Promise<{ entries: SignatureEntry[]; reached: 'floor' | 'bottom' | 'budget'; mark?: string }> {
  const collected: SignatureEntry[] = [];
  const done = (reached: 'floor' | 'bottom' | 'budget', mark?: string) => ({
    entries: collected.reverse(),
    reached,
    mark,
  });
  let before = from as Signature | undefined;
  let mark: string | undefined;

  for (let page = 1; page <= MAX_SIGNATURE_PAGES; page += 1) {
    const entries: readonly SignatureEntry[] = await rpc
      .getSignaturesForAddress(address(reference), {
        limit: SIGNATURE_PAGE_LIMIT,
        commitment: 'finalized',
        ...(before ? { before } : {}),
      })
      .send();

    const floor = after ? entries.findIndex((entry) => entry.signature === after) : -1;
    if (floor >= 0) {
      collected.push(...entries.slice(0, floor));
      return done('floor');
    }
    collected.push(...entries);
    if (entries.length < SIGNATURE_PAGE_LIMIT) return done('bottom');
    before = entries[entries.length - 1]?.signature as Signature;
    if (page === MARK_AFTER_PAGES) mark = before;
  }

  return done('budget', mark);
}

/**
 * The finalized transfer that settles the request, or null while nothing does.
 * Throws when the RPC does: the caller keeps its last known state.
 *
 * `onResume` hears where the next check takes up when this one settled
 * nothing: the last signature it ruled out, and the marks of the walks that
 * ran out of pages.
 */
export async function findTransferRequestSettlement(
  rpc: SolanaRpc,
  query: TransferRequestSettlementQuery,
  onResume?: (point: TransferRequestResumePoint) => void
): Promise<TransferRequestSettlement | null> {
  const marks = query.marks ?? [];
  const { entries, reached, mark } = await referenceSignatures(
    rpc,
    query.reference,
    query.after,
    marks[marks.length - 1]
  );
  const wanted = BigInt(query.amountAtomic);
  let lookups = 0;
  let examined: string | undefined;
  // Once the node could not return a transaction, or returned it without its
  // details, the resume point stops before it: the next check asks for it again instead of passing over it.
  let unread = false;
  const ruledOut = (readAll: boolean) => {
    onResume?.(resumePoint(readAll));
    return null;
  };
  const resumePoint = (readAll: boolean): TransferRequestResumePoint => {
    // The pages ran out: one more mark, and the next check goes on down.
    if (reached === 'budget' && mark) {
      return { after: query.after, marks: [...marks, mark].slice(-MAX_WALK_MARKS) };
    }
    // The node's list ended without the resume point in it. Under a mark that
    // answer is not built on: the marks go and the next check starts from the
    // newest entry. From the newest entry it is this node's whole list, read
    // as a first check reads one, so a node that never knew the point is not
    // asked about it forever; an empty answer moves nothing.
    if (reached === 'bottom' && query.after) {
      return { after: (marks.length ? undefined : examined) ?? query.after };
    }
    // An entry the node could not return holds the resume point under it, so
    // the next check starts over from the newest entry rather than wait there.
    if (unread) return { after: examined ?? query.after };
    // The stretch under the last mark: read to its end, that mark is spent.
    const left = readAll ? marks.slice(0, -1) : marks;
    return { after: examined ?? query.after, ...(left.length ? { marks: left } : {}) };
  };

  for (const entry of entries) {
    if (entry.err) {
      if (!unread) examined = entry.signature;
      continue;
    }
    if (lookups >= MAX_TRANSACTION_LOOKUPS) return ruledOut(false);
    lookups += 1;

    const transaction = await rpc
      .getTransaction(entry.signature as Signature, {
        encoding: 'jsonParsed',
        commitment: 'finalized',
        maxSupportedTransactionVersion: 1,
      })
      .send();
    if (!transaction?.meta) {
      unread = true;
      continue;
    }
    if (!unread) examined = entry.signature;
    if (transaction.meta.err) continue;

    const delta =
      ownedDelta(transaction.meta.postTokenBalances, query.mint, query.recipientOwner) -
      ownedDelta(transaction.meta.preTokenBalances, query.mint, query.recipientOwner);
    // At least the amount, as the Solana Pay standard validates a transfer: a
    // payer who rounds up has paid.
    if (delta < wanted) continue;

    const feePayer = transaction.transaction.message.accountKeys[0]?.pubkey;
    const payer =
      debitedOwner(
        transaction.meta.preTokenBalances,
        transaction.meta.postTokenBalances,
        query.mint,
        query.recipientOwner
      ) ?? (feePayer ? String(feePayer) : '');
    return {
      signature: entry.signature,
      payer,
      blockTime: transaction.blockTime === null ? null : Number(transaction.blockTime),
      receivedAtomic: delta.toString(),
    };
  }

  return ruledOut(true);
}
