/**
 * PaymentsAskSheet — the form that asks for USDC, on the DOM: the amount
 * card with its fiat line, the note, the expiry chips, and the one terminal
 * action at the bottom. Every label and handler arrives composed from the
 * shared hook. Mobile twin: `apps/mobile/src/components/PaymentsScreen/PaymentsAskSheet`.
 */
import React from 'react';
import { spacing, useFieldFocus } from '@salmon/shared';

import { AmountEntryCard } from '../AmountEntryCard';
import { BottomSheetContainer, SheetTitle } from '../BottomSheetContainer';
import { PrimaryButton } from '../PrimaryButton';
import { ChipGroup } from '../Chip';
import { KeyValueRow } from '../KeyValueRow';
import { SectionLabel } from '../SectionLabel';
import { TextInput } from '../TextInput';
import type { PaymentsAskSheetProps } from './types';

const field: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: spacing.md };

export function PaymentsAskSheet({
  visible,
  onClose,
  children,
  title,
  form,
  className,
  style,
  testID = 'payments-ask',
}: PaymentsAskSheetProps) {
  const focus = useFieldFocus();
  const { label, ...createButton } = form.createButton;

  return (
    <BottomSheetContainer
      visible={visible}
      onClose={onClose}
      title={<SheetTitle>{title}</SheetTitle>}
      testID={testID}
      className={className}
      style={style}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          // 12 under the sheet's title, 20 between fields (the component gap,
          // DESIGN.md §Layout), 12 between a field and its label.
          paddingTop: spacing.md,
          paddingBottom: spacing['2xl'],
          gap: spacing.xl,
        }}
      >
        <div style={field}>
          <SectionLabel variant="caps">{form.amountLabel}</SectionLabel>
          <AmountEntryCard testID="payments-amount" {...form.amountCard} {...focus} />
        </div>
        <div style={field}>
          <SectionLabel variant="caps">{form.noteLabel}</SectionLabel>
          <TextInput testID="payments-note" {...form.noteField} />
        </div>
        <div style={field}>
          <SectionLabel variant="caps">{form.expiryLabel}</SectionLabel>
          <ChipGroup testID="payments-expiry" {...form.expiryChips} />
        </div>
        {form.errorRow && <KeyValueRow testID="payments-error" {...form.errorRow} />}
        <PrimaryButton testID="payments-create" {...createButton} style={{ marginTop: spacing.sm }}>
          {label}
        </PrimaryButton>
      </div>
      {children}
    </BottomSheetContainer>
  );
}
