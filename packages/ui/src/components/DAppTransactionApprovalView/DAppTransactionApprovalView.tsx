import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  batchItemReadingText,
  dappTransactionGate,
  formatOrigin,
  getNetworkName,
  spacing,
} from '@salmon/shared';

import { GlobeIcon, ReceiptIcon } from '../../icons';
import { useSemantic } from '../../theme/ThemeProvider';
import { PrimaryButton } from '../PrimaryButton';
import { SecondaryButton } from '../SecondaryButton';
import { Card } from '../Card';
import { KeyValueRow } from '../KeyValueRow';
import { OnboardingDescription, OnboardingLayout, OnboardingTitle } from '../OnboardingLayout';
import { AppIdentity } from '../AppIdentity';
import { ApproveArea, CardHead, SigningAccountCard, bodyText, cardColumn } from '../CardHead';
import { HoldToApproveButton } from '../HoldToApproveButton';
import { TransactionEffectsCard } from '../TransactionEffectsCard';
import type { DAppBatchItem } from '@salmon/shared';
import type { DAppTransactionApprovalViewProps } from './types';
import { useApprovalArming } from '../../hooks/useApprovalArming';

export function DAppTransactionApprovalView({
  origin,
  appName,
  appIcon,
  signingAccount,
  requestSummary,
  effects,
  effectsLoading,
  feeSol,
  priorityFeeSol = null,
  instructionCount,
  feePayer,
  recentBlockhash,
  transactionCount = 1,
  batch = null,
  parsingError,
  networkMismatch = null,
  disabled = false,
  loading = false,
  onApprove,
  onReject,
}: DAppTransactionApprovalViewProps): React.ReactElement {
  const { t } = useTranslation();
  const arming = useApprovalArming();
  const { armed } = arming;
  const tokens = useSemantic();
  const displayOrigin = formatOrigin(origin);

  // What one transaction of a batch does or is able to move, over its shape:
  // "3 instructions · 0.000005 SOL".
  const batchItemText = (item: DAppBatchItem): string => {
    const instructions = t('dapp.batch_item_instructions', '{{count}} instructions', {
      count: item.instructionCount,
    });
    const shape = item.feeSol ? `${instructions} · ${item.feeSol} SOL` : instructions;
    const reading = batchItemReadingText(item.reading, t);
    return reading ? `${reading}\n${shape}` : shape;
  };

  // A delegation, a failing transaction, an unreadable one and a preview that
  // settled with no answer are what a reflex tap should not be able to sign.
  // A plain send that the preview understood keeps the ordinary button —
  // friction everywhere is friction nowhere. Mobile applies the same gate.
  const { requiresHold } = dappTransactionGate({ effects, effectsLoading, parsingError });

  // A preview that has not answered yet is not an absence of warnings. Until it
  // does, `requiresHold` is false whatever the transaction turns out to do, so
  // a delegation could be signed on a single reflex tap — and the requesting
  // site controls how long the wait lasts, by padding the account set the
  // preview has to resolve.
  const cannotApprove =
    disabled || loading || !armed || effectsLoading || !!parsingError || !!networkMismatch;

  return (
    <OnboardingLayout
      testID="dapp-transaction-approval"
      variant="content"
      backgroundColor={tokens.surface.bedrock}
      markColor={tokens.accent.fill}
      scrollBody
      title={
        <OnboardingTitle testID="approval-title">
          {t('dapp.transaction_title', 'Approve Transaction')}
        </OnboardingTitle>
      }
      description={
        <OnboardingDescription>
          {t(
            'dapp.transaction_subtitle',
            'Review the transaction details before approving this request.'
          )}
        </OnboardingDescription>
      }
      body={
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xl }}>
          <Card padding="lg" gap={spacing.md} style={cardColumn}>
            <CardHead icon={GlobeIcon} label={t('dapp.requesting_site', 'Requesting site')} />
            <AppIdentity appName={appName} appIcon={appIcon} displayOrigin={displayOrigin} />
            <p style={bodyText(tokens)}>
              {t(
                'dapp.transaction_risk_hint',
                'Only approve if you trust the app and recognize the action being requested.'
              )}
            </p>
          </Card>

          {signingAccount && <SigningAccountCard account={signingAccount} />}

          <TransactionEffectsCard effects={effects} loading={effectsLoading} />

          <Card padding="lg" gap={spacing.md} style={cardColumn}>
            <CardHead
              icon={ReceiptIcon}
              label={t('dapp.transaction_overview', 'Transaction overview')}
            />
            <KeyValueRow label={t('dapp.method', 'Method')} value={requestSummary} />
            {transactionCount > 1 && (
              <KeyValueRow
                label={t('dapp.batch_size', 'Transactions in this request')}
                value={String(transactionCount)}
                testID="batch-size"
              />
            )}
            <KeyValueRow
              label={
                batch
                  ? t('dapp.batch_total_fee', 'Estimated fee, all transactions')
                  : t('dapp.transaction_fee', 'Estimated fee')
              }
              value={feeSol ? `${feeSol} SOL` : '-'}
            />
            {batch?.map((item, index) => (
              <KeyValueRow
                key={index}
                layout="stacked"
                label={t('dapp.batch_item', 'Transaction {{number}}', { number: index + 1 })}
                value={batchItemText(item)}
                testID={`batch-item-${index}`}
              />
            ))}
            {!batch && priorityFeeSol && (
              <KeyValueRow
                label={t('dapp.priority_fee', 'Priority fee')}
                value={`${priorityFeeSol} SOL`}
              />
            )}
            {!batch && (
              <KeyValueRow
                label={t('dapp.instructions', 'Instructions')}
                value={instructionCount != null ? String(instructionCount) : '-'}
              />
            )}
            <KeyValueRow
              label={t('dapp.transaction_status', 'Approval')}
              value={
                parsingError
                  ? t('dapp.transaction_unavailable', 'Review unavailable')
                  : t('dapp.transaction_ready', 'Ready to sign')
              }
            />
            <KeyValueRow
              layout="stacked"
              label={t('dapp.fee_payer', 'Fee payer')}
              value={
                feePayer ||
                (batch ? t('dapp.batch_fee_payer_varies', 'Different in each transaction') : '-')
              }
              valueFont={feePayer ? 'mono' : undefined}
            />
            {!batch && (
              <KeyValueRow
                layout="stacked"
                label={t('dapp.blockhash', 'Recent blockhash')}
                value={recentBlockhash || '-'}
                valueFont="mono"
              />
            )}
            {networkMismatch && (
              <KeyValueRow
                layout="stacked"
                label={t('dapp.network', 'Network')}
                value={t(
                  'dapp.network_mismatch',
                  'This site built the transaction for {{requested}}, but your wallet is on {{active}}. Switch networks and try again.',
                  {
                    requested: getNetworkName(networkMismatch.requested),
                    active: getNetworkName(networkMismatch.active),
                  }
                )}
                valueTone="danger"
                testID="network-mismatch"
              />
            )}
            {parsingError && (
              <KeyValueRow
                layout="stacked"
                label={t('dapp.error', 'Error')}
                value={t(
                  'dapp.decode_error',
                  'This transaction could not be decoded. Do not approve unless you trust this site.'
                )}
                valueTone="danger"
                testID="decode-error"
              />
            )}
          </Card>
        </div>
      }
      assist={
        requiresHold ? (
          <p style={{ ...bodyText(tokens), textAlign: 'center' }}>
            {t('dapp.hold_to_approve_hint', 'Hold the button to approve this request.')}
          </p>
        ) : undefined
      }
      secondary={
        <SecondaryButton
          testID="dapp-reject-button"
          onPress={onReject}
          disabled={loading}
          fullWidth
        >
          {t('dapp.reject', 'Reject').toUpperCase()}
        </SecondaryButton>
      }
      action={
        <ApproveArea arming={arming}>
          {requiresHold ? (
            <HoldToApproveButton
              testID="dapp-approve-button"
              ariaDescribedBy={armed ? undefined : arming.hintId}
              onApprove={onApprove}
              loading={loading}
              disabled={cannotApprove}
            >
              {t('dapp.hold_to_approve', 'Hold to Approve').toUpperCase()}
            </HoldToApproveButton>
          ) : (
            <PrimaryButton
              testID="dapp-approve-button"
              ariaDescribedBy={armed ? undefined : arming.hintId}
              onPress={onApprove}
              loading={loading}
              disabled={cannotApprove}
              fullWidth
            >
              {t('dapp.approve_and_sign', 'Approve & Sign').toUpperCase()}
            </PrimaryButton>
          )}
        </ApproveArea>
      }
    />
  );
}
