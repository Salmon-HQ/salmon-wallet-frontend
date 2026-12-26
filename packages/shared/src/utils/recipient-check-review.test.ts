import { describe, expect, it } from 'vitest';

import type { RecipientAdvice, RecipientNote } from '../blockchain';
import { recipientAdviceDisplay, recipientCheckNotice } from './recipient-check-review';

const reason = (decision: 'allow' | 'review' | 'block') => ({
  code: 'code',
  decision,
  messageCode: 'message.code',
  text: 'A reason.',
  params: {},
  factIds: [],
  proofs: [],
});
const advice = (decision: 'review' | 'block'): RecipientAdvice => ({
  decision,
  reason: reason(decision),
});
const note: RecipientNote = { reason: reason('allow') };

describe('recipientCheckNotice', () => {
  it('shows nothing while the check is off, and on a plain allow', () => {
    expect(recipientCheckNotice(null, null, 'off')).toBeNull();
    expect(recipientCheckNotice(null, null, 'clear')).toBeNull();
  });

  it('says that the check runs, and that it is unavailable', () => {
    expect(recipientCheckNotice(null, null, 'checking')?.status).toBe('checking');
    expect(recipientCheckNotice(null, null, 'unavailable')?.status).toBe('unavailable');
  });

  it('shows the note of an allow, and the advice before anything else', () => {
    expect(recipientCheckNotice(null, note, 'note')).toEqual({
      status: 'note',
      advice: null,
      note,
    });
    const block = advice('block');
    expect(recipientCheckNotice(block, null, 'advice')).toEqual({
      status: 'advice',
      advice: block,
      note: null,
    });
    expect(recipientCheckNotice(block, note, 'checking')?.status).toBe('advice');
  });
});

describe('recipientAdviceDisplay', () => {
  it('states a review as a warning with nothing to pass', () => {
    for (const holds of [true, false]) {
      expect(recipientAdviceDisplay(advice('review'), holds)).toEqual({
        tone: 'warning',
        titleKey: 'send.noventia.reviewTitle',
        showsAddress: false,
        offersSendAnyway: false,
      });
    }
  });

  it('states a block with the full address, and offers "Send anyway" while it holds Confirm', () => {
    expect(recipientAdviceDisplay(advice('block'), true)).toEqual({
      tone: 'error',
      titleKey: 'send.noventia.blockTitle',
      showsAddress: true,
      offersSendAnyway: true,
    });
    expect(recipientAdviceDisplay(advice('block'), false).offersSendAnyway).toBe(false);
  });
});
