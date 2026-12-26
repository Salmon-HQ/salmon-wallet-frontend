/**
 * What the send review shows about Noventia's recipient check, decided once
 * for both twins: whether there is a notice at all, and how it states a
 * `review` or a `block`. The twins draw it.
 */
import type { RecipientAdvice, RecipientNote } from '../blockchain';
import type {
  RecipientCheckNoticePropsBase,
  RecipientCheckStatus,
  WarningNoticeTone,
} from '../types';

/** The part of the notice's props the check decides; null shows nothing. */
export function recipientCheckNotice(
  advice: RecipientAdvice | null,
  note: RecipientNote | null,
  status: RecipientCheckStatus
): Pick<RecipientCheckNoticePropsBase, 'status' | 'advice' | 'note'> | null {
  if (advice) return { status: 'advice', advice, note };
  if (note) return { status: 'note', advice, note };
  if (status === 'checking' || status === 'unavailable') return { status, advice, note };
  return null;
}

export interface RecipientAdviceDisplay {
  tone: WarningNoticeTone;
  /** Translation key of the notice's title. */
  titleKey: string;
  /** A `block` shows the full address. */
  showsAddress: boolean;
  /** "Send anyway" is offered while a `block` holds Confirm. */
  offersSendAnyway: boolean;
}

/** How the notice states a `review` or a `block`. */
export function recipientAdviceDisplay(
  advice: RecipientAdvice,
  holdsConfirm: boolean
): RecipientAdviceDisplay {
  return advice.decision === 'block'
    ? {
        tone: 'error',
        titleKey: 'send.noventia.blockTitle',
        showsAddress: true,
        offersSendAnyway: holdsConfirm,
      }
    : {
        tone: 'warning',
        titleKey: 'send.noventia.reviewTitle',
        showsAddress: false,
        offersSendAnyway: false,
      };
}
