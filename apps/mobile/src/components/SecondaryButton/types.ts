import type { ViewStyle } from 'react-native';
import type { SecondaryButtonPropsBase } from '@salmon/shared';
import type { AssistiveActions } from '../PrimaryButton/types';

export interface SecondaryButtonProps extends SecondaryButtonPropsBase, AssistiveActions {
  style?: ViewStyle;
}
