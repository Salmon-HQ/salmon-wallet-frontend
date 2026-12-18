/**
 * The primary action draws its label, carries its testID and calls back on press.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@salmon/shared', () =>
  require('../../../test-utils/sharedWith').sharedWith({
    ...jest.requireActual('../../../test-utils/themeTokens'),
  })
);

jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (c: unknown) => c },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => false,
    withTiming: (value: unknown) => value,
    withDelay: (_delay: number, value: unknown) => value,
    withSpring: (value: unknown) => value,
    withRepeat: (value: unknown) => value,
    withSequence: (value: unknown) => value,
    runOnJS: (fn: unknown) => fn,
    interpolate: () => 0,
    Easing: {
      in: (fn: unknown) => fn,
      out: (fn: unknown) => fn,
      inOut: (fn: unknown) => fn,
      linear: (t: number) => t,
      ease: (t: number) => t,
      cubic: (t: number) => t,
      bezier: (...args: number[]) => args,
    },
  };
});

import { PrimaryButton } from './PrimaryButton';

describe('PrimaryButton', () => {
  it('draws its label and calls back on press', () => {
    const onPress = jest.fn();
    render(
      <PrimaryButton onPress={onPress} testID="onboarding-continue">
        Continue
      </PrimaryButton>
    );
    expect(screen.getByText('Continue')).toBeTruthy();
    fireEvent.press(screen.getByTestId('onboarding-continue'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not call back while disabled', () => {
    const onPress = jest.fn();
    render(
      <PrimaryButton onPress={onPress} testID="onboarding-continue" disabled>
        Continue
      </PrimaryButton>
    );
    fireEvent.press(screen.getByTestId('onboarding-continue'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
