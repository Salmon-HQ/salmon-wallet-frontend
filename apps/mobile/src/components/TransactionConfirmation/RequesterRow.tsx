/**
 * RequesterRow — who asks (spec 043). The row is shared (`createRequesterRow`);
 * this twin supplies its `ListRow`, bubble, globe and image. The DOM twin is
 * `packages/ui/src/components/TransactionConfirmation/RequesterRow.tsx`.
 *
 * The icon is the merchant's, so it is drawn only as an image (`expo-image`,
 * never parsed as a document).
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { createRequesterRow } from '@salmon/shared';

import { GlobeIcon } from '../../icons';
import { IconBubble } from '../IconBubble';
import { ListRow } from '../ListRow';
import type { RequesterRowProps } from './types';

export const RequesterRow: React.ComponentType<RequesterRowProps> = createRequesterRow({
  ListRow,
  IconBubble,
  Globe: GlobeIcon,
  Image: ({ source, onError }) => (
    <Image
      source={{ uri: source }}
      style={styles.icon}
      contentFit="cover"
      onError={onError}
      testID="requester-icon"
    />
  ),
});

const styles = StyleSheet.create({ icon: { width: '100%', height: '100%' } });
