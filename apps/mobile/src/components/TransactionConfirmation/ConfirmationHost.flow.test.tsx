/**
 * The confirmation window over the real signature request: what it shows for
 * a proposal, where its two controls lead, and the receipt it draws once the
 * signature is back. Only the signing function is stood in.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  SignatureRequestCancelledError,
  SignatureRequestProvider,
  useRequestSignature,
} from '@salmon/shared';
import type { ReceivedTransactionProposal, TransactionProposal } from '@salmon/shared';
import { useRequestReceivedSignature } from '@salmon/shared/src/core/confirmation/received';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../hooks/useTabChrome', () => ({
  useTabChrome: () => ({ floatingBottomOffset: 20 }),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    useReducedMotion: () => true,
  };
});
jest.mock('../../theme/useThemedStyles', () => ({
  useThemedStyles: (make: (t: unknown) => unknown) => make({ depth: { column: '#000' } }),
}));
jest.mock('../../contexts/TaskChromeContext', () => ({
  useTaskChromeClaim: () => jest.fn(),
}));
jest.mock('../../utils/sink-and-float', () => ({
  FLOAT_DELAY_MS: 0,
  floatEntering: () => undefined,
  sinkExiting: () => undefined,
}));
jest.mock('../DepthBackground', () => ({ DepthBackground: () => null }));
jest.mock('../ScalesBackground', () => ({ ScalesBackground: () => null }));
jest.mock('../LoadingScreen', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    LoadingScreen: ({ visible, onExited }: { visible?: boolean; onExited?: () => void }) => {
      ReactActual.useEffect(() => {
        if (!visible) onExited?.();
      }, [visible, onExited]);
      return <View testID="confirmation-wave" />;
    },
  };
});
jest.mock('../ReceiptScreen', () => {
  const { View } = require('react-native');
  return {
    ReceiptScreen: ({ onContinue, ...props }: { onContinue: () => void }) => (
      <View
        testID="confirmation-receipt"
        accessibilityLabel={JSON.stringify(props)}
        onPress={onContinue}
      />
    ),
  };
});
jest.mock('./TransactionConfirmation', () => {
  const { View } = require('react-native');
  return {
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
      <View
        testID="transaction-confirmation"
        accessibilityLabel={display.title}
        accessibilityHint={`${requester?.domain ?? ''}|${error ?? ''}`}
      >
        <View testID="stub-back" onPress={onBack} />
        <View testID="stub-confirm" onPress={onConfirm} />
      </View>
    ),
  };
});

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

function mount(signProposal: jest.Mock) {
  const doors: Door = {};
  render(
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
    fireEvent.press(screen.getByTestId(testId));
  });
}

function receiptProps() {
  return JSON.parse(screen.getByTestId('confirmation-receipt').props.accessibilityLabel);
}

describe('ConfirmationHost over the signature request', () => {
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
      const signProposal = jest.fn(async () => ({ signature: 'sig-1' }));
      const doors = mount(signProposal);
      let result: Promise<unknown> | undefined;
      act(() => {
        result = doors.powerup!(proposal as TransactionProposal);
      });

      const review = screen.getByTestId('transaction-confirmation');
      expect(review.props.accessibilityLabel).toBe(proposal.display.title);
      expect(review.props.accessibilityHint).toBe('|');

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
    const signProposal = jest.fn(async () => ({ signature: 'sig-2' }));
    const doors = mount(signProposal);
    act(() => {
      void doors.received!(DAPP);
    });

    expect(screen.getByTestId('transaction-confirmation').props.accessibilityHint).toBe(
      'merchant.example|'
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
    const signProposal = jest.fn(async () => {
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
    expect(screen.getByTestId('transaction-confirmation').props.accessibilityHint).toBe(
      '|transaction.errors.failed'
    );
    expect(screen.queryByTestId('confirmation-receipt')).toBeNull();

    await press('stub-back');
    await expect(result).rejects.toBeInstanceOf(SignatureRequestCancelledError);
    expect(signProposal).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('confirmation-window')).toBeNull();
  });

  it('backs out of a review without signing', async () => {
    const signProposal = jest.fn(async () => ({ signature: 'sig-1' }));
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
