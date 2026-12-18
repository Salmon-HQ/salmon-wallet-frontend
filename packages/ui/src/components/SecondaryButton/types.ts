import type { CSSProperties } from 'react';
import type { SecondaryButtonPropsBase } from '@salmon/shared';

export interface SecondaryButtonProps extends SecondaryButtonPropsBase {
  fullWidth?: boolean;
  style?: CSSProperties;
  className?: string;
}
