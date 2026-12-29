import type { CSSProperties } from 'react';
import type { ButtonPropsBase } from '@salmon/shared';

export interface PrimaryButtonProps extends ButtonPropsBase {
  fullWidth?: boolean;
  style?: CSSProperties;
  className?: string;
  /** Id of an element that describes the button, e.g. why it is disabled. */
  ariaDescribedBy?: string;
}
