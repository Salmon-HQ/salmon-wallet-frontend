/**
 * Noventia's recipient check on the send review, the mobile twin: a review
 * shows the reason and its proof; a block adds the full address and offers
 * "Send anyway" while it holds Confirm; links open in the browser.
 * Addresses here are synthetic.
 */
import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { RecipientAdvice } from '@salmon/shared';

jest.mock('@salmon/shared', () =>
  require('../../../test-utils/sharedWith').sharedWith({
    ...jest.requireActual('../../../test-utils/themeTokens'),
  })
);

jest.mock('react-native-reanimated', () => require('../../../test-utils/reanimatedStub'));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { RecipientCheckNotice } from './RecipientCheckNotice';

const ADDRESS = 'RecipientSyntheticAddress111111111111111111';

const advice = (decision: RecipientAdvice['decision']): RecipientAdvice => ({
  decision,
  reason: {
    code: 'not_a_wallet',
    decision,
    messageCode: 'verdict.recipient.token_mint',
    text: 'This address is a token mint.',
    params: {},
    factIds: [],
    proofs: [{ kind: 'solana-account', address: ADDRESS, slot: 300000000 }],
  },
});

describe('RecipientCheckNotice', () => {
  it('says the check is under way, quietly, while it runs', () => {
    render(
      <RecipientCheckNotice
        status="checking"
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={jest.fn()}
      />
    );
    expect(screen.getByTestId('send-review-noventia-checking')).toHaveTextContent(
      'send.noventia.checking'
    );
    expect(screen.queryByTestId('send-review-noventia')).toBeNull();
  });

  it('says the address was not checked when the check is unavailable, and offers no link', () => {
    render(
      <RecipientCheckNotice
        status="unavailable"
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={jest.fn()}
      />
    );
    expect(screen.getByText('send.noventia.unavailableTitle')).toBeTruthy();
    expect(screen.getByText('send.noventia.unavailableBody')).toBeTruthy();
    expect(screen.queryByTestId('send-review-noventia-source')).toBeNull();
    expect(screen.queryByTestId('send-review-noventia-send-anyway')).toBeNull();
  });

  let openURL: jest.SpyInstance;

  beforeEach(() => {
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  });

  it("shows Noventia's note on an allow quietly, with the link to the address and nothing to press", () => {
    render(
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
        onSendAnyway={jest.fn()}
      />
    );
    expect(screen.getByTestId('send-review-noventia-note')).toBeTruthy();
    expect(screen.getByText('send.noventia.noteTitle')).toBeTruthy();
    expect(screen.getByTestId('send-review-noventia-reason')).toHaveTextContent(
      'This is a new address and the first payment to it from the sender.'
    );
    fireEvent.press(screen.getByTestId('send-review-noventia-source'));
    expect(openURL).toHaveBeenLastCalledWith(
      `https://noventia.app/check/recipient#recipient=${ADDRESS}`
    );
    expect(screen.queryByTestId('send-review-noventia-send-anyway')).toBeNull();
    expect(screen.queryByTestId('send-review-noventia-proof')).toBeNull();
  });

  afterEach(() => {
    openURL.mockRestore();
  });

  it('shows a review with the reason and no Send anyway', () => {
    render(
      <RecipientCheckNotice
        status="advice"
        advice={advice('review')}
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={jest.fn()}
      />
    );

    expect(screen.getByText('send.noventia.reviewTitle')).toBeTruthy();
    expect(screen.getByTestId('send-review-noventia-reason')).toBeTruthy();
    expect(screen.queryByTestId('send-review-noventia-address')).toBeNull();
    expect(screen.queryByTestId('send-review-noventia-send-anyway')).toBeNull();
  });

  it('opens the proof and the address page in the browser', () => {
    render(
      <RecipientCheckNotice
        status="advice"
        advice={advice('review')}
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={jest.fn()}
      />
    );

    fireEvent.press(screen.getByTestId('send-review-noventia-proof'));
    expect(openURL).toHaveBeenLastCalledWith(`https://explorer.solana.com/address/${ADDRESS}`);
    fireEvent.press(screen.getByTestId('send-review-noventia-source'));
    expect(openURL).toHaveBeenLastCalledWith(
      `https://noventia.app/check/recipient#recipient=${ADDRESS}`
    );
  });

  it('shows a block with the full address, and Send anyway while it holds Confirm', () => {
    const onSendAnyway = jest.fn();
    render(
      <RecipientCheckNotice
        status="advice"
        advice={advice('block')}
        address={ADDRESS}
        holdsConfirm
        onSendAnyway={onSendAnyway}
      />
    );

    expect(screen.getByText('send.noventia.blockTitle')).toBeTruthy();
    expect(screen.getByTestId('send-review-noventia-address')).toBeTruthy();
    fireEvent.press(screen.getByTestId('send-review-noventia-send-anyway'));
    expect(onSendAnyway).toHaveBeenCalledTimes(1);
  });
});
