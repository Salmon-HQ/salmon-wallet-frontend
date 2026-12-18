/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SignatureRequestProvider, useSignatureRequestContext } from '../core';
import type { TransactionProposal } from '../core';
import { PendingTransactionsContext } from './PendingTransactionsContext';
import { PhraseBackupContext, type PhraseBackupValue } from './PhraseBackupContext';
import { WalletSignatureRequestProvider } from './WalletSignatureRequestProvider';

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

function contexts(backupPasses: () => boolean) {
  const requireBackup = vi.fn(async () => backupPasses());
  const trackPendingTransaction = vi.fn();
  const banner = {
    pendingTransactions: [],
    trackPendingTransaction,
    dismissPendingTransaction: vi.fn(),
  } as unknown as React.ContextType<typeof PendingTransactionsContext>;
  const Contexts = ({ children }: { children: React.ReactNode }) => (
    <PendingTransactionsContext.Provider value={banner}>
      <PhraseBackupContext.Provider value={{ requireBackup } as unknown as PhraseBackupValue}>
        {children}
      </PhraseBackupContext.Provider>
    </PendingTransactionsContext.Provider>
  );
  return { Contexts, requireBackup, trackPendingTransaction };
}

async function requestAndConfirm(view: { current: ReturnType<typeof useSignatureRequestContext> }) {
  act(() => {
    void view.current.requestSignature(PROPOSAL).catch(() => undefined);
  });
  await act(async () => {
    await view.current.confirm();
  });
}

describe('WalletSignatureRequestProvider', () => {
  it('hands the request the phrase check and the pending banner of the contexts above it', async () => {
    let confirmed = false;
    const { Contexts, requireBackup, trackPendingTransaction } = contexts(() => confirmed);
    const signProposal = vi.fn(async () => ({ signature: 'sig-1' }));
    const { result } = renderHook(() => useSignatureRequestContext(), {
      wrapper: ({ children }) => (
        <Contexts>
          <WalletSignatureRequestProvider account={ACCOUNT} signProposal={signProposal as never}>
            {children}
          </WalletSignatureRequestProvider>
        </Contexts>
      ),
    });

    await requestAndConfirm(result);
    expect(requireBackup).toHaveBeenCalledTimes(1);
    expect(signProposal).not.toHaveBeenCalled();

    confirmed = true;
    await act(async () => {
      await result.current.confirm();
    });
    expect(signProposal).toHaveBeenCalledTimes(1);
    expect(trackPendingTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ signature: 'sig-1', kind: 'send', status: 'confirmed' })
    );
  });

  it('leaves the bare provider with no phrase check due and no banner when it is given neither', async () => {
    const { Contexts, requireBackup, trackPendingTransaction } = contexts(() => false);
    const signProposal = vi.fn(async () => ({ signature: 'sig-1' }));
    const { result } = renderHook(() => useSignatureRequestContext(), {
      wrapper: ({ children }) => (
        <Contexts>
          <SignatureRequestProvider account={ACCOUNT} signProposal={signProposal as never}>
            {children}
          </SignatureRequestProvider>
        </Contexts>
      ),
    });

    await requestAndConfirm(result);
    expect(signProposal).toHaveBeenCalledTimes(1);
    expect(result.current.receipt?.signature).toBe('sig-1');
    expect(requireBackup).not.toHaveBeenCalled();
    expect(trackPendingTransaction).not.toHaveBeenCalled();
  });

  it('gives the bare provider the phrase check and the banner it is handed', async () => {
    const requireBackup = vi.fn(async () => true);
    const trackPendingTransaction = vi.fn();
    const signProposal = vi.fn(async () => ({ signature: 'sig-1' }));
    const { result } = renderHook(() => useSignatureRequestContext(), {
      wrapper: ({ children }) => (
        <SignatureRequestProvider
          account={ACCOUNT}
          signProposal={signProposal as never}
          requireBackup={requireBackup}
          pendingTransactions={{ trackPendingTransaction }}
        >
          {children}
        </SignatureRequestProvider>
      ),
    });

    await requestAndConfirm(result);
    expect(requireBackup).toHaveBeenCalledTimes(1);
    expect(trackPendingTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ signature: 'sig-1', status: 'confirmed' })
    );
  });
});
