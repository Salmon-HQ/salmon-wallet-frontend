import type { AccessibilityActionEvent, AccessibilityActionInfo, ViewStyle } from 'react-native';
import type { ButtonPropsBase } from '@salmon/shared';

/**
 * Actions an assistive technology can perform on the control (React Native's
 * accessibility actions). Mobile only: the hold-to-approve controls give
 * Switch Access, Voice Access, Switch Control and Voice Control a way to
 * commit without holding a finger down.
 */
export interface AssistiveActions {
  accessibilityActions?: AccessibilityActionInfo[];
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
}

export interface PrimaryButtonProps extends ButtonPropsBase, AssistiveActions {
  style?: ViewStyle;
}
