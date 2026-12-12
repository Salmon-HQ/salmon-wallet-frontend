/**
 * RecipientCheckNotice – Noventia's recipient check on the send review, on
 * the DOM.
 *
 * The mobile twin is
 * `apps/mobile/src/components/RecipientCheckNotice/RecipientCheckNotice.tsx`;
 * both read the `RecipientCheckNoticePropsBase` contract
 * (`packages/shared/src/types/ui/recipient-check-notice.ts`) and are built on
 * the kit's WarningNotice. While the check runs, one quiet line says so; an
 * `allow` with a note (a new address, a first payment to it) shows the note
 * in the info tone; a `review` shows the reason and its proof; a `block` adds
 * the full address and offers "Send anyway" while it holds Confirm; an
 * unavailable check says the address was not checked. "Checked by Noventia"
 * opens Noventia's check of the address on its site.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  fontFamily,
  fontSize,
  chunkAddress,
  getShortAddress,
  noventiaAddressUrl,
  noventiaProofUrl,
  spacing,
  type NoventiaProof,
} from '@salmon/shared';

import { useSemantic } from '../../theme/ThemeProvider';
import { TextButton } from '../Button';
import { WarningNotice } from '../WarningNotice';
import type { RecipientCheckNoticeProps } from './types';

const proofId = (proof: NoventiaProof) =>
  proof.kind === 'solana-tx' ? proof.signature : proof.address;

/** "Checked by Noventia": opens Noventia's check of the address on its site. */
function CheckedBy({
  address,
  testID,
  style,
}: {
  address: string;
  testID: string;
  style: React.CSSProperties;
}): React.ReactElement {
  const { t } = useTranslation();
  return (
    <div style={{ marginTop: spacing.xxs }}>
      <a
        href={noventiaAddressUrl(address)}
        target="_blank"
        rel="noopener noreferrer"
        data-testid={`${testID}-source`}
        style={style}
      >
        {t('send.noventia.checkedBy')}
      </a>
    </div>
  );
}

export function RecipientCheckNotice({
  status,
  advice,
  note,
  address,
  holdsConfirm,
  onSendAnyway,
  style,
  className,
  testID = 'send-review-noventia',
}: RecipientCheckNoticeProps): React.ReactElement {
  const { t } = useTranslation();
  const { text } = useSemantic();
  const link: React.CSSProperties = { color: text.accent, textDecoration: 'underline' };

  if (status === 'checking') {
    return (
      <div
        data-testid={`${testID}-checking`}
        role="status"
        className={className}
        style={{
          color: text.tertiary,
          fontFamily: fontFamily.sans,
          fontSize: fontSize.sm,
          ...style,
        }}
      >
        {t('send.noventia.checking')}
      </div>
    );
  }

  if (status === 'note' && note) {
    return (
      <WarningNotice
        tone="info"
        title={t('send.noventia.noteTitle')}
        testID={`${testID}-note`}
        style={style}
        className={className}
      >
        <div data-testid={`${testID}-reason`}>{note.reason.text}</div>
        <CheckedBy address={address} testID={testID} style={link} />
      </WarningNotice>
    );
  }

  if (status === 'unavailable' || !advice) {
    return (
      <WarningNotice
        tone="warning"
        title={t('send.noventia.unavailableTitle')}
        testID={`${testID}-unavailable`}
        style={style}
        className={className}
      >
        {t('send.noventia.unavailableBody')}
      </WarningNotice>
    );
  }

  const blocks = advice.decision === 'block';
  return (
    <WarningNotice
      tone={blocks ? 'error' : 'warning'}
      title={t(blocks ? 'send.noventia.blockTitle' : 'send.noventia.reviewTitle')}
      testID={testID}
      style={style}
      className={className}
      action={
        blocks && holdsConfirm ? (
          <TextButton testID={`${testID}-send-anyway`} onPress={onSendAnyway}>
            {t('send.noventia.sendAnyway')}
          </TextButton>
        ) : undefined
      }
    >
      <div data-testid={`${testID}-reason`}>{advice.reason.text}</div>
      {blocks && (
        <div
          data-testid={`${testID}-address`}
          style={{ fontFamily: fontFamily.mono, fontSize: fontSize.mono, marginTop: spacing.xxs }}
        >
          {chunkAddress(address)}
        </div>
      )}
      {advice.reason.proofs.map((proof) => (
        <div key={proofId(proof)} style={{ marginTop: spacing.xxs }}>
          {t('send.noventia.proof')}{' '}
          <a
            href={noventiaProofUrl(proof)}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`${testID}-proof`}
            style={link}
          >
            {getShortAddress(proofId(proof))}
          </a>
          {proof.slot !== undefined && ` · ${t('send.noventia.slot', { slot: proof.slot })}`}
        </div>
      ))}
      <CheckedBy address={address} testID={testID} style={link} />
    </WarningNotice>
  );
}
