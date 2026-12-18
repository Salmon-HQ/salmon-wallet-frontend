/**
 * useSendTransaction Hook
 *
 * Shared hook for multi-chain token transfers.
 * Delegates to the account's transfer() and estimateTransferFee() methods,
 * which internally route to the appropriate blockchain transfer service.
 *
 * Features:
 * - Multi-chain transfer execution
 * - Fee estimation
 * - Transaction status tracking
 * - Amount validation
 *
 * @example
 * ```tsx
 * const { estimateFee, sendTransaction, status, error, reset } = useSendTransaction({
 *   account: activeBlockchainAccount,
 *   blockchain: 'solana',
 * });
 *
 * const fee = await estimateFee({ token, recipientAddress, amount: 1.5 });
 * const result = await sendTransaction({ token, recipientAddress, amount: 1.5 });
 * ```
 */

import { useState, useCallback, useMemo, useRef } from 'react';

import type { BlockchainType } from '../config/blockchains';
import type { BlockchainAccount } from '../types/blockchain';
import type {
  SendTransactionParams,
  FeeEstimateResult,
  SendTransactionStatus,
} from '../types/send';
import { isSignableAccount } from '../utils/account';
import { useSettleUntilChanged } from '../query/invalidation';
import { usePendingTransactionsOptional } from '../contexts/PendingTransactionsContext';
import { trackEvent, trackFirstTime } from '../analytics';
import { STORAGE_KEYS } from '../storage';
import { describeTransactionError } from '../utils/transaction-errors';
import { SolanaOutcomeUnknownError } from '../blockchain/solana/confirm';

// ============================================================================
// Types
// ============================================================================

/**
 * Hook parameters
 */
export interface UseSendTransactionParams {
  /** The blockchain account instance */
  account: BlockchainAccount | undefined;
  /** Blockchain type for routing */
  blockchain: BlockchainType;
}

/**
 * Hook return type
 */
export interface UseSendTransactionResult {
  /** Estimate the fee for a transaction */
  estimateFee: (params: SendTransactionParams) => Promise<FeeEstimateResult | null>;
  /** Execute the transaction */
  sendTransaction: (params: SendTransactionParams) => Promise<{ txId: string }>;
  /** Current transaction status */
  status: SendTransactionStatus;
  /**
   * True while the post-success settlement is still waiting for the indexer to
   * reflect the new balance. A success screen can gate its "Done" CTA on this
   * so the user returns to a fresh balance instead of a stale one.
   */
  settling: boolean;
  /**
   * True when the last fee estimation attempt failed. Non-blocking — the send
   * flow continues — but lets the UI warn that the shown fee is unknown.
   * Cleared on the next successful estimate and by reset().
   */
  feeEstimateFailed: boolean;
  /** Error message if failed — a translation key. */
  error: string | null;
  /**
   * What actually came back, for the line under the message: the program and
   * its error number, the last program log, the node's words. `null` when the
   * message says it all.
   */
  errorDetail: string | null;
  /** Whether the hook is in an error state */
  isError: boolean;
  /** Reset the hook state */
  reset: () => void;
}

// ============================================================================
// Hook Implementation
// ============================================================================

export function useSendTransaction({
  account,
  blockchain: _blockchain,
}: UseSendTransactionParams): UseSendTransactionResult {
  const [status, setStatus] = useState<SendTransactionStatus>('idle');
  const [settling, setSettling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [feeEstimateFailed, setFeeEstimateFailed] = useState(false);
  const settleUntilChanged = useSettleUntilChanged();
  const pendingTransactions = usePendingTransactionsOptional();

  // Every write to `status`/`error` is stamped with the attempt that asked for
  // it, and a stale attempt's write is dropped.
  //
  // Without this, a fee estimate that resolves late reports `idle` over a send
  // that is already in the air — and the send UI derives everything from this
  // one string. On mobile, `status` decides whether the sheet is up, whether
  // the app chrome is stowed, and whether the wait is mounted, so a single
  // stale `idle` reassembles the whole screen mid-flight and then tears it
  // down again when the transfer finally resolves. That is not a rendering
  // glitch to paper over downstream: the screen was told the send had ended.
  //
  // The screens make this reachable rather than theoretical — the confirm step
  // estimates on mount and its Confirm button does not wait for the estimate,
  // so a slow RPC is all it takes.
  const attemptRef = useRef(0);
  const beginAttempt = useCallback(() => {
    attemptRef.current += 1;
    return attemptRef.current;
  }, []);
  const isCurrent = useCallback((attempt: number) => attemptRef.current === attempt, []);

  // A send whose outcome is unknown may have landed. Until the flow is reset
  // nothing may leave this hook again: not a second send, and not an estimate,
  // whose state writes would clear the failure and re-enable Confirm.
  const unresolvedRef = useRef(false);
  // The send being prepared or broadcast, if any. Set before the first await:
  // the status only moves after the backup and note checks, and until it
  // does Confirm is still enabled, so a second tap would sign its own
  // transaction and pay twice.
  const inFlightRef = useRef<Promise<{ txId: string }> | null>(null);

  const reset = useCallback(() => {
    unresolvedRef.current = false;
    beginAttempt();
    setStatus('idle');
    setSettling(false);
    setError(null);
    setErrorDetail(null);
    setFeeEstimateFailed(false);
  }, [beginAttempt]);

  // ---- Fee Estimation ----

  const estimateFee = useCallback(
    async (params: SendTransactionParams): Promise<FeeEstimateResult | null> => {
      if (!account) return null;
      // A watch-only account has no key to pay or sign with. Nothing should
      // route a send here, but this hook is the last thing before the chain.
      if (!isSignableAccount(account)) return null;
      if (unresolvedRef.current) return null;

      const attempt = beginAttempt();
      setStatus('estimating-fee');
      setError(null);
      setErrorDetail(null);
      setErrorDetail(null);

      try {
        const effectiveRecipientAddress =
          params.resolvedRecipientAddress ?? params.recipientAddress;

        const result = await account.estimateTransferFee(
          effectiveRecipientAddress,
          params.token.address,
          params.amount
        );

        // A newer estimate, or a send, started while this one was in flight.
        // The caller still gets its answer; the shared state belongs to
        // whatever is current.
        if (!isCurrent(attempt)) return result;

        setStatus('idle');
        setFeeEstimateFailed(false);
        return result;
      } catch (err) {
        console.error('[useSendTransaction] Fee estimation failed:', err);
        if (!isCurrent(attempt)) return null;

        setStatus('idle');
        // Don't treat fee estimation failure as a blocking error, but surface
        // it so the UI can warn that the shown fee is unknown.
        setFeeEstimateFailed(true);
        return null;
      }
    },
    [account, beginAttempt, isCurrent]
  );

  // ---- Transaction Execution ----

  const runSend = useCallback(
    async (params: SendTransactionParams): Promise<{ txId: string }> => {
      if (!account) {
        throw new Error('No account available');
      }
      if (!isSignableAccount(account)) {
        // The UI disables every path that reaches this, so arriving here means
        // one of them was missed. Refuse rather than trust the screen.
        setError('transaction.errors.watchOnlyAccount');
        setStatus('failed');
        throw new Error('transaction.errors.watchOnlyAccount');
      }
      if (unresolvedRef.current) throw new Error('transaction.errors.broadcastUnknown');

      const effectiveRecipientAddress = params.resolvedRecipientAddress ?? params.recipientAddress;

      // A Token-2022 account can require a note on every transfer it receives
      // (the MemoTransfer extension). Without one the token program refuses
      // the transfer. Preflight does catch that before anything is signed or
      // spent, but it leaves the user reading a failure for a condition the
      // chain would have told us up front — so ask first, and say why.
      // Checked here, beside the other preconditions, because the catch below
      // re-describes anything thrown from the send itself.
      if (!params.memo && 'requiresMemo' in account) {
        const memoRequired = await account
          .requiresMemo(effectiveRecipientAddress, params.token.address)
          .catch(() => false);
        if (memoRequired) {
          setError('transaction.errors.memoRequired');
          setStatus('failed');
          throw new Error('transaction.errors.memoRequired');
        }
      }

      // Claims the shared state for this send: any estimate still in flight is
      // now stale and its late write is dropped.
      beginAttempt();
      setStatus('creating');
      setError(null);
      setErrorDetail(null);
      setErrorDetail(null);

      try {
        setStatus('sending');

        const result = await account.transfer(
          effectiveRecipientAddress,
          params.token.address,
          params.amount,
          // Token metadata for Ethereum ERC20/NFT transfers; memo and references
          // for a Solana Pay request (other chains ignore them).
          {
            decimals: params.token.decimals,
            symbol: params.token.symbol,
            memo: params.memo,
            references: params.references,
            max: params.max,
            amountText: params.amountText,
          }
        );

        setStatus('success');
        // Anonymous funnel event: a transfer succeeded. Only a coarse chain
        // family — never the address, amount or token mint.
        trackEvent('send_completed', {
          chain: account.getNetworkId().split('-')[0] as 'solana' | 'bitcoin' | 'ethereum',
          success: true,
        });
        // First successful send is an activation milestone — reported once per install.
        void trackFirstTime('first_send_completed', STORAGE_KEYS.ANALYTICS_FIRST_SEND);
        // `transfer` resolved only once the chain confirmed the signature, so
        // the receipt can show now; the indexer settles in the background.
        // `settling` stays true until it reflects the new balance (or the
        // ceiling is hit), letting the wait dwell until the user can return to
        // a fresh balance.
        const accountId = account.getReceiveAddress();
        const networkId = account.getNetworkId();
        // The banner reports the transfer as done from this moment — the
        // chain already said so.
        pendingTransactions?.trackPendingTransaction({
          signature: String(result.txId),
          kind: 'send',
          networkId,
          accountId,
          submittedAt: Date.now(),
          summary: `${params.amount} ${params.token.symbol}`,
          status: 'confirmed',
        });
        setSettling(true);
        settleUntilChanged({
          accountId,
          networkId,
          kinds: ['balance', 'transactions'],
        })
          .catch((err) => {
            console.warn('[useSendTransaction] settleUntilChanged failed:', err);
          })
          .finally(() => {
            setSettling(false);
          });
        return result;
      } catch (err) {
        console.error('[useSendTransaction] Transaction failed:', err);
        // Anonymous funnel event: the transfer failed. This is what turns
        // `success` into a real completion-vs-failure rate instead of a
        // constant. Coarse chain family only — never the address, amount or
        // token mint. No `first_send_completed`: that milestone is success-only.
        // An unknown outcome reports nothing: it may have landed.
        if (!(err instanceof SolanaOutcomeUnknownError)) {
          trackEvent('send_completed', {
            chain: account.getNetworkId().split('-')[0] as 'solana' | 'bitcoin' | 'ethereum',
            success: false,
          });
        }
        if (err instanceof SolanaOutcomeUnknownError) {
          // It may have landed: the banner follows the signature until the
          // chain answers, and the failure surface offers no retry.
          unresolvedRef.current = true;
          pendingTransactions?.trackPendingTransaction({
            signature: String(err.signature),
            kind: 'send',
            networkId: account.getNetworkId(),
            accountId: account.getReceiveAddress(),
            submittedAt: Date.now(),
            summary: `${params.amount} ${params.token.symbol}`,
          });
        }
        const failure = describeTransactionError(err);
        // Bitcoin reports an unknown outcome under the same key, with no
        // signature to follow: the lock is what keeps a second send out.
        if (failure.key === 'transaction.errors.broadcastUnknown') unresolvedRef.current = true;
        setError(failure.key);
        setErrorDetail(failure.detail);
        setStatus('failed');
        throw err;
      }
    },
    [account, settleUntilChanged, pendingTransactions, beginAttempt]
  );

  const sendTransaction = useCallback(
    (params: SendTransactionParams): Promise<{ txId: string }> => {
      if (inFlightRef.current) return inFlightRef.current;
      const run = runSend(params);
      inFlightRef.current = run;
      const release = () => {
        if (inFlightRef.current === run) inFlightRef.current = null;
      };
      run.then(release, release);
      return run;
    },
    [runSend]
  );

  // Stable return identity: consumers hang effects off this object (and off
  // `reset`), so a fresh literal every render would re-trigger them each time.
  return useMemo(
    () => ({
      estimateFee,
      sendTransaction,
      status,
      settling,
      feeEstimateFailed,
      error,
      errorDetail,
      isError: error !== null,
      reset,
    }),
    [estimateFee, sendTransaction, status, settling, feeEstimateFailed, error, errorDetail, reset]
  );
}
