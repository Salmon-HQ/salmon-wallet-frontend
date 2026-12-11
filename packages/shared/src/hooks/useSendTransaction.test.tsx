/**
 * @vitest-environment jsdom
 * Tests for useSendTransaction hook
 */

import { act, renderHook, waitFor } from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';

import { useSendTransaction } from './useSendTransaction';
import { createTestQueryClient, QueryWrapper } from '../test-utils/query-wrapper';
import { queryKeys } from '../query/keys';
import { trackEvent } from '../analytics';

vi.mock('../analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../analytics')>()),
  trackEvent: vi.fn(),
}));

function makeWrapper() {
  const client = createTestQueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryWrapper client={client}>{children}</QueryWrapper>
  );
  Wrapper.displayName = 'TestWrapper';
  return Wrapper;
}

function makeWrapperWithClient() {
  const client = createTestQueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryWrapper client={client}>{children}</QueryWrapper>
  );
  Wrapper.displayName = 'TestWrapperWithClient';
  return { client, wrapper: Wrapper };
}

// ============================================================================
// Test Data
// ============================================================================

const RAW_RECIPIENT = 'nachomileo.sol';
const RESOLVED_RECIPIENT = '9xQeWvG816bUx9EPjHmaT23yvVMc2KLS8i4Qb9pQ6M7';
const TOKEN_ADDRESS = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const AMOUNT = 0.5;
const FEE_RESULT = { fee: '0.000005' };
const TX_RESULT = { txId: 'test-signature' };

const mockAccount = {
  estimateTransferFee: vi.fn(),
  transfer: vi.fn(),
  getReceiveAddress: () => 'mock-address',
  getNetworkId: () => 'solana-mainnet',
  network: { networkId: 'solana-mainnet' },
  // The hook refuses any account that cannot sign, so the mock has to say it
  // holds key material the way a real SolanaAccount does.
  canSign: true as const,
};

// ============================================================================
// Tests
// ============================================================================

describe('useSendTransaction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAccount.estimateTransferFee.mockResolvedValue(FEE_RESULT);
    mockAccount.transfer.mockResolvedValue(TX_RESULT);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses the resolved recipient address for fee estimation when provided', async () => {
    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    let feeResult = null;

    await act(async () => {
      feeResult = await result.current.estimateFee({
        token: {
          address: TOKEN_ADDRESS,
          decimals: 6,
          symbol: 'USDC',
        },
        recipientAddress: RAW_RECIPIENT,
        resolvedRecipientAddress: RESOLVED_RECIPIENT,
        amount: AMOUNT,
      });
    });

    expect(feeResult).toEqual(FEE_RESULT);
    expect(mockAccount.estimateTransferFee).toHaveBeenCalledWith(
      RESOLVED_RECIPIENT,
      TOKEN_ADDRESS,
      AMOUNT
    );
  });

  it('ignores a fee estimate that resolves after a send has started', async () => {
    // The send screen fires estimateFee on mount and the Confirm button does
    // not wait for it. On a slow RPC the estimate can resolve *after* the user
    // has confirmed — and it used to write `status: 'idle'` over the live
    // send, which unwound every predicate the send UI derives from `status`
    // (sheet reopening, chrome reassembling, the wait unmounting mid-flight)
    // while the transaction was genuinely in the air.
    let releaseEstimate: (value: typeof FEE_RESULT) => void = () => {};
    mockAccount.estimateTransferFee.mockReturnValueOnce(
      new Promise((resolve) => {
        releaseEstimate = resolve;
      })
    );

    let releaseTransfer: (value: typeof TX_RESULT) => void = () => {};
    mockAccount.transfer.mockReturnValueOnce(
      new Promise((resolve) => {
        releaseTransfer = resolve;
      })
    );

    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    const params = {
      token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
      recipientAddress: RESOLVED_RECIPIENT,
      amount: AMOUNT,
    };

    let estimatePromise: Promise<unknown> = Promise.resolve();
    act(() => {
      estimatePromise = result.current.estimateFee(params);
    });
    await waitFor(() => expect(result.current.status).toBe('estimating-fee'));

    let sendPromise: Promise<unknown> = Promise.resolve();
    act(() => {
      sendPromise = result.current.sendTransaction(params);
    });
    await waitFor(() => expect(result.current.status).toBe('sending'));

    // The stale estimate lands mid-flight.
    await act(async () => {
      releaseEstimate(FEE_RESULT);
      await estimatePromise;
    });

    expect(result.current.status).toBe('sending');

    await act(async () => {
      releaseTransfer(TX_RESULT);
      await sendPromise;
    });

    expect(result.current.status).toBe('success');
  });

  it('ignores a fee estimate superseded by a newer one', async () => {
    let failFirst: (reason: Error) => void = () => {};
    mockAccount.estimateTransferFee.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        failFirst = reject;
      })
    );

    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    const params = {
      token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
      recipientAddress: RESOLVED_RECIPIENT,
      amount: AMOUNT,
    };

    let firstPromise: Promise<unknown> = Promise.resolve();
    act(() => {
      firstPromise = result.current.estimateFee(params);
    });
    await waitFor(() => expect(result.current.status).toBe('estimating-fee'));

    // A second estimate (the user edited the amount) starts and finishes.
    await act(async () => {
      await result.current.estimateFee({ ...params, amount: AMOUNT * 2 });
    });
    expect(result.current.status).toBe('idle');

    // The first estimate fails late. It must not raise feeEstimateFailed for
    // an estimate nobody is waiting on any more.
    await act(async () => {
      failFirst(new Error('too late'));
      await firstPromise;
    });

    expect(result.current.feeEstimateFailed).toBe(false);
  });

  it('forwards a Solana Pay memo and references to the transfer', async () => {
    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    await act(async () => {
      await result.current.sendTransaction({
        token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
        recipientAddress: RAW_RECIPIENT,
        amount: AMOUNT,
        memo: 'pr_1',
        references: ['ref-1'],
      });
    });

    expect(mockAccount.transfer).toHaveBeenCalledWith(RAW_RECIPIENT, TOKEN_ADDRESS, AMOUNT, {
      decimals: 6,
      symbol: 'USDC',
      memo: 'pr_1',
      references: ['ref-1'],
    });
  });

  it('passes a Max send through to the transfer', async () => {
    const { result } = renderHook(
      () => useSendTransaction({ account: mockAccount as any, blockchain: 'solana' }),
      { wrapper: makeWrapper() }
    );

    await act(async () => {
      await result.current.sendTransaction({
        token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
        recipientAddress: RAW_RECIPIENT,
        amount: AMOUNT,
        amountText: '1.5',
        max: true,
      });
    });

    expect(mockAccount.transfer).toHaveBeenCalledWith(
      RAW_RECIPIENT,
      TOKEN_ADDRESS,
      AMOUNT,
      expect.objectContaining({ max: true, amountText: '1.5' })
    );
  });

  it('uses the resolved recipient address for transfer execution when provided', async () => {
    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    let txResult = null;

    await act(async () => {
      txResult = await result.current.sendTransaction({
        token: {
          address: TOKEN_ADDRESS,
          decimals: 6,
          symbol: 'USDC',
        },
        recipientAddress: RAW_RECIPIENT,
        resolvedRecipientAddress: RESOLVED_RECIPIENT,
        amount: AMOUNT,
      });
    });

    expect(txResult).toEqual(TX_RESULT);
    expect(mockAccount.transfer).toHaveBeenCalledWith(RESOLVED_RECIPIENT, TOKEN_ADDRESS, AMOUNT, {
      decimals: 6,
      symbol: 'USDC',
    });
    expect(result.current.status).toBe('success');
    expect(result.current.error).toBeNull();
  });

  it('settles after a send by polling until the indexer reflects the new balance', async () => {
    // Event-driven settlement (useSettleUntilChanged): `settling` stays true and
    // the balance is refetched until its on-chain signature actually changes.
    const amounts = { current: '1000000000' };
    const fetchBalance = vi.fn(async () => ({
      items: [{ address: 'So11111111111111111111111111111111111111112', amount: amounts.current }],
    }));
    const balanceKey = queryKeys.balance({
      accountId: 'mock-address',
      networkId: 'solana-mainnet' as never,
    });
    const { client, wrapper } = makeWrapperWithClient();

    const { result } = renderHook(
      () => {
        const balanceQuery = useQuery({
          queryKey: balanceKey,
          queryFn: fetchBalance,
          staleTime: 15_000,
        });
        const send = useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        });
        return { balanceQuery, send };
      },
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.balanceQuery.data?.items?.[0]?.amount).toBe('1000000000');
    });

    vi.useFakeTimers();

    await act(async () => {
      await result.current.send.sendTransaction({
        token: {
          address: TOKEN_ADDRESS,
          decimals: 6,
          symbol: 'USDC',
        },
        recipientAddress: RAW_RECIPIENT,
        resolvedRecipientAddress: RESOLVED_RECIPIENT,
        amount: AMOUNT,
      });
    });

    // Returned immediately with success; settlement still pending.
    expect(result.current.send.status).toBe('success');
    expect(result.current.send.settling).toBe(true);

    // Still stale after the first poll.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_500);
    });
    expect(result.current.send.settling).toBe(true);

    // Indexer catches up; the next poll observes the change and releases.
    amounts.current = '989995000';
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_500);
      await Promise.resolve();
      await Promise.resolve();
    });
    vi.useRealTimers();

    await waitFor(() => {
      expect(result.current.send.settling).toBe(false);
    });
    expect(
      (client.getQueryData(balanceKey) as { items: Array<{ amount: string }> }).items[0].amount
    ).toBe('989995000');
  });

  it('flags feeEstimateFailed when estimation throws and clears it on the next success', async () => {
    mockAccount.estimateTransferFee.mockRejectedValueOnce(new Error('rpc down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    expect(result.current.feeEstimateFailed).toBe(false);

    const params = {
      token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
      recipientAddress: RAW_RECIPIENT,
      amount: AMOUNT,
    };

    let feeResult = null;
    await act(async () => {
      feeResult = await result.current.estimateFee(params);
    });

    // Non-blocking: still returns null, status back to idle — but the failure
    // is surfaced.
    expect(feeResult).toBeNull();
    expect(result.current.status).toBe('idle');
    expect(result.current.feeEstimateFailed).toBe(true);

    // Retry succeeds -> flag clears.
    await act(async () => {
      feeResult = await result.current.estimateFee(params);
    });
    expect(feeResult).toEqual(FEE_RESULT);
    expect(result.current.feeEstimateFailed).toBe(false);
  });

  it('clears feeEstimateFailed on reset', async () => {
    mockAccount.estimateTransferFee.mockRejectedValueOnce(new Error('rpc down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    await act(async () => {
      await result.current.estimateFee({
        token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
        recipientAddress: RAW_RECIPIENT,
        amount: AMOUNT,
      });
    });
    expect(result.current.feeEstimateFailed).toBe(true);

    act(() => {
      result.current.reset();
    });
    expect(result.current.feeEstimateFailed).toBe(false);
  });

  it('returns null for fee estimation when account is missing', async () => {
    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: undefined,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    let feeResult = null;

    await act(async () => {
      feeResult = await result.current.estimateFee({
        token: {
          address: TOKEN_ADDRESS,
          decimals: 6,
          symbol: 'USDC',
        },
        recipientAddress: RAW_RECIPIENT,
        amount: AMOUNT,
      });
    });

    expect(feeResult).toBeNull();
    expect(result.current.status).toBe('idle');
  });

  it('throws when sending without an account', async () => {
    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: undefined,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    await expect(
      result.current.sendTransaction({
        token: {
          address: TOKEN_ADDRESS,
          decimals: 6,
          symbol: 'USDC',
        },
        recipientAddress: RAW_RECIPIENT,
        amount: AMOUNT,
      })
    ).rejects.toThrow('No account available');
  });

  it('sets failed state and preserves error message when transfer fails', async () => {
    mockAccount.transfer.mockRejectedValueOnce(new Error('insufficient funds'));

    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    await act(async () => {
      await expect(
        result.current.sendTransaction({
          token: {
            address: TOKEN_ADDRESS,
            decimals: 6,
            symbol: 'USDC',
          },
          recipientAddress: RAW_RECIPIENT,
          amount: AMOUNT,
        })
      ).rejects.toThrow('insufficient funds');
    });

    expect(result.current.status).toBe('failed');
    expect(result.current.error).toBe('transaction.errors.insufficientFunds');
    expect(result.current.isError).toBe(true);
  });

  it('follows an unknown outcome as pending instead of calling it failed for good', async () => {
    const { SolanaOutcomeUnknownError } = await import('../blockchain/solana/confirm');
    const { PendingTransactionsProvider, usePendingTransactions } =
      await import('../contexts/PendingTransactionsContext');
    mockAccount.transfer.mockRejectedValueOnce(new SolanaOutcomeUnknownError('sig-maybe' as never));
    const client = createTestQueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryWrapper client={client}>
        <PendingTransactionsProvider getOutcomes={vi.fn(async () => ({}))} pollIntervalMs={60_000}>
          {children}
        </PendingTransactionsProvider>
      </QueryWrapper>
    );

    const { result } = renderHook(
      () => ({
        send: useSendTransaction({ account: mockAccount as any, blockchain: 'solana' }),
        pending: usePendingTransactions(),
      }),
      { wrapper }
    );

    await act(async () => {
      await result.current.send
        .sendTransaction({
          token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
          recipientAddress: RAW_RECIPIENT,
          amount: AMOUNT,
        })
        .catch(() => undefined);
    });

    expect(result.current.send.error).toBe('transaction.errors.broadcastUnknown');
    expect(result.current.pending.pendingTransactions).toEqual([
      expect.objectContaining({ signature: 'sig-maybe', kind: 'send', status: 'pending' }),
    ]);
    // It may have landed, so it is not reported as a failed send.
    expect(trackEvent).not.toHaveBeenCalledWith('send_completed', expect.anything());
  });

  it('locks after a Bitcoin unknown outcome too: a second send does not reach the account', async () => {
    // Bitcoin reports it as a plain error carrying the same key.
    mockAccount.transfer.mockRejectedValueOnce(new Error('transaction.errors.broadcastUnknown'));
    const params = {
      token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
      recipientAddress: RAW_RECIPIENT,
      amount: AMOUNT,
    };
    const { result } = renderHook(
      () => useSendTransaction({ account: mockAccount as any, blockchain: 'solana' }),
      { wrapper: makeWrapper() }
    );

    await act(async () => {
      await result.current.sendTransaction(params).catch(() => undefined);
    });
    await act(async () => {
      await expect(result.current.sendTransaction(params)).rejects.toThrow(
        'transaction.errors.broadcastUnknown'
      );
    });
    expect(mockAccount.transfer).toHaveBeenCalledTimes(1);
  });

  // The review screen re-estimates when its fee is missing; that estimate used
  // to clear the failure and re-enable Confirm, so a press sent the funds twice.
  it('after an unknown outcome, neither an estimate nor a second send gets through until reset', async () => {
    const { SolanaOutcomeUnknownError } = await import('../blockchain/solana/confirm');
    mockAccount.transfer.mockRejectedValueOnce(new SolanaOutcomeUnknownError('sig-maybe' as never));
    const params = {
      token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
      recipientAddress: RAW_RECIPIENT,
      amount: AMOUNT,
    };
    const { result } = renderHook(
      () => useSendTransaction({ account: mockAccount as any, blockchain: 'solana' }),
      { wrapper: makeWrapper() }
    );

    await act(async () => {
      await result.current.sendTransaction(params).catch(() => undefined);
    });
    mockAccount.estimateTransferFee.mockClear();

    await act(async () => {
      await expect(result.current.estimateFee(params)).resolves.toBeNull();
    });
    expect(mockAccount.estimateTransferFee).not.toHaveBeenCalled();
    expect(result.current.status).toBe('failed');
    expect(result.current.error).toBe('transaction.errors.broadcastUnknown');

    await act(async () => {
      await expect(result.current.sendTransaction(params)).rejects.toThrow(
        'transaction.errors.broadcastUnknown'
      );
    });
    expect(mockAccount.transfer).toHaveBeenCalledTimes(1);

    act(() => result.current.reset());
    await act(async () => {
      await result.current.estimateFee(params);
    });
    expect(mockAccount.estimateTransferFee).toHaveBeenCalledTimes(1);
  });

  it('reports a send that fails for a known reason as success: false', async () => {
    mockAccount.transfer.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(
      () => useSendTransaction({ account: mockAccount as any, blockchain: 'solana' }),
      { wrapper: makeWrapper() }
    );

    await act(async () => {
      await result.current
        .sendTransaction({
          token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
          recipientAddress: RAW_RECIPIENT,
          amount: AMOUNT,
        })
        .catch(() => undefined);
    });

    expect(trackEvent).toHaveBeenCalledWith('send_completed', { chain: 'solana', success: false });
  });

  it('resets state after an error', async () => {
    mockAccount.transfer.mockRejectedValueOnce(new Error('boom'));

    const { result } = renderHook(
      () =>
        useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    await act(async () => {
      await expect(
        result.current.sendTransaction({
          token: {
            address: TOKEN_ADDRESS,
            decimals: 6,
            symbol: 'USDC',
          },
          recipientAddress: RAW_RECIPIENT,
          amount: AMOUNT,
        })
      ).rejects.toThrow('boom');
    });

    act(() => {
      result.current.reset();
    });

    expect(result.current.status).toBe('idle');
    expect(result.current.error).toBeNull();
    expect(result.current.isError).toBe(false);
  });

  it('keeps a stable return identity across re-renders', () => {
    // Consumers hang effects off the returned object (and off `reset`); a
    // fresh literal every render would re-trigger those effects each render.
    const { result, rerender } = renderHook(
      () =>
        useSendTransaction({
          account: mockAccount as any,
          blockchain: 'solana',
        }),
      { wrapper: makeWrapper() }
    );

    const first = result.current;
    rerender();

    expect(result.current).toBe(first);
    expect(result.current.reset).toBe(first.reset);
  });
  describe('memo-required recipients', () => {
    // A Token-2022 account can carry the MemoTransfer extension, which makes
    // the token program refuse any incoming transfer that arrives without a
    // note. Preflight would catch it, but only after the user committed to a
    // send they cannot complete.
    const memoAccount = {
      ...mockAccount,
      requiresMemo: vi.fn(),
    };

    type SendFn = (params: {
      token: { address: string; decimals: number; symbol: string };
      recipientAddress: string;
      amount: number;
      memo?: string;
    }) => Promise<{ txId: string }>;

    const send = (result: { current: { sendTransaction: SendFn } }, memo?: string) =>
      result.current.sendTransaction({
        token: { address: TOKEN_ADDRESS, decimals: 6, symbol: 'USDC' },
        recipientAddress: RESOLVED_RECIPIENT,
        amount: AMOUNT,
        ...(memo ? { memo } : {}),
      });

    const mount = () =>
      renderHook(() => useSendTransaction({ account: memoAccount as any, blockchain: 'solana' }), {
        wrapper: makeWrapper(),
      });

    beforeEach(() => {
      memoAccount.requiresMemo.mockReset();
      memoAccount.transfer.mockResolvedValue(TX_RESULT);
    });

    it('refuses to send, naming the reason, when the recipient requires a note', async () => {
      memoAccount.requiresMemo.mockResolvedValue(true);
      const { result } = mount();

      await act(async () => {
        await expect(send(result)).rejects.toThrow('transaction.errors.memoRequired');
      });

      expect(memoAccount.transfer).not.toHaveBeenCalled();
      expect(result.current.error).toBe('transaction.errors.memoRequired');
      expect(result.current.status).toBe('failed');
    });

    it('sends when the caller already supplied a note', async () => {
      memoAccount.requiresMemo.mockResolvedValue(true);
      const { result } = mount();

      await act(async () => {
        await send(result, 'invoice-42');
      });

      expect(memoAccount.requiresMemo).not.toHaveBeenCalled();
      expect(memoAccount.transfer).toHaveBeenCalled();
      expect(result.current.status).toBe('success');
    });

    it('sends normally when the recipient requires nothing', async () => {
      memoAccount.requiresMemo.mockResolvedValue(false);
      const { result } = mount();

      await act(async () => {
        await send(result);
      });

      expect(memoAccount.requiresMemo).toHaveBeenCalledWith(RESOLVED_RECIPIENT, TOKEN_ADDRESS);
      expect(memoAccount.transfer).toHaveBeenCalled();
    });

    it('a second Confirm while the first is still being prepared sends once', async () => {
      // The note check is a node read. While it is pending the status has not
      // moved yet, so a second tap reaches the hook; it must join the send in
      // flight, never start its own.
      let answer: (required: boolean) => void = () => {};
      memoAccount.requiresMemo.mockReturnValue(
        new Promise<boolean>((resolve) => {
          answer = resolve;
        })
      );
      const { result } = mount();

      await act(async () => {
        const first = send(result);
        const second = send(result);
        answer(false);
        await expect(first).resolves.toEqual(TX_RESULT);
        await expect(second).resolves.toEqual(TX_RESULT);
      });

      expect(memoAccount.transfer).toHaveBeenCalledTimes(1);
    });

    it('accepts a new send once the previous one has finished', async () => {
      memoAccount.requiresMemo.mockResolvedValue(false);
      const { result } = mount();

      await act(async () => {
        await send(result);
      });
      await act(async () => {
        await send(result);
      });

      expect(memoAccount.transfer).toHaveBeenCalledTimes(2);
    });

    it('does not block the send when the check itself fails', async () => {
      // The check is a courtesy. A node that will not answer it must not cost
      // the user a transfer that would have gone through.
      memoAccount.requiresMemo.mockRejectedValue(new Error('rpc down'));
      const { result } = mount();

      await act(async () => {
        await send(result);
      });

      expect(memoAccount.transfer).toHaveBeenCalled();
      expect(result.current.status).toBe('success');
    });

    it('skips the check for a chain that cannot express it', async () => {
      const { result } = renderHook(
        () => useSendTransaction({ account: mockAccount as any, blockchain: 'bitcoin' }),
        { wrapper: makeWrapper() }
      );

      await act(async () => {
        await send(result);
      });

      expect(mockAccount.transfer).toHaveBeenCalled();
    });
  });
});
