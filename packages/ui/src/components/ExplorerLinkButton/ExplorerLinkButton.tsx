/**
 * ExplorerLinkButton — the outlined control that opens a block explorer, or a
 * picker of them, on the DOM.
 *
 * The mobile twin is `apps/mobile/src/components/ExplorerLinkButton/ExplorerLinkButton.tsx`:
 * the kit's `SecondaryButton` with the "off to the web" mark and, when there
 * is a choice, a caret; the picker is a sheet of `ListRow`s (spec 028's DOM
 * alternative to mobile's modal — Escape and the backdrop dismiss it). The
 * whole of the behavior — the explorer lookup, the picker's own state, the
 * press routing, the row data — is the shared `useExplorerLink` hook; only
 * opening the resolved URL (and the icon slots on each row) is platform
 * territory.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { spacing, useExplorerLink, useParentSheetHeight } from '@salmon/shared';

import { useSemantic } from '../../theme/ThemeProvider';
import { ArrowSquareOutIcon, CaretDownIcon, GlobeIcon, iconSize } from '../../icons';
import { BottomSheetContainer, SheetTitle } from '../BottomSheetContainer';
import { SecondaryButton } from '../SecondaryButton';
import { IconBubble } from '../IconBubble';
import { ListRow } from '../ListRow';
import { WarningNotice } from '../WarningNotice';
import type { ExplorerLinkButtonProps } from './types';

/** The explorer row's leading well. */
const EXPLORER_BUBBLE_SIZE = 36;

const openUrl = (url: string) => {
  window.open(url, '_blank', 'noopener,noreferrer');
};

export function ExplorerLinkButton({
  txHash,
  blockchain = 'SOLANA',
  environment = 'solana-mainnet',
  explorerKey,
  showMenu = false,
  onPress,
  className,
  style,
}: ExplorerLinkButtonProps) {
  const { t } = useTranslation();
  const { text } = useSemantic();
  // The picker is the detail's own drawer one level deeper: as tall as it.
  const parentSheetHeight = useParentSheetHeight();
  const {
    buttonText,
    errorText,
    hasMenu,
    onPress: handlePress,
    menuVisible,
    closeMenu,
    rows,
  } = useExplorerLink({
    txHash,
    blockchain,
    environment,
    explorerKey,
    showMenu,
    t,
    openUrl,
    onPress,
  });

  if (!buttonText) {
    return null;
  }

  return (
    <>
      <SecondaryButton
        testID="tx-detail-explorer-link"
        onPress={handlePress}
        className={className}
        style={style}
        icon={<ArrowSquareOutIcon size={iconSize.sm} color={text.primary} />}
        trailingIcon={hasMenu && <CaretDownIcon size={iconSize.sm} color={text.primary} />}
      >
        {buttonText}
      </SecondaryButton>
      <BottomSheetContainer
        visible={menuVisible}
        onClose={closeMenu}
        height={parentSheetHeight ?? undefined}
        title={<SheetTitle>{t('transactions.detail.chooseExplorer')}</SheetTitle>}
        testID="tx-detail-explorer-menu"
      >
        <div
          style={{
            paddingTop: spacing.md,
            paddingBottom: spacing['2xl'],
            display: 'flex',
            flexDirection: 'column',
            // The component gap (DESIGN.md §Layout): 20 between sibling rows.
            gap: spacing.xl,
          }}
        >
          {rows.map(({ key, ...row }) => (
            <ListRow
              key={key}
              {...row}
              leading={<IconBubble size={EXPLORER_BUBBLE_SIZE} tone="surface" icon={GlobeIcon} />}
              trailing={<ArrowSquareOutIcon size={iconSize.sm} color={text.tertiary} />}
            />
          ))}
        </div>
      </BottomSheetContainer>
      {/* A press that never reached a browser says so. Last in the tree, yet
          under the button on screen: the sheet above draws out of the flow
          (a modal on native, a fixed dialog on the DOM) or not at all. */}
      {errorText ? (
        <WarningNotice tone="error" testID="tx-detail-explorer-error" title={errorText} />
      ) : null}
    </>
  );
}
