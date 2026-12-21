import type { CSSProperties, ReactNode } from 'react';
import type { TextButtonPropsBase } from '@salmon/shared';

export interface TextButtonProps extends TextButtonPropsBase {
  fullWidth?: boolean;
  style?: CSSProperties;
  className?: string;
  /** @deprecated read from the contract; kept so the type keeps its shape */
  icon?: ReactNode;
}
