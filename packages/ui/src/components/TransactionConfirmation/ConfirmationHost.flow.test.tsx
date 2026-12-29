/**
 * @vitest-environment jsdom
 *
 * The confirmation window over the real signature request: what it shows for
 * a proposal, where its two controls lead, and the receipt it draws once the
 * signature is back. Only the signing function is stood in.
 */
import React from 'react';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SignatureRequestCancelledError,
  SignatureRequestProvider,
  useRequestSignature,
} from '@salmon/shared';
import type { ReceivedTransactionProposal, TransactionProposal } from '@salmon/shared';
import { useRequestReceivedSignature } from '@salmon/shared/src/core/confirmation/received';

import { renderInMode } from '../../../test/render-in-mode';

vi.mock('../../contexts/TaskChromeContext', () => ({ useTaskChromeClaim: () => vi.fn() }));
vi.mock('../DepthBackground', () => ({ DepthBackground: () => null }));
vi.mock('../ScalesBackground', () => ({ ScalesBackground: () => null }));
vi.mock('../LoadingScreen', () => ({
  LoadingScreen: ({ visible, onExited }: { visible?: boolean; onExited?: () => void }) => {
    React.useEffect(() => {
      if (!visible) onExited?.();
    }, [visible, onExited]);
    return <div data-testid="confirmation-wave" />;
  },
}));
vi.mock('../ReceiptScreen', () => ({
  ReceiptScreen: ({ onContinue, ...props }: { onContinue: () => void }) => (
    <button
      type="button"
      data-testid="confirmation-receipt"
      data-props={JSON.stringify(props)}
      onClick={onContinue}
    />
  ),
}));
vi.mock('./TransactionConfirmation', () => ({
  TransactionConfirmation: ({
    display,
    requester,
    error,
    onBack,
    onConfirm,
  }: {
    display: { title: string };
    requester?: { domain: string };
    error?: string | null;
    onBack: () => void;
    onConfirm: () => void;
  }) => (
    <div
      data-testid="transaction-confirmation"
      data-title={display.title}
      data-requester={requester?.domain ?? ''}
      data-error={error ?? ''}
    >
      <button type="button" data-testid="stub-back" onClick={onBack} />
      <button type="button" data-testid="stub-confirm" onClick={onConfirm} />
    </div>
  ),
}));

import { ConfirmationHost } from './ConfirmationHost';

const TRANSFER: TransactionProposal = {
  id: 'p-transfer',
  networkId: 'solana-mainnet',
  transaction: 'AQ==',
  expect: { allowedPrograms: [] },
  display: {
    title: 'Send Review',
    rows: [{ label: 'To', value: 'Dest1111' }],
    pendingTitle: 'Sending',
    pendingSubtitle: '1 SOL',
  },
};

const SWAP: TransactionProposal = {
  id: 'p-swap',
  networkId: 'solana-mainnet',
  transaction: 'AQ==',
  expect: { allowedPrograms: [] },
  display: {
    title: 'Swap Review',
    rows: [],
    pendingTitle: 'Swapping',
    pendingSubtitle: '1 SOL → 150 USDC',
    exchange: {
      send: { label: 'You Send', symbol: 'SOL', amount: '1 SOL' },
      receive: { label: 'You Receive', symbol: 'USDC', amount: '150 USDC' },
    },
    receipt: { title: 'Swap complete', rate: '1 SOL ≈ 150 USDC', fee: '0.85%' },
  },
};

const DAPP: ReceivedTransactionProposal = {
  id: 'p-dapp',
  source: 'received',
  signer: 'Signer1111',
  networkId: 'solana-devnet',
  transaction: 'AQ==',
  display: {
    title: 'Payment Review',
    rows: [],
    pendingTitle: 'Paying',
    requester: { name: 'Corner Café', domain: 'merchant.example' },
  },
};

type Door = { powerup?: ReturnType<typeof useRequestSignature> } & {
  received?: ReturnType<typeof useRequestReceivedSignature>;
};

function Doors({ onDoors }: { onDoors: (doors: Door) => void }) {
  const powerup = useRequestSignature();
  const received = useRequestReceivedSignature();
  React.useEffect(() => {
    onDoors({ powerup, received });
  });
  return null;
}

function mount(signProposal: ReturnType<typeof vi.fn>) {
  const doors: Door = {};
  renderInMode(
    'dark',
    <SignatureRequestProvider
      account={{ address: 'acct' } as never}
      signProposal={signProposal as never}
    >
      <Doors onDoors={(next) => Object.assign(doors, next)} />
      <ConfirmationHost />
    </SignatureRequestProvider>
  );
  return doors;
}

async function press(testId: string) {
  await act(async () => {
    fireEvent.click(screen.getByTestId(testId));
  });
}

function receiptProps() {
  return JSON.parse(screen.getByTestId('confirmation-receipt').getAttribute('data-props') ?? '');
}

describe('ConfirmationHost over the signature request', () => {
  afterEach(cleanup);

  it.each([
    [
      'a transfer',
      TRANSFER,
      {
        tone: 'exchange',
        title: 'Send Review',
        summary: '1 SOL',
        explorerUrl: 'https://solscan.io/tx/sig-1',
      },
    ],
    [
      'a swap',
      SWAP,
      {
        tone: 'exchange',
        title: 'Swap complete',
        summary: '1 SOL → 150 USDC',
        exchange: SWAP.display.exchange,
        exchangeRate: '1 SOL ≈ 150 USDC',
        exchangeFee: '0.85%',
        explorerUrl: 'https://solscan.io/tx/sig-1',
      },
    ],
  ])(
    'shows %s for review, signs it once on confirm and draws its receipt',
    async (_, proposal, receipt) => {
      const signProposal = vi.fn(async () => ({ signature: 'sig-1' }));
      const doors = mount(signProposal);
      let result: Promise<unknown> | undefined;
      act(() => {
        result = doors.powerup!(proposal as TransactionProposal);
      });

      const review = screen.getByTestId('transaction-confirmation');
      expect(review.getAttribute('data-title')).toBe(proposal.display.title);
      expect(review.getAttribute('data-error')).toBe('');

      await press('stub-confirm');
      expect(signProposal).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('transaction-confirmation')).toBeNull();
      expect(receiptProps()).toEqual(receipt);

      await press('confirmation-receipt');
      await expect(result).resolves.toEqual({ signature: 'sig-1' });
      expect(screen.queryByTestId('confirmation-window')).toBeNull();
    }
  );

  it('shows a dApp transaction with who asks, and its receipt on the network it names', async () => {
    const signProposal = vi.fn(async () => ({ signature: 'sig-2' }));
    const doors = mount(signProposal);
    act(() => {
      void doors.received!(DAPP);
    });

    expect(screen.getByTestId('transaction-confirmation').getAttribute('data-requester')).toBe(
      'merchant.example'
    );

    await press('stub-confirm');
    expect(signProposal).toHaveBeenCalledTimes(1);
    expect(receiptProps()).toEqual({
      tone: 'exchange',
      title: 'Payment Review',
      summary: '',
      explorerUrl: 'https://solscan.io/tx/sig-2?cluster=devnet',
    });
  });

  it('keeps the review with the failure, draws no receipt, and backs out once', async () => {
    const signProposal = vi.fn(async () => {
      throw new Error('transaction.errors.failed');
    });
    const doors = mount(signProposal);
    let result: Promise<unknown> | undefined;
    act(() => {
      result = doors.powerup!(TRANSFER);
      result.catch(() => undefined);
    });

    await press('stub-confirm');
    expect(signProposal).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('transaction-confirmation').getAttribute('data-error')).toBe(
      'transaction.errors.failed'
    );
    expect(screen.queryByTestId('confirmation-receipt')).toBeNull();

    await press('stub-back');
    await expect(result).rejects.toBeInstanceOf(SignatureRequestCancelledError);
    expect(signProposal).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('confirmation-window')).toBeNull();
  });

  it('backs out of a review without signing', async () => {
    const signProposal = vi.fn(async () => ({ signature: 'sig-1' }));
    const doors = mount(signProposal);
    let result: Promise<unknown> | undefined;
    act(() => {
      result = doors.powerup!(SWAP);
      result.catch(() => undefined);
    });

    await press('stub-back');
    await expect(result).rejects.toBeInstanceOf(SignatureRequestCancelledError);
    expect(signProposal).not.toHaveBeenCalled();
    expect(screen.queryByTestId('confirmation-window')).toBeNull();
  });
});
