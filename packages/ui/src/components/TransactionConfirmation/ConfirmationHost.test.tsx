/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfirmationReceipt } from '@salmon/shared';

import { renderInMode } from '../../../test/render-in-mode';

const mockHost = {
  request: null as null | {
    proposal: { display: Record<string, unknown> };
    phase: string;
    error: null;
  },
  receipt: null as null | { proposal: Record<string, unknown>; signature: string },
  // What the real hook derives from `receipt`.
  get receiptView() {
    return this.receipt ? buildConfirmationReceipt(this.receipt as never) : null;
  },
  get isOpen(): boolean {
    return this.request !== null || this.receipt !== null;
  },
  get isSigning(): boolean {
    return this.request?.phase === 'signing';
  },
  refreshing: false,
  confirmLabel: 'Confirm (10)',
  confirmOrRefresh: vi.fn(),
  cancel: vi.fn(),
  dismissReceipt: vi.fn(),
};

vi.mock('@salmon/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@salmon/shared')>()),
  useSignatureRequestHost: () => mockHost,
}));
vi.mock('../../contexts/TaskChromeContext', () => ({ useTaskChromeClaim: () => vi.fn() }));
vi.mock('../DepthBackground', () => ({ DepthBackground: () => null }));
vi.mock('../ScalesBackground', () => ({ ScalesBackground: () => null }));
vi.mock('../LoadingScreen', () => ({
  LoadingScreen: ({ visible, onExited }: { visible?: boolean; onExited?: () => void }) => {
    React.useEffect(() => {
      if (!visible) onExited?.();
    }, [visible, onExited]);
    return <div data-testid="confirmation-wave" data-visible={String(visible)} />;
  },
}));
vi.mock('../ReceiptScreen', () => ({
  ReceiptScreen: ({
    tone,
    title,
    explorerUrl,
    onContinue,
  }: {
    tone: string;
    title: string;
    explorerUrl: string | null;
    onContinue: () => void;
  }) => (
    <button
      type="button"
      data-testid="confirmation-receipt"
      data-tone={tone}
      data-title={title}
      data-explorer={explorerUrl ?? ''}
      onClick={onContinue}
    />
  ),
}));
vi.mock('./TransactionConfirmation', () => ({
  TransactionConfirmation: ({
    onBack,
    onConfirm,
    confirmLabel,
    requester,
    requiresHold,
    confirmDisabled,
  }: {
    onBack: () => void;
    onConfirm: () => void;
    confirmLabel: string;
    requester?: { domain: string };
    requiresHold?: boolean;
    confirmDisabled?: boolean;
  }) => (
    <div
      data-testid="transaction-confirmation"
      data-label={confirmLabel}
      data-requester={requester?.domain ?? ''}
      data-hold={String(!!requiresHold)}
      data-disabled={String(!!confirmDisabled)}
    >
      <button type="button" data-testid="stub-back" onClick={onBack} />
      <button type="button" data-testid="stub-confirm" onClick={onConfirm} />
    </div>
  ),
}));

import { ConfirmationHost } from './ConfirmationHost';

const proposal = { display: { title: 'Memo Review', pendingTitle: 'Sending memo' } };

describe('ConfirmationHost', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHost.request = null;
    mockHost.receipt = null;
  });
  afterEach(cleanup);

  it('draws nothing while no proposal is parked', () => {
    renderInMode('dark', <ConfirmationHost />);
    expect(screen.queryByTestId('confirmation-window')).toBeNull();
  });

  it('covers the panel with the confirmation and wires the controls to core', () => {
    mockHost.request = { proposal, phase: 'review', error: null };
    renderInMode('dark', <ConfirmationHost />);
    const window = screen.getByTestId('confirmation-window');
    expect(window.getAttribute('role')).toBe('dialog');
    expect(screen.getByTestId('transaction-confirmation').getAttribute('data-label')).toBe(
      'Confirm (10)'
    );
    fireEvent.click(screen.getByTestId('stub-confirm'));
    fireEvent.click(screen.getByTestId('stub-back'));
    expect(mockHost.confirmOrRefresh).toHaveBeenCalledTimes(1);
    expect(mockHost.cancel).toHaveBeenCalledTimes(1);
  });

  it("forwards the proposal's requester, hold and disabled confirm", () => {
    mockHost.request = {
      proposal: {
        display: {
          ...proposal.display,
          requester: { name: 'Corner Café', domain: 'merchant.example' },
          requiresHold: true,
          confirmDisabled: true,
        },
      },
      phase: 'review',
      error: null,
    };
    renderInMode('dark', <ConfirmationHost />);
    const screenEl = screen.getByTestId('transaction-confirmation');
    expect(screenEl.getAttribute('data-requester')).toBe('merchant.example');
    expect(screenEl.getAttribute('data-hold')).toBe('true');
    expect(screenEl.getAttribute('data-disabled')).toBe('true');
  });

  it('replaces the confirmation with the wave while core signs', () => {
    mockHost.request = { proposal, phase: 'signing', error: null };
    renderInMode('dark', <ConfirmationHost />);
    expect(screen.queryByTestId('transaction-confirmation')).toBeNull();
    expect(screen.getByTestId('confirmation-wave').getAttribute('data-visible')).toBe('true');
  });

  it('shows the receipt in the same cover once the wave is gone, and closes on its button', () => {
    mockHost.receipt = {
      proposal: {
        networkId: 'solana-mainnet',
        display: {
          title: 'Memo Review',
          pendingTitle: 'Sending memo',
          pendingSubtitle: '1 SOL → 150 USDC',
          receipt: { title: 'Memo sent', fee: '0.85%' },
        },
      },
      signature: 'sig-1',
    };
    renderInMode('dark', <ConfirmationHost />);

    const receipt = screen.getByTestId('confirmation-receipt');
    expect(screen.queryByTestId('transaction-confirmation')).toBeNull();
    expect(receipt.getAttribute('data-tone')).toBe('exchange');
    expect(receipt.getAttribute('data-title')).toBe('Memo sent');
    expect(receipt.getAttribute('data-explorer')).toContain('sig-1');

    fireEvent.click(receipt);
    expect(mockHost.dismissReceipt).toHaveBeenCalledTimes(1);
  });

  it('holds the cover until the wave has left, then removes it', () => {
    mockHost.request = { proposal, phase: 'signing', error: null };
    const view = renderInMode('dark', <ConfirmationHost />);
    expect(screen.getByTestId('confirmation-window')).toBeTruthy();
    mockHost.request = null;
    view.rerender(
      <React.Fragment>
        <ConfirmationHost />
      </React.Fragment>
    );
    expect(screen.queryByTestId('confirmation-window')).toBeNull();
  });
});
