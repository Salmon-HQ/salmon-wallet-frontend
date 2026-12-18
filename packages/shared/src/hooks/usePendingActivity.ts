/**
 * usePendingActivity — the one list the pending banner renders.
 *
 * `PendingTransactionsContext` keeps on-chain signatures alive in the
 * background after the user leaves the screen. This hook exists so every app
 * renders one component instead of composing that context three times.
 *
 * @module hooks/usePendingActivity
 */

import { useMemo } from 'react';
import { usePendingTransactionsOptional } from '../contexts/PendingTransactionsContext';
import type { PendingActivityItem, PendingActivityKind } from '../types/ui/pending-activity-banner';

export interface UsePendingActivityResult {
  items: PendingActivityItem[];
  dismiss: (id: string) => void;
}

export function usePendingActivity(): UsePendingActivityResult {
  const pendingTx = usePendingTransactionsOptional();

  const transactions = pendingTx?.pendingTransactions;
  const dismissPendingTransaction = pendingTx?.dismissPendingTransaction;

  return useMemo(() => {
    const items: PendingActivityItem[] = (transactions ?? []).map((tx) => ({
      id: tx.signature,
      kind: tx.kind as PendingActivityKind,
      status: tx.status,
      detail: tx.summary,
      dismissible: true,
    }));

    return {
      items,
      dismiss: (id: string) => dismissPendingTransaction?.(id),
    };
  }, [transactions, dismissPendingTransaction]);
}
