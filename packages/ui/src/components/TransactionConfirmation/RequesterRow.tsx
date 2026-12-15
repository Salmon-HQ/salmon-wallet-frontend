/**
 * RequesterRow — who asks, on the DOM (spec 043). The row is shared
 * (`createRequesterRow`); this twin supplies its `ListRow`, bubble, globe and
 * image. The mobile twin is
 * `apps/mobile/src/components/TransactionConfirmation/RequesterRow.tsx`.
 *
 * The icon is the merchant's, so it is drawn only as an image (an SVG loaded
 * this way runs nothing) and with no referrer.
 */
import React from 'react';
import { borderRadius, createRequesterRow } from '@salmon/shared';

import { GlobeIcon } from '../../icons';
import { IconBubble } from '../IconBubble';
import { ListRow } from '../ListRow';
import type { RequesterRowProps } from './types';

export const RequesterRow: React.ComponentType<RequesterRowProps> = createRequesterRow({
  ListRow,
  IconBubble,
  Globe: GlobeIcon,
  Image: ({ source, onError }) => (
    <img
      src={source}
      alt=""
      referrerPolicy="no-referrer"
      onError={onError}
      style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: borderRadius.full }}
    />
  ),
});
