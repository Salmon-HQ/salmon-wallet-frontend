/**
 * useSolanaTransactionApproval
 *
 * Everything a dApp transaction-approval screen needs to describe a request:
 * the structural details (fee, instruction count, fee payer, blockhash) and the
 * effect preview (what the transaction would do to the approving account's
 * balances, previewed before signing).
 *
 * The two are separate queries on purpose. The structural details come back in
 * one RPC call; the preview needs a simulation plus two account reads and is
 * far slower, and a screen that waited for both would show nothing at all for
 * as long as the slower one takes.
 */

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  loadSolanaTransactionApprovalDetails,
  previewSolanaApprovalEffects,
  readSolanaBatch,
} from '../utils/dapp-approval';
import type { SolanaTransactionApprovalDetails } from '../utils/dapp-approval';
import { useTokenCatalog, verifiedSymbolsByMint } from './useTokenCatalog';
import type {
  BatchItemReading,
  EffectDetails,
  ResolveSymbolFn,
  TransactionEffects,
} from '../blockchain/solana';
import type { SolanaAccount } from '../blockchain/solana';
import type { DAppTransactionRequest } from '../types/dapp-approval';
import type { DAppBatchItem } from '../types/ui/dapp-approval';
import type { SolanaNetworkId } from '../types/blockchain';
import { formatBaseUnits } from '../utils/formatting';

export interface UseSolanaTransactionApprovalParams {
  account: SolanaAccount | null | undefined;
  request: DAppTransactionRequest | null | undefined;
  /** Ticker lookup for the mints in the preview. Unresolved mints render as addresses. */
  resolveSymbol?: ResolveSymbolFn;
}

export interface UseSolanaTransactionApprovalResult {
  details: SolanaTransactionApprovalDetails | null;
  /** The fee in SOL, ready to render, or `null` when it is not known yet. */
  feeSol: string | null;
  /**
   * The v1 priority fee in SOL, ready to render. Already inside `feeSol` —
   * `getFeeForMessage` prices the whole v1 config — so this is an "of which"
   * line. `null` for legacy/v0 messages and for v1 messages that set none;
   * either way there is no row to show.
   */
  priorityFeeSol: string | null;
  /**
   * One entry per transaction when the request carries more than one, in
   * signing order; `null` for a single transaction. `feeSol` is then the fee
   * of the whole batch.
   */
  batch: DAppBatchItem[] | null;
  /** Set when the transaction could not be decoded at all. Blocks approval. */
  parsingError: string | null;
  /** `null` only while the preview is still running. */
  effects: TransactionEffects | null;
  effectsLoading: boolean;
}

/**
 * Fills in the tickers a preview could not resolve on its own.
 *
 * Applied to the finished result rather than passed into the simulation, so a
 * token list that arrives after the preview still names the tokens — and a
 * token list that never arrives leaves the mint addresses in place instead of
 * holding the preview back.
 *
 * @param effects - The preview, or `null` while it is still running.
 * @param resolveSymbol - Ticker lookup. Unresolved mints keep `symbol: null`.
 */
export function applySymbols(
  effects: TransactionEffects | null,
  resolveSymbol: ResolveSymbolFn
): TransactionEffects | null {
  const name = <T extends EffectDetails>(details: T): T => ({
    ...details,
    tokens: details.tokens.map((token) =>
      token.symbol ? token : { ...token, symbol: resolveSymbol(token.mint) ?? null }
    ),
    approvals: details.approvals.map((grant) =>
      grant.symbol ? grant : { ...grant, symbol: resolveSymbol(grant.mint) ?? null }
    ),
  });

  if (effects?.kind === 'effects') return name(effects);
  if (effects?.kind === 'undetermined' && effects.known) {
    return { ...effects, known: name(effects.known) };
  }
  return effects;
}

/** The same tickers, for one transaction of a batch. */
function nameReading(
  reading: BatchItemReading | null | undefined,
  resolveSymbol: ResolveSymbolFn
): BatchItemReading | null {
  if (!reading) return null;
  if (reading.kind === 'simulated') {
    return { ...reading, effects: applySymbols(reading.effects, resolveSymbol)! };
  }
  return {
    ...reading,
    tokens: reading.tokens.map((token) => ({
      ...token,
      symbol: resolveSymbol(token.mint) ?? null,
    })),
  };
}

/** Lamports as a trimmed SOL string, or `null` when the amount is not known. */
function formatLamports(lamports: number | null | undefined): string | null {
  if (lamports == null) return null;
  return formatBaseUnits(BigInt(lamports), 9);
}

/** The message this request is about — the identity a preview is cached under. */
function requestFingerprint(request: DAppTransactionRequest | null | undefined): string {
  if (!request) return '';
  return request.method === 'signAllTransactions'
    ? (request.params?.messages ?? []).join(',')
    : (request.params?.message ?? '');
}

export function useSolanaTransactionApproval({
  account,
  request,
  resolveSymbol,
}: UseSolanaTransactionApprovalParams): UseSolanaTransactionApprovalResult {
  const fingerprint = requestFingerprint(request);
  const accountId = account?.getReceiveAddress() ?? '';
  const isEnabled = !!account && !!request && !!fingerprint;

  const details = useQuery({
    queryKey: ['dapp-approval-details', { accountId, fingerprint }],
    queryFn: () =>
      loadSolanaTransactionApprovalDetails(
        account as SolanaAccount,
        request as DAppTransactionRequest
      ),
    enabled: isEnabled,
    // A request is approved once. Retrying a decode that already failed only
    // delays telling the user the transaction is unreadable.
    retry: false,
    staleTime: Infinity,
  });

  const effects = useQuery({
    queryKey: ['dapp-approval-effects', { accountId, fingerprint }],
    queryFn: () =>
      previewSolanaApprovalEffects(
        account as SolanaAccount,
        request as DAppTransactionRequest,
        resolveSymbol ? { resolveSymbol } : {}
      ),
    enabled: isEnabled,
    // `previewSolanaApprovalEffects` reports its own failures as an
    // `undetermined` result rather than throwing, so a retry would only repeat
    // a call that already answered.
    retry: false,
    staleTime: Infinity,
  });

  const readings = useQuery({
    queryKey: ['dapp-approval-batch', { accountId, fingerprint }],
    queryFn: () => readSolanaBatch(account as SolanaAccount, request as DAppTransactionRequest),
    enabled: isEnabled && request?.method === 'signAllTransactions',
    retry: false,
    staleTime: Infinity,
  });

  // The verified-token catalogue: cached, shared, and free here.
  // A preview never waits for it, and never fails because of it.
  const { tokens } = useTokenCatalog({
    networkId: account?.network?.id as SolanaNetworkId | undefined,
    enabled: isEnabled,
  });

  const symbolOf = useMemo<ResolveSymbolFn>(() => {
    if (resolveSymbol) return resolveSymbol;
    const catalog = verifiedSymbolsByMint(tokens);
    return (mint) => catalog.get(mint);
  }, [resolveSymbol, tokens]);
  const namedEffects = useMemo(
    () => applySymbols(effects.data ?? null, symbolOf),
    [effects.data, symbolOf]
  );

  const feeSol = useMemo(
    () => formatLamports(details.data?.feeLamports),
    [details.data?.feeLamports]
  );
  const priorityFeeLamports = details.data?.transactionConfig?.priorityFeeLamports;
  const priorityFeeSol = useMemo(
    () => formatLamports(priorityFeeLamports == null ? null : Number(priorityFeeLamports)),
    [priorityFeeLamports]
  );

  const transactions = details.data?.transactions;
  const batch = useMemo(
    () =>
      transactions && transactions.length > 1
        ? transactions.map(({ instructionCount, feeLamports }, index) => ({
            instructionCount,
            feeSol: formatLamports(feeLamports),
            reading: nameReading(readings.data?.[index], symbolOf),
          }))
        : null,
    [transactions, readings.data, symbolOf]
  );

  return {
    details: details.data ?? null,
    feeSol,
    priorityFeeSol,
    batch,
    // A request with no message has nothing to preview and nothing loading;
    // left alone, the screens would read that as "still simulating".
    parsingError:
      details.isError || (!!account && !!request && !fingerprint)
        ? 'Failed to decode transaction'
        : null,
    effects: namedEffects,
    effectsLoading: isEnabled && effects.isPending,
  };
}
