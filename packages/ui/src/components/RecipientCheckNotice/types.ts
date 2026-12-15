import type { CSSProperties } from 'react';
import type { RecipientCheckNoticePropsBase, Testable } from '@salmon/shared';

/**
 * Props for the RecipientCheckNotice component (DOM/Extension).
 */
export interface RecipientCheckNoticeProps extends RecipientCheckNoticePropsBase, Testable {
  /** Optional container style override (e.g. margins from the parent). */
  style?: CSSProperties;
  className?: string;
}
