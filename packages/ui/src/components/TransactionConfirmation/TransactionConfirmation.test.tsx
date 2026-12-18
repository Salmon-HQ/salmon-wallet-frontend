/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderInMode } from '../../../test/render-in-mode';
import { TransactionConfirmation } from './TransactionConfirmation';
import type { ProposalDisplay } from './types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, extra?: string | { name?: string }) =>
      typeof extra === 'string' ? extra : extra?.name ? `${key}: ${extra.name}` : key,
  }),
}));

afterEach(cleanup);

const display: ProposalDisplay = {
  title: 'Memo Review',
  exchange: {
    send: { label: 'You Send', symbol: 'USDC', amount: '1 USDC', usdValue: '~$1.00' },
    receive: { label: 'You Receive', symbol: 'SOL', amount: '0.0197 SOL' },
  },
  rows: [
    { label: 'Salmon fee', value: '0.0085 USDC (0.85%)' },
    { label: 'Slippage Tolerance', value: '0.5%' },
  ],
  advancedRows: [
    { label: 'Provider', value: '0x' },
    { label: 'Route', value: 'Raydium → Orca', pending: true },
  ],
  attribution: 'Powered by 0x',
  warning: { title: 'Please Note', body: 'Rates are estimates.' },
  pendingTitle: 'Sending memo',
};

function renderScreen(
  overrides: Partial<React.ComponentProps<typeof TransactionConfirmation>> = {}
) {
  return renderInMode(
    'dark',
    <TransactionConfirmation
      display={display}
      onBack={vi.fn()}
      onConfirm={vi.fn()}
      confirmLabel="Confirm (12)"
      {...overrides}
    />
  );
}

describe('TransactionConfirmation', () => {
  it('draws the exchange, every fee as its own line, and the attribution verbatim', () => {
    renderScreen();
    expect(screen.getByTestId('confirmation-exchange')).toBeTruthy();
    expect(screen.getByText('$1.00')).toBeTruthy();
    expect(screen.getByText('1 USDC')).toBeTruthy();
    expect(screen.getByText('0.0197 SOL')).toBeTruthy();
    expect(screen.getByText('Salmon fee')).toBeTruthy();
    expect(screen.getByText('0.0085 USDC (0.85%)')).toBeTruthy();
    expect(screen.getByTestId('confirmation-attribution').textContent).toBe('Powered by 0x');
    expect(screen.getByText('Rates are estimates.')).toBeTruthy();
  });

  it('folds the advanced rows behind the disclosure and reveals them on press', () => {
    renderScreen();
    expect(screen.queryByText('Provider')).toBeNull();
    const disclosure = screen.getByTestId('confirmation-details-disclosure');
    expect(disclosure.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(disclosure);
    expect(disclosure.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Provider')).toBeTruthy();
    expect(screen.getByText('Raydium → Orca')).toBeTruthy();
  });

  it('wires the controls and labels confirm from the host', () => {
    const onBack = vi.fn();
    const onConfirm = vi.fn();
    renderScreen({ onBack, onConfirm });
    expect(screen.getByTestId('confirmation-confirm-button').textContent).toContain('Confirm (12)');
    fireEvent.click(screen.getByTestId('confirmation-confirm-button'));
    fireEvent.click(screen.getByTestId('confirmation-back-button'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('reports a failed signature as an alert above the controls', () => {
    renderScreen({ error: 'transaction.errors.networkBusy' });
    const error = screen.getByTestId('confirmation-error');
    expect(error.getAttribute('role')).toBe('alert');
    expect(error.textContent).toBe('transaction.errors.networkBusy');
  });

  it('refuses a second press while a rebuild is in flight', () => {
    renderScreen({ isRefreshing: true });
    expect((screen.getByTestId('confirmation-confirm-button') as HTMLButtonElement).disabled).toBe(
      true
    );
  });

  it('shows a stacked row whole, where an ordinary one is cut to a line', () => {
    const long = 'Can move: up to 152.3 USDC, up to 1.2 SOL';
    renderScreen({
      display: {
        ...display,
        rows: [
          { label: 'Fee', value: '0.000005 SOL' },
          { label: 'Transaction 2', value: long, stacked: true },
        ],
      },
    });
    const wraps = (text: string) => {
      for (
        let node = screen.getByText(text) as HTMLElement | null;
        node;
        node = node.parentElement
      ) {
        if (node.style.overflowWrap === 'anywhere') return true;
      }
      return false;
    };
    expect(wraps(long)).toBe(true);
    expect(wraps('0.000005 SOL')).toBe(false);
  });

  it('draws no identity row when nobody but the wallet asks', () => {
    renderScreen();
    expect(screen.queryByTestId('confirmation-requester')).toBeNull();
    expect(screen.queryByTestId('confirmation-hold-button')).toBeNull();
  });

  it('names the merchant that asks: the domain, its label as a claim, and its icon only over https', () => {
    renderScreen({
      requester: {
        name: 'Corner Café',
        icon: 'https://merchant.example/logo.svg',
        domain: 'merchant.example',
      },
    });
    const row = screen.getByTestId('confirmation-requester');
    expect(row.textContent).toBe('merchant.examplesolanaPay.claimsName: Corner Café');
    const icon = row.querySelector('img');
    expect(icon?.getAttribute('src')).toBe('https://merchant.example/logo.svg');
    expect(icon?.getAttribute('referrerpolicy')).toBe('no-referrer');
  });

  it('draws the placeholder when the merchant icon fails to load', () => {
    renderScreen({
      requester: {
        name: 'Corner Café',
        icon: 'https://merchant.example/logo.svg',
        domain: 'merchant.example',
      },
    });
    fireEvent.error(screen.getByTestId('confirmation-requester').querySelector('img')!);
    expect(screen.getByTestId('confirmation-requester').querySelector('img')).toBeNull();
  });

  it('asks for a hold instead of a tap when the review requires it', () => {
    renderScreen({ requiresHold: true });
    expect(screen.getByTestId('confirmation-hold-button')).toBeTruthy();
    expect(screen.queryByTestId('confirmation-confirm-button')).toBeNull();
  });

  it('keeps confirm unavailable when the review says it cannot be confirmed', () => {
    renderScreen({ confirmDisabled: true });
    expect((screen.getByTestId('confirmation-confirm-button') as HTMLButtonElement).disabled).toBe(
      true
    );
  });
});
