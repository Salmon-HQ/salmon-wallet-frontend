/**
 * @vitest-environment jsdom
 *
 * The signature request inside the wallet: the phrase check decides whether a
 * press signs, and the pending banner hears what was signed.
 */
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSignatureRequestContext } from './SignatureRequestContext';
import { WalletSignatureRequestProvider as SignatureRequestProvider } from '../../contexts/WalletSignatureRequestProvider';
import { SolanaOutcomeUnknownError } from '../../blockchain/solana/confirm';
import {
  PendingTransactionsProvider,
  usePendingTransactions,
} from '../../contexts/PendingTransactionsContext';
import { PhraseBackupContext, type PhraseBackupValue } from '../../contexts/PhraseBackupContext';
import type { TransactionProposal } from './types';

vi.mock('i18next', () => ({
  default: {
    t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
  },
}));

const ACCOUNT = { address: 'acct' } as never;

const PROPOSAL: TransactionProposal = {
  id: 'p-1',
  networkId: 'solana-mainnet',
  transaction: 'AQ==',
  expect: { allowedPrograms: [] },
  display: { title: 'Swap Review', rows: [], pendingTitle: 'Swapping' },
  pending: { kind: 'send', summary: '1 SOL → 200 USDC' },
};

function setup(
  signProposal: ReturnType<typeof vi.fn>,
  backupPasses: () => boolean | Promise<boolean>,
  proposal: TransactionProposal = PROPOSAL
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const requireBackup = vi.fn(async () => backupPasses());
  const backup = { requireBackup } as unknown as PhraseBackupValue;
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <PendingTransactionsProvider getOutcomes={vi.fn(async () => ({}))} pollIntervalMs={60_000}>
        <PhraseBackupContext.Provider value={backup}>
          <SignatureRequestProvider account={ACCOUNT} signProposal={signProposal as never}>
            {children}
          </SignatureRequestProvider>
        </PhraseBackupContext.Provider>
      </PendingTransactionsProvider>
    </QueryClientProvider>
  );
  const view = renderHook(
    () => ({ ctx: useSignatureRequestContext(), banner: usePendingTransactions() }),
    { wrapper }
  );
  let settled = false;
  act(() => {
    void view.result.current.ctx.requestSignature(proposal).then(
      () => (settled = true),
      () => (settled = true)
    );
  });
  return { view, requireBackup, isSettled: () => settled };
}

describe('SignatureRequestProvider inside the wallet', () => {
  it('signs nothing while the phrase is unconfirmed, keeps the review, and signs once it is', async () => {
    let confirmed = false;
    const signProposal = vi.fn(async () => ({ signature: 'sig-1' }));
    const { view, requireBackup, isSettled } = setup(signProposal, () => confirmed);

    await act(async () => {
      await view.result.current.ctx.confirm();
    });

    expect(requireBackup).toHaveBeenCalledTimes(1);
    expect(signProposal).not.toHaveBeenCalled();
    expect(view.result.current.ctx.pending).toEqual({
      proposal: expect.objectContaining({ id: 'p-1' }),
      phase: 'review',
      error: null,
    });
    expect(view.result.current.ctx.receipt).toBeNull();
    expect(view.result.current.banner.pendingTransactions).toEqual([]);
    expect(isSettled()).toBe(false);

    confirmed = true;
    await act(async () => {
      await view.result.current.ctx.confirm();
    });

    expect(requireBackup).toHaveBeenCalledTimes(2);
    expect(signProposal).toHaveBeenCalledTimes(1);
    expect(view.result.current.ctx.receipt?.signature).toBe('sig-1');
    expect(view.result.current.banner.pendingTransactions).toEqual([
      expect.objectContaining({
        signature: 'sig-1',
        kind: 'send',
        networkId: 'solana-mainnet',
        summary: '1 SOL → 200 USDC',
        status: 'confirmed',
      }),
    ]);
  });

  it('signs nothing when the proposal expires during the phrase check, and keeps the review', async () => {
    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    const signProposal = vi.fn(async () => ({ signature: 'sig-1' }));
    const now = vi.spyOn(Date, 'now');
    const { view, isSettled } = setup(
      signProposal,
      () => {
        // The check outlasts the quote.
        now.mockReturnValue(Date.parse(expiresAt) + 1);
        return true;
      },
      { ...PROPOSAL, expiresAt }
    );

    await act(async () => {
      await view.result.current.ctx.confirm();
    });
    now.mockRestore();

    expect(signProposal).not.toHaveBeenCalled();
    expect(view.result.current.ctx.pending?.phase).toBe('review');
    expect(isSettled()).toBe(false);
  });

  it('reports a transaction whose outcome is unknown as still pending, under its signature', async () => {
    const signProposal = vi.fn(async () => {
      throw new SolanaOutcomeUnknownError('sig-maybe' as never);
    });
    const { view } = setup(signProposal, () => true);

    await act(async () => {
      await view.result.current.ctx.confirm();
    });

    expect(view.result.current.ctx.pending?.unresolved).toBe(true);
    expect(view.result.current.banner.pendingTransactions).toEqual([
      expect.objectContaining({
        signature: 'sig-maybe',
        kind: 'send',
        networkId: 'solana-mainnet',
        summary: '1 SOL → 200 USDC',
        status: 'pending',
      }),
    ]);
  });

  it('reports nothing when signing fails, and keeps the review with the error', async () => {
    const signProposal = vi.fn(async () => {
      throw new Error('boom');
    });
    const { view } = setup(signProposal, () => true);

    await act(async () => {
      await view.result.current.ctx.confirm();
    });

    expect(view.result.current.ctx.pending).toEqual({
      proposal: expect.objectContaining({ id: 'p-1' }),
      phase: 'review',
      error: 'boom',
    });
    expect(view.result.current.banner.pendingTransactions).toEqual([]);
  });
});
