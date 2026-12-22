/**
 * PowerupsPage — the catalogue, as a page of Home's stack, on the DOM.
 *
 * The mobile twin is `apps/mobile/src/components/PowerupsCatalog`, a sheet;
 * here it is a screen (owner, 2026-09-11: a side panel's sheet neither
 * animates well nor fits the detail). Two sections and nothing else: Core is
 * what Salmon ships, Community is what people may add later. An entry opens
 * its detail as the next screen of the same stack — the kit's `SlideStack`
 * push — where one control adds it to Home or takes it away again, over the
 * facts (owner, 2026-09-11): what it does, what you can do, who made it,
 * where it acts, what leaves the device.
 */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  borderRadius,
  fontFamily,
  fontSize,
  fontWeight,
  powerupFactRows,
  lineHeight,
  spacing,
  type PowerupsCatalogEntry,
} from '@salmon/shared';

import { useSemantic } from '../../theme/ThemeProvider';
import { powerupIcons } from '../../icons';
import { SlideStack } from '../../motion';
import { Card } from '../Card';
import { FactsCard } from '../FactsCard';
import { IconBubble } from '../IconBubble';
import { ListRow } from '../ListRow';
import { Toggle } from '../Toggle';
import { WarningNotice } from '../WarningNotice';
import { PowerupBadge } from '../PowerupBadge';
import { SectionLabel } from '../SectionLabel';
import { SettingsPanelContent } from '../SettingsPanelContent';
import { StateBlock } from '../StateBlock';
import type { PowerupsPageProps } from './types';

/** The catalogue row's mark. */
const ROW_BUBBLE_SIZE = 44;

const TIERS = ['core', 'community'] as const;

export function PowerupsPage({
  entries,
  onInstall,
  onUninstall,
  saveFailed,
  onBack,
  focusId,
  style,
  className,
  testID = 'powerups-page',
}: PowerupsPageProps) {
  const { t } = useTranslation();
  const semantic = useSemantic();
  // Opened on one Powerup (Assets' Staked SKR): its detail first.
  const [detailId, setDetailId] = useState<string | null>(focusId ?? null);
  const detail = entries.find((entry) => entry.id === detailId) ?? null;

  const handleToggle = (entry: PowerupsCatalogEntry) => {
    if (entry.installed) onUninstall(entry.id);
    else onInstall(entry.id);
  };

  // Body copy at the token detail's weight: regular under the card title, so
  // title, paragraph and list read as three levels, not one grey block.
  const bodyStyle: React.CSSProperties = {
    fontFamily: fontFamily.sans,
    fontWeight: fontWeight.regular,
    fontSize: fontSize.body,
    lineHeight: `${fontSize.body * lineHeight.relaxed}px`,
    color: semantic.text.secondary,
  };
  const listTextStyle: React.CSSProperties = {
    ...bodyStyle,
    lineHeight: `${fontSize.body * lineHeight.snug}px`,
    flex: 1,
  };
  const cardTitleStyle: React.CSSProperties = {
    fontFamily: fontFamily.sans,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.bodyLg,
    lineHeight: `${fontSize.bodyLg * lineHeight.snug}px`,
    color: semantic.text.primary,
  };
  // A hanging list: the marker keeps its own column, so a wrapped line
  // starts under the first word, never under the dot.
  const listItemStyle: React.CSSProperties = { display: 'flex', alignItems: 'flex-start' };
  const markerStyle: React.CSSProperties = {
    width: spacing.md,
    flexShrink: 0,
    paddingTop: spacing.sm,
  };
  const dotStyle: React.CSSProperties = {
    display: 'block',
    width: spacing.xs,
    height: spacing.xs,
    borderRadius: borderRadius.full,
    backgroundColor: semantic.accent.ink,
  };

  // The kit's toggle, the same in the detail and in the row (owner,
  // 2026-09-16): a row toggles without opening the detail; the detail is
  // still where the disclosure is read. The row is a button, so the control's
  // click stops there instead of opening the detail as well.
  const renderToggle = (entry: PowerupsCatalogEntry, name: string, where: 'row' | 'detail') => (
    <span onClick={(event) => event.stopPropagation()} style={{ display: 'inline-flex' }}>
      <Toggle
        testID={`powerups-${where}-toggle-${entry.id}`}
        value={entry.installed}
        onValueChange={() => handleToggle(entry)}
        accessibilityLabel={t(
          entry.installed ? 'accessibility.uninstall_powerup' : 'accessibility.install_powerup',
          { name }
        )}
      />
    </span>
  );

  // The list stays mounted under an open detail, so each place has its own id.
  const saveNotice = (where: 'list' | 'detail') =>
    saveFailed ? (
      <WarningNotice
        tone="warning"
        testID={`powerups-save-failed-${where}`}
        title={t('powerups.save_failed')}
      />
    ) : null;

  const renderDetail = (entry: PowerupsCatalogEntry) => {
    const name = t(entry.nameKey);
    const { details } = entry;
    return (
      <SettingsPanelContent
        testID={`powerups-detail-${entry.id}`}
        title={name}
        onBack={() => setDetailId(null)}
        style={style}
        className={className}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xl }}>
          <ListRow
            leading={
              <IconBubble
                size={ROW_BUBBLE_SIZE}
                shape="rounded"
                tone="accent-tint"
                icon={powerupIcons[entry.iconName]}
              />
            }
            title={name}
            titleAccessory={<PowerupBadge tier={entry.tier} />}
            subtitle={t(entry.descriptionKey)}
            trailingFill
            trailing={renderToggle(entry, name, 'detail')}
          />

          {saveNotice('detail')}

          {/* Switched off by the backend: one state per reason, before anything
              else, so the user reads why the surface is gone (spec 029 §5.2). */}
          {entry.disabledReason ? (
            <WarningNotice
              tone="warning"
              testID={`powerups-disabled-${entry.disabledReason}`}
              title={t(`powerups.disabled.${entry.disabledReason}`, { name: t(entry.nameKey) })}
            />
          ) : null}

          {/* About, what you can do and uses sit in the token detail's titled
              card, the one Market data and About use, so a Power-up reads
              like any other thing the wallet describes. */}
          <Card padding="lg" gap={spacing.md}>
            <span style={cardTitleStyle}>{t('powerups.detail.about')}</span>
            <span style={bodyStyle}>{t(details.aboutKey)}</span>
          </Card>

          {details.actionKeys.length > 0 ? (
            <Card padding="lg" gap={spacing.md}>
              <span style={cardTitleStyle}>{t('powerups.detail.what_you_can_do')}</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
                {details.actionKeys.map((key) => (
                  <div key={key} style={listItemStyle}>
                    <span style={markerStyle}>
                      <span style={dotStyle} />
                    </span>
                    <span style={listTextStyle}>{t(key)}</span>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {/* A sentence, not a fact: it reads like About, not like a value in
              the facts card, whose values are bold by construction. */}
          <Card padding="lg" gap={spacing.md}>
            <span style={cardTitleStyle}>{t('powerups.detail.uses')}</span>
            <span style={bodyStyle} data-testid="powerups-detail-uses">
              {details.disclosure.map((line) => t(line.key, line.params)).join(' ')}
            </span>
          </Card>

          <FactsCard testID={`powerups-facts-${entry.id}`} rows={powerupFactRows(details, t)} />
        </div>
      </SettingsPanelContent>
    );
  };

  const renderList = () => (
    <SettingsPanelContent
      testID={testID}
      title={t('powerups.browse_title')}
      subtitle={t('powerups.browse_subtitle')}
      onBack={onBack}
      style={style}
      className={className}
    >
      <div
        data-testid="powerups-catalog-scroll"
        style={{ display: 'flex', flexDirection: 'column', gap: spacing.xl }}
      >
        {saveNotice('list')}
        {TIERS.map((tier) => {
          const rows = entries.filter((entry) => entry.tier === tier);
          return (
            <div key={tier} style={{ display: 'flex', flexDirection: 'column', gap: spacing.xl }}>
              <SectionLabel variant="caps">{t(`powerups.sections.${tier}`)}</SectionLabel>
              {rows.length > 0 ? (
                rows.map((entry) => (
                  <ListRow
                    key={entry.id}
                    testID={`powerups-row-${entry.id}`}
                    leading={
                      <IconBubble
                        size={ROW_BUBBLE_SIZE}
                        shape="rounded"
                        tone="accent-tint"
                        icon={powerupIcons[entry.iconName]}
                      />
                    }
                    title={t(entry.nameKey)}
                    subtitle={t(entry.descriptionKey)}
                    trailingFill
                    trailing={renderToggle(entry, t(entry.nameKey), 'row')}
                    onPress={() => setDetailId(entry.id)}
                  />
                ))
              ) : (
                <StateBlock
                  testID={`powerups-empty-${tier}`}
                  tone="empty"
                  title={t('powerups.empty_section')}
                />
              )}
            </div>
          );
        })}
      </div>
    </SettingsPanelContent>
  );

  // The detail is the next screen of the stack: a push in, a pop back out.
  return (
    <SlideStack
      screenKey={detail ? `detail-${detail.id}` : 'list'}
      depth={detail ? 1 : 0}
      style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
    >
      {detail ? renderDetail(detail) : renderList()}
    </SlideStack>
  );
}
