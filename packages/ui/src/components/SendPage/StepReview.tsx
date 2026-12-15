/**
 * Send · review and sign — CORE 06, on the DOM.
 *
 * The mobile twin is `apps/mobile/app/(app)/send/review.tsx` — and, with a
 * collectible, `app/(app)/nft/[id]/review.tsx`. The last screen before the
 * money moves: the fee is the flow's own estimate, confirm calls the flow's
 * `submit`, and there is no spinner on the control — the tap hands the screen
 * to the wait. A failed transfer is not reported here; the passage owns it.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  fontFamily,
  fontSize,
  fontWeight,
  formatTokenAmount,
  getShortAddress,
  isSendRequestUnderfunded,
  sendRequestReviewRows,
  spacing,
  type NftData,
  type RecipientAdvice,
  type RecipientCheckStatus,
  type RecipientNote,
  type SendRecipient,
  type SendRequest,
  type SendToken,
} from '@salmon/shared';

import { useSemantic } from '../../theme/ThemeProvider';
import { PrimaryButton, SecondaryButton } from '../Button';
import { Card } from '../Card';
import { KeyValueRow } from '../KeyValueRow';
import { NftMedia } from '../NftMedia';
import { RecipientCheckNotice } from '../RecipientCheckNotice';
import { WarningNotice } from '../WarningNotice';
import { SendScreen } from './SendScreen';
import { TokenPickerSheet } from '../TokenPickerSheet';

export interface StepReviewProps {
  recipient: SendRecipient;
  onBack: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  /** The commit is in flight: the controls and the back go dead. */
  isSending: boolean;
  /** The token half. */
  token: SendToken | null;
  tokens: SendToken[];
  tokensLoading: boolean;
  amount: string;
  estimatedFee: string | null;
  estimateFee: () => void;
  feeEstimateFailed: boolean;
  /** A token picked here that no longer covers the amount sends the user back. */
  onSelectToken: (token: SendToken) => void;
  /** The collectible half. */
  nft?: NftData | null;
  /** The collectible's own failure, drawn on the card as mobile does. */
  nftError?: string | null;
  /** Started from a payment request: what it fixed is not offered for change. */
  request?: SendRequest | null;
  /** The live balance of the token, to refuse a request it does not cover. */
  liveBalance?: number;
  /** Translation key of the flow's warning about an off-curve recipient. */
  recipientWarning?: string | null;
  /** Noventia's advice on this transfer (`useSendFlowState`); null shows nothing. */
  recipientCheck?: RecipientAdvice | null;
  /** Noventia's note on an `allow` (a new address, a first payment to it); null shows nothing. */
  recipientCheckNote?: RecipientNote | null;
  /**
   * Where the check is (`useSendFlowState`): `checking` shows a quiet line and
   * `unavailable` says the address was not checked. The review never waits.
   */
  recipientCheckStatus?: RecipientCheckStatus;
  /** Asks for the check once per transfer, as the fee is asked. */
  runRecipientCheck?: () => void;
  /** A block holds Confirm until "Send anyway". */
  recipientCheckHoldsConfirm?: boolean;
  onSendAnyway?: () => void;
}

export function StepReview({
  recipient,
  onBack,
  onCancel,
  onConfirm,
  isSending,
  token,
  tokens,
  tokensLoading,
  amount,
  estimatedFee,
  estimateFee,
  feeEstimateFailed,
  onSelectToken,
  nft,
  nftError,
  request = null,
  liveBalance,
  recipientWarning = null,
  recipientCheck = null,
  recipientCheckNote = null,
  recipientCheckStatus = 'off',
  runRecipientCheck,
  recipientCheckHoldsConfirm = false,
  onSendAnyway,
}: StepReviewProps) {
  const { t } = useTranslation();
  const semantic = useSemantic();
  const [pickerOpen, setPickerOpen] = useState(false);

  // A request fixed the token and the amount; a balance that does not cover
  // it blocks the commit — the wallet never substitutes another token
  // (spec 033 FR-021, FR-023).
  const requestRows = sendRequestReviewRows(request);
  const insufficient = isSendRequestUnderfunded(request, amount, liveBalance);

  // What the transfer will actually pay. When a domain was typed, the
  // resolved address is the destination — showing the domain here would ask
  // the user to sign for something this screen never displayed.
  const destinationAddress = recipient.resolvedAddress || recipient.address;
  const resolvedFromDomain =
    recipient.resolvedAddress && recipient.resolvedAddress !== recipient.address
      ? recipient.address
      : null;

  // Ask only if the flow is not already holding the answer for this pair.
  useEffect(() => {
    if (!nft && !estimatedFee) estimateFee();
  }, [nft, estimatedFee, estimateFee]);

  // Noventia's recipient check, once per transfer of a token; a collectible skips it.
  useEffect(() => {
    if (!nft) runRecipientCheck?.();
  }, [nft, runRecipientCheck]);

  const handleSelectToken = useCallback(
    (next: SendToken) => {
      onSelectToken(next);
      setPickerOpen(false);
    },
    [onSelectToken]
  );

  const amountDisplay = token ? `${formatTokenAmount(parseFloat(amount))} ${token.symbol}` : '';

  if (nft) {
    return (
      <SendScreen
        testID="nft-send-review-screen"
        onBack={onBack}
        backDisabled={isSending}
        title={t('nft.send.reviewTitle')}
        subtitle={nft.name}
        action={
          <PrimaryButton
            testID="nft-send-confirm-button"
            onPress={onConfirm}
            // It may have landed: a second press would sign a second transfer.
            disabled={isSending || nftError === 'transaction.errors.broadcastUnknown'}
            loading={isSending}
          >
            {t('actions.send')}
          </PrimaryButton>
        }
      >
        <NftMedia
          testID="nft-send-review-media"
          image={nft.image}
          alt={t('nft.detail.imageAlt', { name: nft.name })}
          style={{ width: '50%', marginInline: 'auto' }}
        />
        <Card padding="lg" gap={spacing.md} testID="nft-send-review-summary">
          <KeyValueRow label={t('nft.detail.title')} value={nft.name ?? ''} />
          {!!nft.collectionName && (
            <KeyValueRow
              label={t('nft.detail.collection')}
              value={nft.collectionName}
              valueTone="secondary"
            />
          )}
          <KeyValueRow
            testID="nft-send-review-recipient"
            label={t('token.send.recipient')}
            value={getShortAddress(destinationAddress) ?? destinationAddress}
          />
          {resolvedFromDomain !== null && (
            <KeyValueRow
              testID="nft-send-review-resolved-from"
              label={t('send.recipient')}
              value={resolvedFromDomain}
              valueTone="secondary"
            />
          )}
        </Card>

        {!!nftError && <WarningNotice tone="error" title={t(nftError)} />}
      </SendScreen>
    );
  }

  return (
    <SendScreen
      testID="send-review-screen"
      onBack={onBack}
      backDisabled={isSending}
      title={t('send.screens.reviewTitle')}
      subtitle={t('send.screens.reviewSubtitle')}
      action={
        <>
          {/* The cancel sits above the commit: the decision reads down to the
              control that performs it. */}
          <SecondaryButton
            testID="send-confirm-cancel-button"
            onPress={onCancel}
            disabled={isSending}
          >
            {t('actions.cancel')}
          </SecondaryButton>
          <PrimaryButton
            testID="send-confirm-button"
            onPress={onConfirm}
            disabled={isSending || insufficient || recipientCheckHoldsConfirm}
          >
            {t('actions.confirm')}
          </PrimaryButton>
        </>
      }
    >
      <Card padding="lg" gap={spacing.md} testID="send-review-summary">
        {/* Who asked, and what for — the request's own words, above what it
            fixed. */}
        {requestRows.map((row) => (
          <KeyValueRow
            key={row.key}
            testID={row.testID}
            label={t(row.labelKey)}
            value={row.value}
          />
        ))}
        {/* The one row that carries an action: a wrong token picked on the
            recipient step is fixed here rather than by starting over. The
            action sits beside the label, not the value — a bare, text-sized
            control (not the kit's fixed-height `TextButton`) so the amount
            still right-aligns with every other row's value and this row's
            height still matches its siblings'. A request fixed the token:
            no action. */}
        <KeyValueRow
          testID="send-confirm-amount"
          label={t('token.send.amountLabel')}
          value={amountDisplay}
          labelAction={
            request ? undefined : (
              <button
                type="button"
                data-testid="send-review-change-token"
                onClick={() => setPickerOpen(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: 0,
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  fontFamily: fontFamily.sans,
                  fontSize: fontSize.body,
                  fontWeight: fontWeight.semibold,
                  color: semantic.text.accent,
                }}
              >
                {t('actions.change')}
              </button>
            )
          }
        />
        <KeyValueRow
          testID="send-review-to"
          label={t('transactions.to')}
          value={recipient.name ?? getShortAddress(destinationAddress) ?? destinationAddress}
        />
        {/* The address gets its own row only when "To" shows a contact's name;
            otherwise "To" already is the address. */}
        {!!recipient.name && (
          <KeyValueRow
            testID="send-confirm-address"
            label={t('send.screens.address')}
            value={getShortAddress(destinationAddress) ?? destinationAddress}
          />
        )}
        {resolvedFromDomain !== null && (
          <KeyValueRow
            testID="send-confirm-resolved-from"
            label={t('send.recipient')}
            value={resolvedFromDomain}
            valueTone="secondary"
          />
        )}
        <KeyValueRow
          testID="send-review-fee"
          label={t('token.send.networkFee')}
          value={estimatedFee ? `~${estimatedFee}` : '—'}
          valueTone={estimatedFee ? 'primary' : 'secondary'}
        />
      </Card>

      {/* Estimation failure keeps the row visible as a notice instead of
          hiding it; confirming stays enabled, exactly as before. */}
      {feeEstimateFailed && !estimatedFee && (
        <WarningNotice
          tone="warning"
          title={t('send.fee_estimate_failed')}
          testID="send-fee-estimate-failed"
        />
      )}

      {insufficient && (
        <WarningNotice
          tone="error"
          title={t('transaction.errors.insufficientFunds')}
          testID="send-review-insufficient"
        />
      )}

      {/* Judged by the flow on whatever recipient it holds, so a scanned or
          pasted request warns here like a typed address. A warning, not a
          block. */}
      {recipientWarning && (
        <WarningNotice
          tone="warning"
          title={t(recipientWarning)}
          testID="send-review-recipient-warning"
        />
      )}

      {!nft &&
        (recipientCheck ||
          recipientCheckNote ||
          recipientCheckStatus === 'checking' ||
          recipientCheckStatus === 'unavailable') && (
          <RecipientCheckNotice
            status={
              recipientCheck
                ? 'advice'
                : recipientCheckNote
                  ? 'note'
                  : recipientCheckStatus === 'checking'
                    ? 'checking'
                    : 'unavailable'
            }
            advice={recipientCheck}
            note={recipientCheckNote}
            address={destinationAddress}
            holdsConfirm={recipientCheckHoldsConfirm}
            onSendAnyway={() => onSendAnyway?.()}
          />
        )}

      <TokenPickerSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        tokens={tokens}
        loading={tokensLoading}
        onSelectToken={handleSelectToken}
      />
    </SendScreen>
  );
}
