import type {
  RecipientAdvice,
  RecipientCheckOutcome,
} from '../../blockchain/solana/noventia-recipient';

/**
 * Where Noventia's check of the transfer on the review is (`useSendFlowState`):
 * `off` (not asked, or off), `checking`, `clear` (an `allow`), `advice` (a
 * `review` or a `block`) or `unavailable` (slow, failed or unreadable).
 */
export type RecipientCheckStatus = 'off' | 'checking' | RecipientCheckOutcome['status'];

/**
 * Props for the RecipientCheckNotice component (base - platform-agnostic).
 *
 * Noventia's recipient check on the send review. The review renders at once
 * and the check loads into it: a quiet line while it runs; for a `review` the
 * reason and its on-chain proof, Confirm open; for a `block` the reason, the
 * full address and the proof, Confirm waiting for "Send anyway"; when the
 * check is unavailable (slow, failed), a notice that the address was not
 * checked, Confirm open. An `allow` or a check that is off shows nothing.
 * Advice links to Noventia's page about the address ("Checked by Noventia").
 * Built on WarningNotice on both twins.
 */
export interface RecipientCheckNoticePropsBase {
  /** What to show: the check under way, the check unavailable, or the advice. */
  status: Extract<RecipientCheckStatus, 'checking' | 'unavailable' | 'advice'>;
  /** The advice from `useSendFlowState().recipientCheck`; read when `status` is `advice`. */
  advice?: RecipientAdvice | null;
  /** The address about to be paid, in full. */
  address: string;
  /** Block only: true while Confirm waits for "Send anyway". */
  holdsConfirm: boolean;
  /** Block only: the user read the reason and sends anyway. */
  onSendAnyway: () => void;
}
