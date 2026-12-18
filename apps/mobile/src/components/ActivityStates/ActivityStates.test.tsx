/**
 * The activity list's three non-list states: the empty state (default and
 * filtered copy), the failed state with its retry, and the skeleton with the
 * row count it is given.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('react-i18next', () => {
  const dictionary = require('../../../../../packages/shared/src/locales/en/translation.json');
  const resolve = (key: string) =>
    key.split('.').reduce<unknown>((node, part) => (node as never)?.[part], dictionary);
  return { useTranslation: () => ({ t: (key: string) => (resolve(key) as string) ?? key }) };
});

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

jest.mock('../SkeletonRow', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return {
    SkeletonRow: ({ count }: { count?: number }) =>
      ReactActual.createElement(Text, { testID: 'skeleton-row' }, `rows:${count}`),
  };
});

import { EmptyState, ErrorState, TransactionListSkeleton } from './ActivityStates';

describe('ActivityStates', () => {
  it('shows the empty copy, or the subtitle a filter passes', () => {
    const { rerender } = render(<EmptyState />);
    expect(screen.getByTestId('activity-empty')).toBeTruthy();
    expect(screen.getByText('No Transactions')).toBeTruthy();
    expect(screen.getByText('Your transaction history will appear here')).toBeTruthy();
    rerender(<EmptyState subtitle="No sends yet" />);
    expect(screen.getByText('No sends yet')).toBeTruthy();
  });

  it('shows the failure and calls back when retry is pressed', () => {
    const onRetry = jest.fn();
    render(<ErrorState onRetry={onRetry} />);
    expect(screen.getByTestId('activity-error')).toBeTruthy();
    expect(screen.getByText('Failed to load transactions')).toBeTruthy();
    fireEvent.press(screen.getByTestId('activity-retry-button'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('draws the skeleton with the row count it is given', () => {
    render(<TransactionListSkeleton count={3} />);
    expect(screen.getByText('rows:3')).toBeTruthy();
  });
});
