import type { StyleProp, ViewStyle } from 'react-native';
import type { RecipientCheckNoticePropsBase, Testable } from '@salmon/shared';

/**
 * Props for the RecipientCheckNotice component (React Native).
 */
export interface RecipientCheckNoticeProps extends RecipientCheckNoticePropsBase, Testable {
  /** Optional container style override (e.g. margins from the parent). */
  style?: StyleProp<ViewStyle>;
}
