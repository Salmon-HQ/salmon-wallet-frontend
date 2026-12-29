/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSignatureRequestContext } from './SignatureRequestContext';
import { WalletSignatureRequestProvider as SignatureRequestProvider } from '../../contexts/WalletSignatureRequestProvider';
import { SolanaOutcomeUnknownError } from '../../blockchain/solana/confirm';
import {
  PendingTransactionsProvider,
  usePendingTransactions,
} from '../../contexts/PendingTransactionsContext';
import { useSignatureRequestHost } from '../../hooks/useSignatureRequestHost';
import { NoSigningAccountError, SignatureRequestCancelledError } from './types';
import type { TransactionProposal } from './types';

vi.mock('i18next', () => ({
  default: {
    t: (_key: string, options?: { defaultValue?: string; seconds?: number }) =>
      options?.defaultValue?.replace('{{seconds}}', String(options.seconds)) ?? _key,
  },
}));

const ACCOUNT = { signer: {}, getRpc: () => ({}), getRpcSubscriptions: () => ({}) } as never;

function proposal(overrides: Partial<TransactionProposal> = {}): TransactionProposal {
  return {
    id: 'p-1',
    networkId: 'solana-mainnet',
    transaction: 'AQ==',
    expect: { allowedPrograms: [] },
    display: { title: 'Memo Review', rows: [], pendingTitle: 'Sending memo' },
    ...overrides,
  };
}

function setup({
  account = ACCOUNT,
  signProposal = vi.fn(async () => ({ signature: 'sig-1' })),
}: { account?: never | null; signProposal?: ReturnType<typeof vi.fn> } = {}) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <SignatureRequestProvider account={account} signProposal={signProposal as never}>
      {children}
    </SignatureRequestProvider>
  );
  const view = renderHook(
    () => ({ ctx: useSignatureRequestContext(), host: useSignatureRequestHost() }),
    { wrapper }
  );
  return { view, signProposal };
}

describe('SignatureRequestProvider', () => {
  it('parks the proposal, signs on confirm and shows the receipt before resolving', async () => {
    const { view, signProposal } = setup();
    let result: Promise<{ signature: string }> | undefined;
    let resolved = false;

    act(() => {
      result = view.result.current.ctx.requestSignature(proposal());
      void result?.then(() => {
        resolved = true;
      });
    });
    expect(view.result.current.ctx.pending?.proposal.id).toBe('p-1');
    expect(view.result.current.ctx.pending?.phase).toBe('review');

    await act(async () => {
      await view.result.current.host.confirmOrRefresh();
    });

    // Signed, but the Powerup hears nothing yet: the window is on the receipt.
    expect(signProposal).toHaveBeenCalledWith(ACCOUNT, expect.objectContaining({ id: 'p-1' }));
    expect(view.result.current.ctx.pending).toBeNull();
    expect(view.result.current.ctx.receipt).toEqual({
      proposal: expect.objectContaining({ id: 'p-1' }),
      signature: 'sig-1',
    });
    expect(resolved).toBe(false);

    await act(async () => {
      view.result.current.host.dismissReceipt();
    });

    await expect(result).resolves.toEqual({ signature: 'sig-1' });
    expect(view.result.current.ctx.receipt).toBeNull();
  });

  it('reports the signed transaction in the pending banner as confirmed, when the receipt shows', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const getOutcomes = vi.fn(async () => ({}));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <PendingTransactionsProvider getOutcomes={getOutcomes} pollIntervalMs={10_000}>
          <SignatureRequestProvider
            account={ACCOUNT}
            signProposal={vi.fn(async () => ({ signature: 'sig-1' })) as never}
          >
            {children}
          </SignatureRequestProvider>
        </PendingTransactionsProvider>
      </QueryClientProvider>
    );
    const view = renderHook(
      () => ({ ctx: useSignatureRequestContext(), pending: usePendingTransactions() }),
      { wrapper }
    );

    act(() => {
      void view.result.current.ctx.requestSignature(
        proposal({ pending: { kind: 'send', summary: '1 SOL → 200 USDC' } })
      );
    });
    await act(async () => {
      await view.result.current.ctx.confirm();
    });

    expect(view.result.current.ctx.receipt?.signature).toBe('sig-1');
    expect(view.result.current.pending.pendingTransactions).toEqual([
      expect.objectContaining({
        signature: 'sig-1',
        kind: 'send',
        networkId: 'solana-mainnet',
        summary: '1 SOL → 200 USDC',
        status: 'confirmed',
      }),
    ]);
    // Already a verdict: nothing left for the poller to ask.
    expect(getOutcomes).not.toHaveBeenCalled();
  });

  it('ignores a cancel once the transaction is signed and the receipt is up', async () => {
    const { view } = setup();
    let result: Promise<{ signature: string }> | undefined;

    act(() => {
      result = view.result.current.ctx.requestSignature(proposal());
    });
    await act(async () => {
      await view.result.current.ctx.confirm();
    });
    act(() => view.result.current.ctx.cancel());
    expect(view.result.current.ctx.receipt?.signature).toBe('sig-1');

    act(() => view.result.current.ctx.dismissReceipt());
    await expect(result).resolves.toEqual({ signature: 'sig-1' });
  });

  it('rejects with the cancellation error and clears the request on cancel', async () => {
    const { view, signProposal } = setup();
    let outcome: Promise<unknown> | undefined;

    act(() => {
      outcome = view.result.current.ctx.requestSignature(proposal()).catch((error) => error);
    });
    act(() => {
      view.result.current.host.cancel();
    });

    await expect(outcome).resolves.toBeInstanceOf(SignatureRequestCancelledError);
    expect(signProposal).not.toHaveBeenCalled();
    expect(view.result.current.ctx.pending).toBeNull();
  });

  it('keeps the request parked with the error when signing fails, so the user can retry', async () => {
    const signProposal = vi
      .fn()
      .mockRejectedValueOnce(new Error('transaction.errors.networkBusy'))
      .mockResolvedValueOnce({ signature: 'sig-2' });
    const { view } = setup({ signProposal });
    let result: Promise<{ signature: string }> | undefined;

    act(() => {
      result = view.result.current.ctx.requestSignature(proposal());
    });
    await act(async () => {
      await view.result.current.ctx.confirm();
    });
    expect(view.result.current.ctx.pending?.error).toBe('transaction.errors.networkBusy');
    expect(view.result.current.ctx.pending?.phase).toBe('review');

    await act(async () => {
      await view.result.current.ctx.confirm();
    });
    act(() => view.result.current.ctx.dismissReceipt());
    await expect(result).resolves.toEqual({ signature: 'sig-2' });
  });

  it('refuses a second request while one is parked', async () => {
    const { view } = setup();
    act(() => {
      void view.result.current.ctx.requestSignature(proposal()).catch(() => undefined);
    });
    await expect(view.result.current.ctx.requestSignature(proposal({ id: 'p-2' }))).rejects.toThrow(
      'transaction.errors.confirmationBusy'
    );
    act(() => view.result.current.ctx.cancel());
  });

  it('rejects when there is no signing account', async () => {
    const { view } = setup({ account: null });
    let outcome: Promise<unknown> | undefined;
    act(() => {
      outcome = view.result.current.ctx.requestSignature(proposal()).catch((error) => error);
    });
    await act(async () => {
      await view.result.current.ctx.confirm();
    });
    await expect(outcome).resolves.toBeInstanceOf(NoSigningAccountError);
  });

  describe('onOutcome — how each signing attempt ended, for the Powerup to report', () => {
    it('hears true once the transaction is signed, while the receipt is still up', async () => {
      const onOutcome = vi.fn();
      const { view } = setup();
      let result: Promise<{ signature: string }> | undefined;

      act(() => {
        result = view.result.current.ctx.requestSignature(proposal({ onOutcome }));
      });
      await act(async () => {
        await view.result.current.ctx.confirm();
      });

      expect(onOutcome.mock.calls).toEqual([[true]]);
      expect(view.result.current.ctx.receipt?.signature).toBe('sig-1');

      act(() => view.result.current.ctx.dismissReceipt());
      await expect(result).resolves.toEqual({ signature: 'sig-1' });
      expect(onOutcome.mock.calls).toEqual([[true]]);
    });

    it('hears false once per failed attempt, then true for the retry that lands', async () => {
      const onOutcome = vi.fn();
      const signProposal = vi
        .fn()
        .mockRejectedValueOnce(new Error('transaction.errors.networkBusy'))
        .mockRejectedValueOnce(new Error('transaction.errors.networkBusy'))
        .mockResolvedValueOnce({ signature: 'sig-3' });
      const { view } = setup({ signProposal });

      act(() => {
        void view.result.current.ctx.requestSignature(proposal({ onOutcome }));
      });
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await act(async () => {
          await view.result.current.ctx.confirm();
        });
      }

      expect(onOutcome.mock.calls).toEqual([[false], [false], [true]]);
      act(() => view.result.current.ctx.dismissReceipt());
    });

    it('hears nothing when the user backs out, or when no account can sign', async () => {
      const onOutcome = vi.fn();
      const cancelled = setup();
      act(() => {
        void cancelled.view.result.current.ctx
          .requestSignature(proposal({ onOutcome }))
          .catch(() => undefined);
      });
      act(() => cancelled.view.result.current.ctx.cancel());

      const unsigned = setup({ account: null });
      act(() => {
        void unsigned.view.result.current.ctx
          .requestSignature(proposal({ onOutcome }))
          .catch(() => undefined);
      });
      await act(async () => {
        await unsigned.view.result.current.ctx.confirm();
      });

      expect(onOutcome).not.toHaveBeenCalled();
    });

    it('still shows the receipt when the callback throws on a signed transaction', async () => {
      const onOutcome = vi.fn(() => {
        throw new Error('analytics broke');
      });
      const { view } = setup();
      let result: Promise<{ signature: string }> | undefined;

      act(() => {
        result = view.result.current.ctx.requestSignature(proposal({ onOutcome }));
      });
      await act(async () => {
        await view.result.current.ctx.confirm();
      });

      expect(onOutcome).toHaveBeenCalledWith(true);
      expect(view.result.current.ctx.pending).toBeNull();
      expect(view.result.current.ctx.receipt?.signature).toBe('sig-1');
      act(() => view.result.current.ctx.dismissReceipt());
      await expect(result).resolves.toEqual({ signature: 'sig-1' });
    });

    it('still shows the signing error when the callback throws on a failure', async () => {
      const onOutcome = vi.fn(() => {
        throw new Error('analytics broke');
      });
      const signProposal = vi.fn().mockRejectedValue(new Error('transaction.errors.networkBusy'));
      const { view } = setup({ signProposal });

      act(() => {
        void view.result.current.ctx
          .requestSignature(proposal({ onOutcome }))
          .catch(() => undefined);
      });
      await act(async () => {
        await view.result.current.ctx.confirm();
      });

      expect(onOutcome).toHaveBeenCalledWith(false);
      expect(view.result.current.ctx.pending?.error).toBe('transaction.errors.networkBusy');
      expect(view.result.current.ctx.pending?.phase).toBe('review');
      expect(view.result.current.ctx.receipt).toBeNull();
      act(() => view.result.current.ctx.cancel());
    });

    it('hears nothing when the outcome is unknown, since it may have landed', async () => {
      const onOutcome = vi.fn();
      const signProposal = vi
        .fn()
        .mockRejectedValue(new SolanaOutcomeUnknownError('sig-maybe' as never));
      const { view } = setup({ signProposal });

      act(() => {
        void view.result.current.ctx
          .requestSignature(proposal({ onOutcome }))
          .catch(() => undefined);
      });
      await act(async () => {
        await view.result.current.ctx.confirm();
      });
      act(() => view.result.current.ctx.cancel());

      expect(onOutcome).not.toHaveBeenCalled();
    });
  });

  it('never signs again after an unknown outcome: it only closes', async () => {
    const signProposal = vi
      .fn()
      .mockRejectedValue(new SolanaOutcomeUnknownError('sig-maybe' as never));
    const { view } = setup({ signProposal });
    let outcome: Promise<unknown> | undefined;

    act(() => {
      outcome = view.result.current.ctx.requestSignature(proposal()).catch((error) => error);
    });
    await act(async () => {
      await view.result.current.host.confirmOrRefresh();
    });

    expect(view.result.current.ctx.pending?.error).toBe('transaction.errors.broadcastUnknown');
    expect(view.result.current.host.confirmLabel).toBe('Close');

    await act(async () => {
      await view.result.current.host.confirmOrRefresh();
    });

    expect(signProposal).toHaveBeenCalledTimes(1);
    expect(view.result.current.ctx.pending).toBeNull();
    // The Powerup learns it may have landed, not that the user backed out.
    await expect(outcome).resolves.toBeInstanceOf(SolanaOutcomeUnknownError);
  });

  it('refuses to sign again after an unknown outcome, even when confirm is called directly', async () => {
    const signProposal = vi
      .fn()
      .mockRejectedValue(new SolanaOutcomeUnknownError('sig-maybe' as never));
    const { view } = setup({ signProposal });

    act(() => {
      void view.result.current.ctx.requestSignature(proposal()).catch(() => undefined);
    });
    await act(async () => {
      await view.result.current.ctx.confirm();
    });
    await act(async () => {
      await view.result.current.ctx.confirm();
    });

    expect(signProposal).toHaveBeenCalledTimes(1);
    expect(view.result.current.ctx.pending?.error).toBe('transaction.errors.broadcastUnknown');
    act(() => view.result.current.ctx.cancel());
  });

  // The one Powerup that builds transactions today passes no `refresh`, so
  // this is the shipped path: the button relabelled itself and signed the old
  // bytes anyway, which made the press the user meant as "rebuild this" the
  // press that authorised it.
  it('dismisses an expired proposal it cannot rebuild, rather than signing it', async () => {
    const { view, signProposal } = setup();
    let outcome: Promise<unknown> | undefined;

    act(() => {
      outcome = view.result.current.ctx
        .requestSignature(proposal({ expiresAt: new Date(Date.now() - 1000).toISOString() }))
        .catch((error) => error);
    });
    await waitFor(() => expect(view.result.current.host.secondsLeft).toBe(0));
    expect(view.result.current.host.confirmLabel).toBe('Expired — Dismiss');

    await act(async () => {
      await view.result.current.host.confirmOrRefresh();
    });

    expect(signProposal).not.toHaveBeenCalled();
    await expect(outcome).resolves.toBeInstanceOf(Error);
    expect(view.result.current.ctx.pending).toBeNull();
  });

  it('rebuilds an expired proposal on confirm instead of signing stale bytes', async () => {
    const fresh = proposal({
      id: 'p-fresh',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    const refresh = vi.fn(async () => fresh);
    const { view, signProposal } = setup();

    act(() => {
      void view.result.current.ctx
        .requestSignature(
          proposal({ expiresAt: new Date(Date.now() - 1000).toISOString(), refresh })
        )
        .catch(() => undefined);
    });
    await waitFor(() => expect(view.result.current.host.secondsLeft).toBe(0));
    expect(view.result.current.host.confirmLabel).toBe('Refresh Quote');

    await act(async () => {
      await view.result.current.host.confirmOrRefresh();
    });

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(signProposal).not.toHaveBeenCalled();
    expect(view.result.current.ctx.pending?.proposal.id).toBe('p-fresh');
    expect(view.result.current.host.secondsLeft).toBeGreaterThan(0);
    act(() => view.result.current.ctx.cancel());
  });
});
