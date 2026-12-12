/**
 * RecipientCheckNotice – Noventia's recipient check on the send review.
 *
 * Mobile implementation of the cross-platform `RecipientCheckNoticePropsBase`
 * contract (`packages/shared/src/types/ui/recipient-check-notice.ts`); the DOM
 * twin lives in `packages/ui/src/components/RecipientCheckNotice`. Built on
 * the kit's WarningNotice, whose body is one Text: the lines below are nested
 * Text, and the links are pressable Text that open in the browser. While the
 * check runs, one quiet line says so; an `allow` with a note (a new address,
 * a first payment to it) shows the note in the info tone; an unavailable check
 * says the address was not checked.
 */
import React from 'react';
import { Linking, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  fontFamilyNative,
  fontSize,
  chunkAddress,
  getShortAddress,
  noventiaAddressUrl,
  noventiaProofUrl,
  s,
  type NoventiaProof,
  type Semantic,
} from '@salmon/shared';

import { useThemedStyles } from '../../theme/useThemedStyles';
import { TextButton } from '../Button';
import { WarningNotice } from '../WarningNotice';
import type { RecipientCheckNoticeProps } from './types';

const proofId = (proof: NoventiaProof) =>
  proof.kind === 'solana-tx' ? proof.signature : proof.address;

const open = (url: string) => {
  void Linking.openURL(url);
};

export function RecipientCheckNotice({
  status,
  advice,
  note,
  address,
  holdsConfirm,
  onSendAnyway,
  style,
  testID = 'send-review-noventia',
}: RecipientCheckNoticeProps): React.ReactElement {
  const { t } = useTranslation();
  const styles = useThemedStyles(stylesFor);

  // "Checked by Noventia", on its own line: opens Noventia's check of the address on its site.
  const checkedBy = (
    <Text>
      {'\n'}
      <Text
        testID={`${testID}-source`}
        accessibilityRole="link"
        onPress={() => open(noventiaAddressUrl(address))}
        style={styles.link}
      >
        {t('send.noventia.checkedBy')}
      </Text>
    </Text>
  );

  if (status === 'checking') {
    return (
      <Text testID={`${testID}-checking`} accessibilityRole="text" style={[styles.checking, style]}>
        {t('send.noventia.checking')}
      </Text>
    );
  }

  if (status === 'note' && note) {
    return (
      <WarningNotice
        tone="info"
        title={t('send.noventia.noteTitle')}
        testID={`${testID}-note`}
        style={style}
      >
        <Text testID={`${testID}-reason`}>{note.reason.text}</Text>
        {checkedBy}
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
      >
        <Text>{t('send.noventia.unavailableBody')}</Text>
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
      action={
        blocks && holdsConfirm ? (
          <TextButton testID={`${testID}-send-anyway`} onPress={onSendAnyway}>
            {t('send.noventia.sendAnyway')}
          </TextButton>
        ) : undefined
      }
    >
      <Text testID={`${testID}-reason`}>{advice.reason.text}</Text>
      {blocks && (
        <Text testID={`${testID}-address`} style={styles.address}>
          {'\n'}
          {chunkAddress(address)}
        </Text>
      )}
      {advice.reason.proofs.map((proof) => (
        <Text key={proofId(proof)}>
          {'\n'}
          {t('send.noventia.proof')}{' '}
          <Text
            testID={`${testID}-proof`}
            accessibilityRole="link"
            onPress={() => open(noventiaProofUrl(proof))}
            style={styles.link}
          >
            {getShortAddress(proofId(proof))}
          </Text>
          {proof.slot !== undefined && ` · ${t('send.noventia.slot', { slot: proof.slot })}`}
        </Text>
      ))}
      {checkedBy}
    </WarningNotice>
  );
}

const stylesFor = (t: Semantic) =>
  StyleSheet.create({
    address: {
      fontFamily: fontFamilyNative.mono,
      fontSize: s(fontSize.mono),
    },
    link: {
      color: t.text.accent,
      textDecorationLine: 'underline',
    },
    checking: {
      color: t.text.tertiary,
      fontFamily: fontFamilyNative.regular,
      fontSize: s(fontSize.sm),
    },
  });
