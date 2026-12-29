/**
 * @vitest-environment jsdom
 *
 * The activity list's three non-list states on the DOM: the empty state
 * (default and filtered copy), the failed state with its retry, and the
 * skeleton with the row count it is given.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', async () => {
  const dictionary = (await import('../../../../shared/src/locales/en/translation.json')).default;
  const resolve = (key: string) =>
    key.split('.').reduce<unknown>((node, part) => (node as never)?.[part], dictionary);
  return { useTranslation: () => ({ t: (key: string) => (resolve(key) as string) ?? key }) };
});

vi.mock('../SkeletonRow', () => ({
  SkeletonRow: ({ count }: { count?: number }) => (
    <div data-testid="skeleton-row">rows:{count}</div>
  ),
}));

import { ActivityEmptyState, ActivityErrorState, TransactionListSkeleton } from './ActivityStates';

describe('ActivityStates', () => {
  it('shows the empty copy, or the subtitle a filter passes', () => {
    const { rerender } = render(<ActivityEmptyState />);
    expect(screen.getByTestId('activity-empty')).toBeTruthy();
    expect(screen.getByText('No Transactions')).toBeTruthy();
    expect(screen.getByText('Your transaction history will appear here')).toBeTruthy();
    rerender(<ActivityEmptyState subtitle="No sends yet" />);
    expect(screen.getByText('No sends yet')).toBeTruthy();
  });

  it('shows the failure and calls back when retry is pressed', () => {
    const onRetry = vi.fn();
    render(<ActivityErrorState onRetry={onRetry} />);
    expect(screen.getByTestId('activity-error')).toBeTruthy();
    expect(screen.getByText('Failed to load transactions')).toBeTruthy();
    fireEvent.click(screen.getByTestId('activity-retry-button'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('draws the skeleton with the row count it is given', () => {
    render(<TransactionListSkeleton count={3} />);
    expect(screen.getByTestId('activity-skeleton')).toBeTruthy();
    expect(screen.getByTestId('skeleton-row').textContent).toBe('rows:3');
  });
});
