/**
 * Who asks (spec 043), made once from a platform's `ListRow`, `IconBubble`,
 * globe and image, so the row cannot drift between mobile and the DOM.
 *
 * The domain is what the wallet knows, so it is the title and never loses its
 * tail; the name is what the requester says, so it goes under it worded as a
 * claim. The icon is the requester's too: drawn only when it may be
 * (`requesterIconSource`), and the globe takes its place the moment it fails.
 */
import React, { useEffect, useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';

import type { IconBubblePropsBase } from '../types/ui/icon-bubble';
import type { ListRowPropsBase } from '../types/ui/list-row';
import {
  requesterIconSource,
  type RequesterRowPropsBase,
} from '../types/ui/transaction-confirmation';

export interface RequesterRowKit {
  ListRow: ComponentType<ListRowPropsBase>;
  IconBubble: ComponentType<IconBubblePropsBase>;
  Globe: NonNullable<IconBubblePropsBase['icon']>;
  /** The requester's icon, as this platform draws an image that fills its bubble. */
  Image: ComponentType<{ source: string; onError: () => void }>;
}

export function createRequesterRow(kit: RequesterRowKit): ComponentType<RequesterRowPropsBase> {
  return function RequesterRow({ name, icon, domain, testID }: RequesterRowPropsBase) {
    const { t } = useTranslation();
    const [failed, setFailed] = useState(false);
    useEffect(() => setFailed(false), [icon]);
    const source = failed ? null : requesterIconSource(icon);
    const claimed = name && name !== domain;

    return (
      <kit.ListRow
        testID={testID}
        tone="shelf"
        padding="md"
        title={domain}
        titleWraps
        subtitle={claimed ? t('solanaPay.claimsName', { name }) : undefined}
        accessibilityLabel={claimed ? `${domain}, ${name}` : domain}
        leading={
          source ? (
            <kit.IconBubble size={40} tone="surface">
              <kit.Image source={source} onError={() => setFailed(true)} />
            </kit.IconBubble>
          ) : (
            <kit.IconBubble size={40} tone="surface" icon={kit.Globe} />
          )
        }
      />
    );
  };
}
