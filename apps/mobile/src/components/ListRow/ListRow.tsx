/**
 * ListRow — a `Card` laid out as leading mark / title stack / trailing slot.
 *
 * Recipients, activity, powerups and accounts are the same row with different
 * contents, so the geometry is written once here and the differences arrive as
 * nodes.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import {
  fontFamilyNative,
  fontScaleCap,
  fontSize,
  lineHeight,
  s,
  spacing,
  type Semantic,
} from '@salmon/shared';

import { useThemedStyles } from '../../theme/useThemedStyles';
import { Card } from '../Card';
import type { ListRowProps } from './types';

export function ListRow({
  leading,
  title,
  titleWraps = false,
  titleAccessory,
  subtitle,
  trailing,
  trailingFill = false,
  onPress,
  accessibilityRole,
  tone,
  padding = 'md',
  emphasis = 'default',
  accessibilityLabel,
  style,
  accessibilityExpanded,
  testID,
}: ListRowProps) {
  const styles = useThemedStyles(stylesFor);
  const spokenName =
    accessibilityLabel ?? (typeof subtitle === 'string' ? `${title}, ${subtitle}` : title);

  return (
    <Card
      testID={testID}
      onPress={onPress}
      accessibilityRole={accessibilityRole}
      accessibilityExpanded={accessibilityExpanded}
      tone={tone}
      accessibilityLabel={spokenName}
      padding={padding}
      radius="xl"
      style={StyleSheet.flatten([styles.row, style])}
    >
      {leading}
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text
            style={[styles.title, emphasis === 'strong' && styles.titleStrong]}
            numberOfLines={titleWraps ? undefined : 1}
            ellipsizeMode="tail"
            maxFontSizeMultiplier={fontScaleCap.dense}
          >
            {title}
          </Text>
          {titleAccessory}
        </View>
        {typeof subtitle === 'string' ? (
          <Text
            style={styles.subtitle}
            numberOfLines={1}
            maxFontSizeMultiplier={fontScaleCap.dense}
          >
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {/* The trailing slot: as tall as the row, its content centred on both
          axes, so a native switch whose frame and drawing disagree still
          sits on the row's centre line. No width of its own — a caret and a
          switch both fit. */}
      {trailingFill && trailing != null ? (
        <View style={styles.trailing}>{trailing}</View>
      ) : (
        trailing
      )}
    </Card>
  );
}

const stylesFor = (t: Semantic) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: s(spacing.md),
    },
    text: {
      flex: 1,
      minWidth: 0,
    },
    trailing: {
      alignSelf: 'stretch',
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minWidth: 0,
      // The accessory sits beside the title while it fits, and drops to its own
      // line when it does not. Without the wrap the two competed for one line
      // and the token rows shipped "SOL · $101.39 · -1.1…" with the badges
      // squeezing the name (owner, first device run).
      flexWrap: 'wrap',
      columnGap: s(spacing.sm),
      rowGap: s(spacing.xxs),
    },
    title: {
      fontFamily: fontFamilyNative.bold,
      fontSize: s(fontSize.bodyLg),
      lineHeight: s(fontSize.bodyLg) * lineHeight.snug,
      color: t.text.primary,
      flexShrink: 1,
      minWidth: 0,
    },
    titleStrong: {
      fontSize: s(fontSize.heading),
      lineHeight: s(fontSize.heading) * lineHeight.snug,
    },
    subtitle: {
      fontFamily: fontFamilyNative.medium,
      fontSize: s(fontSize.body),
      lineHeight: s(fontSize.body) * lineHeight.snug,
      color: t.text.secondary,
    },
  });
