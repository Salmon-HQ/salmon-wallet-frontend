/**
 * @vitest-environment jsdom
 *
 * Noventia's recipient check on the send review: a review shows the reason
 * and its proof and lets Confirm through; a block adds the full address and
 * offers "Send anyway" while it holds Confirm. Addresses here are synthetic.
 */
import React from 'react';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { RecipientAdvice } from '@salmon/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderInMode } from '../../../test/render-in-mode';
import { RecipientCheckNotice } from './RecipientCheckNotice';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

afterEach(cleanup);

const ADDRESS = 'RecipientSyntheticAddress111111111111111111';
const SIGNATURE =
  '5Synthetic1Signature2For3Tests4Only5NotOnChain6Anywhere7AbCdEfGhJkLmNpQrStUvWxYz'; // no-secrets-ignore: synthetic, made up for this test

const advice = (decision: RecipientAdvice['decision']): RecipientAdvice => ({
  decision,
  reason: {
    code: 'look_alike_address',
    decision,
    messageCode: 'verdict.recipient.look_alike_address',
    text: 'Same first and last characters as an address you paid before.',
    params: {},
    factIds: [],
    proofs: [{ kind: 'solana-tx', signature: SIGNATURE, slot: 300000000 }],
  },
});

describe('RecipientCheckNotice', () => {
  it('says the check is under way, quietly, while it runs', () => {
    renderInMode(
      'dark',
      <RecipientCheckNotice
        status="checking"
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={vi.fn()}
      />
    );
    expect(screen.getByTestId('send-review-noventia-checking').textContent).toBe(
      'send.noventia.checking'
    );
    expect(screen.queryByTestId('send-review-noventia')).toBeNull();
  });

  it("shows Noventia's note on an allow quietly, with the link to the address and nothing to press", () => {
    renderInMode(
      'dark',
      <RecipientCheckNotice
        status="note"
        note={{
          reason: {
            ...advice('review').reason,
            code: 'young_recipient',
            decision: 'allow',
            messageCode: 'verdict.recipient.new_address_first_payment',
            text: 'This is a new address and the first payment to it from the sender.',
            proofs: [],
          },
        }}
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={vi.fn()}
      />
    );
    const notice = screen.getByTestId('send-review-noventia-note');
    expect(notice.getAttribute('role')).toBe('status');
    expect(notice.textContent).toContain('send.noventia.noteTitle');
    expect(screen.getByTestId('send-review-noventia-reason').textContent).toBe(
      'This is a new address and the first payment to it from the sender.'
    );
    expect(screen.getByTestId('send-review-noventia-source').getAttribute('href')).toBe(
      `https://noventia.app/check/recipient#recipient=${ADDRESS}`
    );
    expect(screen.queryByTestId('send-review-noventia-send-anyway')).toBeNull();
    expect(screen.queryByTestId('send-review-noventia-proof')).toBeNull();
  });

  it('says the address was not checked when the check is unavailable, and offers no link', () => {
    renderInMode(
      'dark',
      <RecipientCheckNotice
        status="unavailable"
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={vi.fn()}
      />
    );
    expect(screen.getByText('send.noventia.unavailableTitle')).toBeTruthy();
    expect(screen.getByText('send.noventia.unavailableBody')).toBeTruthy();
    expect(screen.queryByTestId('send-review-noventia-source')).toBeNull();
    expect(screen.queryByTestId('send-review-noventia-send-anyway')).toBeNull();
  });

  it('shows a review as a warning with the reason, the proof and the source; no Send anyway', () => {
    renderInMode(
      'dark',
      <RecipientCheckNotice
        status="advice"
        advice={advice('review')}
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={vi.fn()}
      />
    );

    expect(screen.getByText('send.noventia.reviewTitle')).toBeTruthy();
    expect(screen.getByTestId('send-review-noventia-reason').textContent).toContain(
      'Same first and last characters'
    );
    expect(screen.getByTestId('send-review-noventia-proof').getAttribute('href')).toBe(
      `https://explorer.solana.com/tx/${SIGNATURE}`
    );
    expect(screen.getByTestId('send-review-noventia-source').getAttribute('href')).toBe(
      `https://noventia.app/check/recipient#recipient=${ADDRESS}`
    );
    expect(screen.queryByTestId('send-review-noventia-address')).toBeNull();
    expect(screen.queryByTestId('send-review-noventia-send-anyway')).toBeNull();
  });

  it('opens every link in a new tab without handing it the opener', () => {
    renderInMode(
      'dark',
      <RecipientCheckNotice
        status="advice"
        advice={advice('review')}
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={vi.fn()}
      />
    );
    for (const id of ['send-review-noventia-proof', 'send-review-noventia-source']) {
      const link = screen.getByTestId(id);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });

  it('shows a block with the full address, and Send anyway while it holds Confirm', () => {
    const onSendAnyway = vi.fn();
    renderInMode(
      'dark',
      <RecipientCheckNotice
        status="advice"
        advice={advice('block')}
        address={ADDRESS}
        holdsConfirm
        onSendAnyway={onSendAnyway}
      />
    );

    expect(screen.getByText('send.noventia.blockTitle')).toBeTruthy();
    // The full address, in four-character chunks for scanning.
    const shown = screen.getByTestId('send-review-noventia-address').textContent ?? '';
    expect(shown.replace(/\s/g, '')).toBe(ADDRESS);
    expect(shown.split(' ')[0]).toBe(ADDRESS.slice(0, 4));
    fireEvent.click(screen.getByTestId('send-review-noventia-send-anyway'));
    expect(onSendAnyway).toHaveBeenCalledTimes(1);
  });

  it('drops Send anyway once the user has sent anyway', () => {
    renderInMode(
      'dark',
      <RecipientCheckNotice
        status="advice"
        advice={advice('block')}
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={vi.fn()}
      />
    );
    expect(screen.getByTestId('send-review-noventia-address')).toBeTruthy();
    expect(screen.queryByTestId('send-review-noventia-send-anyway')).toBeNull();
  });
});
