/**
 * Noventia recipient check: one call before the review's Confirm.
 *
 * `POST https://core.noventia.app/v1/public/recipient` (https://noventia.xyz/developers)
 * says what the address about to be paid is, compared with the sender's own
 * history, as one verdict: `allow`, `review` or `block`. The shapes below are
 * the subset of `@noventia/core-api` 1.50 (`PublicRecipientResponse`,
 * `Verdict`) this screen reads.
 *
 * The check advises and the user decides. Noventia holds no funds and signs
 * nothing:
 * - `allow`: nothing is shown, the review is as it was;
 * - `review`: one notice with the reason and its proof; Confirm stays open;
 * - `block`: the reason, the full address and the proof; Confirm waits for
 *   "Send anyway", then the user can send.
 *
 * Fail-open, and visible: with no key configured nothing is asked and the
 * review is as it was. When the check takes longer than 2.5 s, the service is
 * down, or it answers an error or something this module cannot read, the
 * outcome is `unavailable`: the review says the address was not checked and
 * Confirm stays open.
 *
 * Pre-warm: when the amount screen opens, {@link prewarmNoventiaConnection}
 * opens the connection to the core (DNS, TCP, TLS) with one OPTIONS request
 * that carries no key, no address, no amount and no wallet data, so the check
 * from the review reuses it. The core answers it before any key, limit or
 * credit is looked at.
 *
 * @module blockchain/solana/noventia-recipient
 */
import { getNoventiaApiKey } from '../../api/config';

export type NoventiaDecision = 'allow' | 'review' | 'block';

export type NoventiaProof =
  | { readonly kind: 'solana-tx'; readonly signature: string; readonly slot?: number }
  | { readonly kind: 'solana-account'; readonly address: string; readonly slot: number };

interface NoventiaReason {
  readonly code: string;
  readonly decision: NoventiaDecision;
  readonly messageCode: string;
  readonly text: string;
  readonly params: Readonly<Record<string, string | number>>;
  readonly factIds: readonly string[];
  readonly proofs: readonly NoventiaProof[];
}

interface NoventiaRecipientResponse {
  readonly verdict: {
    readonly decision: NoventiaDecision;
    readonly complete: boolean;
    readonly reasons: readonly NoventiaReason[];
  };
}

export interface NoventiaRecipientRequest {
  readonly from: string;
  readonly to: string;
  /** Absent for SOL. */
  readonly mint?: string;
  /** A whole number in the token's smallest units. */
  readonly amount?: string;
}

/** What the review shows: a `review` or a `block`, with its strictest reason. */
export interface RecipientAdvice {
  readonly decision: Exclude<NoventiaDecision, 'allow'>;
  readonly reason: NoventiaReason;
}

/**
 * What the review shows on an `allow` that carries a line worth reading: the
 * core's note that the recipient is a new address and this is the first
 * payment to it. Nothing to act on; Confirm is untouched.
 */
export interface RecipientNote {
  readonly reason: NoventiaReason;
}

/**
 * The `allow` reasons the review shows as a note. The core sends this one for
 * a recipient with no transactions under its review amount; above it the same
 * address is a `review`. Every other `allow` shows nothing.
 */
const NOTE_CODES: readonly string[] = ['young_recipient'];

const NOVENTIA_API_URL = 'https://core.noventia.app';
/** The host pattern a browser grants before the check may call Noventia. */
export const NOVENTIA_API_HOST_PATTERN = `${NOVENTIA_API_URL}/*`;
/** Past this, the review says the check is unavailable and Confirm stays open. */
export const RECIPIENT_CHECK_TIMEOUT_MS = 2500;

/**
 * What the review shows for one transfer:
 * - `clear`: an `allow`; nothing is shown;
 * - `note`: an `allow` with the core's note about a new address; a quiet
 *   line, Confirm untouched;
 * - `advice`: a `review` or a `block`, with its reason;
 * - `unavailable`: no answer in time, an error, or an answer this module
 *   cannot read; the review says the address was not checked.
 */
export type RecipientCheckOutcome =
  | { readonly status: 'clear' }
  | { readonly status: 'note'; readonly note: RecipientNote }
  | { readonly status: 'advice'; readonly advice: RecipientAdvice }
  | { readonly status: 'unavailable' };

/**
 * Where a platform asks the user before the wallet may call Noventia. The
 * extension holds {@link NOVENTIA_API_HOST_PATTERN} as an optional host
 * permission, so an update never asks every user for it; mobile has nothing
 * to ask and passes none.
 */
export interface RecipientCheckAccess {
  /** Whether the check may call Noventia now. Never prompts. */
  granted: () => Promise<boolean>;
  /**
   * Called from the tap that opens the review, the one moment a browser
   * shows its prompt. Asks the user once at most; resolves with whether the
   * check may run.
   */
  request: () => Promise<boolean>;
}

/** Whether a check will run at all: a Noventia API key is configured. */
export function isRecipientCheckEnabled(): boolean {
  return !!getNoventiaApiKey();
}

const DECISIONS: readonly NoventiaDecision[] = ['allow', 'review', 'block'];

function isProof(value: unknown): value is NoventiaProof {
  if (!value || typeof value !== 'object') return false;
  const proof = value as Record<string, unknown>;
  if (proof.kind === 'solana-tx') return typeof proof.signature === 'string';
  if (proof.kind === 'solana-account') {
    return typeof proof.address === 'string' && typeof proof.slot === 'number';
  }
  return false;
}

/**
 * The answer as the review reads it, or `null` when there is nothing to show:
 * an `allow`, or an answer that is not the shape the core publishes.
 */
export function toRecipientAdvice(response: unknown): RecipientAdvice | null {
  const verdict = (response as NoventiaRecipientResponse | null)?.verdict;
  if (!verdict || !DECISIONS.includes(verdict.decision)) return null;
  if (verdict.decision === 'allow') return null;
  // Reasons come strictest first.
  const reason = Array.isArray(verdict.reasons) ? verdict.reasons[0] : undefined;
  if (!reason || typeof reason.text !== 'string' || reason.text.trim() === '') return null;
  const proofs = Array.isArray(reason.proofs) ? reason.proofs.filter(isProof) : [];
  return { decision: verdict.decision, reason: { ...reason, proofs } };
}

/**
 * The note on an `allow`, or `null`: the first `allow` reason in
 * {@link NOTE_CODES} with a sentence to show.
 */
function toRecipientNote(verdict: NoventiaRecipientResponse['verdict']): RecipientNote | null {
  const reasons = Array.isArray(verdict.reasons) ? verdict.reasons : [];
  const reason = reasons.find(
    (r) =>
      !!r &&
      r.decision === 'allow' &&
      NOTE_CODES.includes(r.code) &&
      typeof r.text === 'string' &&
      r.text.trim() !== ''
  );
  if (!reason) return null;
  const proofs = Array.isArray(reason.proofs) ? reason.proofs.filter(isProof) : [];
  return { reason: { ...reason, proofs } };
}

/**
 * The outcome of an answer: on `allow` the note when there is one, else
 * `clear`; the advice on `review` or `block`; else `unavailable`.
 */
function toRecipientOutcome(response: unknown): RecipientCheckOutcome {
  const verdict = (response as NoventiaRecipientResponse | null)?.verdict;
  if (verdict?.decision === 'allow') {
    const note = toRecipientNote(verdict);
    return note ? { status: 'note', note } : { status: 'clear' };
  }
  const advice = toRecipientAdvice(response);
  return advice ? { status: 'advice', advice } : { status: 'unavailable' };
}

/**
 * One call per transfer. Never throws: a failure, an error answer, an answer
 * this module cannot read and any answer that takes longer than
 * {@link RECIPIENT_CHECK_TIMEOUT_MS} resolve to `unavailable`. With no key
 * configured it is `clear` and nothing is sent.
 */
export async function checkRecipientOutcome(
  request: NoventiaRecipientRequest
): Promise<RecipientCheckOutcome> {
  const apiKey = getNoventiaApiKey();
  if (!apiKey) return { status: 'clear' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RECIPIENT_CHECK_TIMEOUT_MS);
  try {
    const res = await fetch(`${NOVENTIA_API_URL}/v1/public/recipient`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(request),
      // No cookies, as the pre-warm: both share one connection pool.
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!res.ok) return { status: 'unavailable' };
    return toRecipientOutcome(await res.json());
  } catch {
    return { status: 'unavailable' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Opens the connection to the core before the review needs it: one OPTIONS
 * request to the check's own address, with no key, no body and no wallet
 * data. Fire-and-forget: nothing waits for it and every error is dropped.
 * The core sees that a connection was opened (an IP address and a time) and
 * nothing else. A no-op when the check is off.
 */
export function prewarmNoventiaConnection(): void {
  if (!getNoventiaApiKey()) return;
  try {
    void fetch(`${NOVENTIA_API_URL}/v1/public/recipient`, {
      method: 'OPTIONS',
      credentials: 'omit',
    }).catch(() => undefined);
  } catch {
    // A platform without fetch: nothing to warm.
  }
}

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
