/**
 * useTransactions Hook
 *
 * Fetches and manages transaction history for multi-chain wallet addresses.
 * Supports Solana, Bitcoin, and Ethereum networks.
 * Provides pagination, caching, and transforms API data to UI-friendly format.
 *
 * Internals are powered by @tanstack/react-query's `useInfiniteQuery` —
 * caching, dedupe, refetch-on-focus, and invalidation are handled by the
 * QueryClient mounted at the app root. The public return shape is preserved
 * for backwards compatibility.
 *
 * @example
 * ```tsx
 * const {
 *   transactions,
 *   loading,
 *   error,
 *   hasMore,
 *   loadMore,
 *   refresh,
 * } = useTransactions({
 *   address: walletAddress,
 *   networkId: 'solana-mainnet', // or 'bitcoin-mainnet', 'ethereum-mainnet', etc.
 *   account: activeBlockchainAccount,
 * });
 * ```
 */

import { useCallback, useEffect, useMemo } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { BlockchainAccount, NetworkId } from '../types/blockchain';
import type { Transaction, TransactionItem } from '../types/transaction';
import { isSolanaAccount, getBlockchainFromNetworkId } from '../utils/account';
import { transformSolanaTransaction, transformMultichainTransaction } from '../utils/transactions';
import { queryKeys } from '../query/keys';

/**
 * Options for the useTransactions hook
 */
export interface UseTransactionsParams {
  /** Wallet address to fetch transactions for */
  address: string | undefined;
  /** Network identifier (supports Solana, Bitcoin, and Ethereum networks) */
  networkId?: NetworkId;
  /** Initial page size */
  pageSize?: number;
  /** Whether to skip initial fetch */
  skip?: boolean;
  /** Blockchain account instance (used for DI-based transaction fetching) */
  account?: BlockchainAccount;
  /** Solana only: when `true`, asks the BE to skip the unverified-token transfer filter */
  includeSpam?: boolean;
}

/**
 * Return type for the useTransactions hook
 */
export interface UseTransactionsResult {
  /** Processed transactions */
  transactions: Transaction[];
  /** True only while there is nothing to show yet (no cached pages for this key). */
  loading: boolean;
  /**
   * True when this hook holds transaction pages for the current account+network —
   * cached or fresh. Render the rows whenever this is true; use `refreshing` for a
   * quiet in-flight affordance. Skeletons belong to `!hasData`, never to
   * `refreshing`.
   */
  hasData: boolean;
  /** Whether more data is being loaded */
  loadingMore: boolean;
  /** Whether a refresh is in progress */
  refreshing: boolean;
  /** Error message if fetch failed */
  error: string | null;
  /** Whether an error occurred */
  isError: boolean;
  /** Whether there are more transactions to load */
  hasMore: boolean;
  /** Load more transactions */
  loadMore: () => Promise<void>;
  /** Refresh all transactions */
  refresh: () => Promise<void>;
  /** Total number of transactions loaded */
  totalCount: number;
  /** Total number of items the BE dropped (unverified-token-only transfers) across loaded pages */
  hiddenCount: number;
}

// ============================================================================
// Constants
// ============================================================================

/** Default page size */
const DEFAULT_PAGE_SIZE = 20;

// ponytail: after this many pages without a row the hook stops and the screen
// shows its empty state; a "load older" control is the upgrade if wallets hit it.
const MAX_EMPTY_PAGES = 10;

/** Stale time (60s) — RQ default refetchOnWindowFocus only fires when stale */
const STALE_TIME_MS = 60 * 1000;

// ============================================================================
// Pure fetcher
// ============================================================================

interface TransactionPage {
  items: Transaction[];
  nextCursor: string | undefined;
  hidden: number;
}

interface FetchPageArgs {
  account: BlockchainAccount;
  networkId: NetworkId;
  pageParam: string | undefined;
  pageSize: number;
  includeSpam: boolean;
}

async function fetchTransactionsPage({
  account,
  networkId,
  pageParam,
  pageSize,
  includeSpam,
}: FetchPageArgs): Promise<TransactionPage> {
  const blockchain = getBlockchainFromNetworkId(networkId);

  if (isSolanaAccount(account)) {
    const response = await account.getRecentTransactions({
      nextPageToken: pageParam,
      pageSize,
      ...(includeSpam ? { includeSpam } : {}),
    });
    return {
      items: response.data.map(transformSolanaTransaction),
      nextCursor: response.pageToken,
      hidden: response.hidden ?? 0,
    };
  }

  const response = await account.getRecentTransactions({
    nextPageToken: pageParam,
    pageSize,
  });
  return {
    items: response.items.map((tx) =>
      transformMultichainTransaction(tx as unknown as TransactionItem, blockchain)
    ),
    nextCursor: response.nextPageToken,
    hidden: 0,
  };
}

// ============================================================================
// Hook Implementation
// ============================================================================

/**
 * Hook for fetching and managing transaction history
 *
 * @param options - Hook configuration options
 * @returns Transaction data and state
 */
export function useTransactions({
  address,
  networkId = 'solana-mainnet',
  pageSize = DEFAULT_PAGE_SIZE,
  skip = false,
  account,
  includeSpam = false,
}: UseTransactionsParams): UseTransactionsResult {
  const queryClient = useQueryClient();
  const enabled = !!address && !!account && !skip;

  // Use address as accountId for query key (matches existing call sites that
  // identify wallets by their public address).
  const queryKey = queryKeys.transactions({
    accountId: address ?? '',
    networkId,
    includeSpam,
  });

  const query = useInfiniteQuery<
    TransactionPage,
    Error,
    { pages: TransactionPage[]; pageParams: Array<string | undefined> },
    typeof queryKey,
    string | undefined
  >({
    queryKey,
    queryFn: ({ pageParam }) =>
      fetchTransactionsPage({
        account: account as BlockchainAccount,
        networkId,
        pageParam,
        pageSize,
        includeSpam,
      }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: STALE_TIME_MS,
    enabled,
  });

  const transactions = useMemo<Transaction[]>(() => {
    if (!query.data) return [];
    // Dedup by id across pages (preserves first occurrence order).
    const seen = new Set<string>();
    const out: Transaction[] = [];
    for (const page of query.data.pages) {
      for (const tx of page.items) {
        if (seen.has(tx.id)) continue;
        seen.add(tx.id);
        out.push(tx);
      }
    }
    return out;
  }, [query.data]);

  const hiddenCount = useMemo<number>(() => {
    if (!query.data) return 0;
    return query.data.pages.reduce((sum, page) => sum + page.hidden, 0);
  }, [query.data]);

  // The server filters a page after cutting it, so a page can come back with a
  // cursor and no rows. A list with no rows cannot ask for the next page, so
  // the hook walks on until it has one to show.
  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  const skippingEmptyPages =
    !!query.data &&
    query.data.pages.length < MAX_EMPTY_PAGES &&
    transactions.length === 0 &&
    hasNextPage &&
    !isError;
  useEffect(() => {
    if (skippingEmptyPages && !isFetching) void fetchNextPage();
    // The page count is a dependency because a fast answer can start and end
    // a fetch inside one render, leaving `isFetching` unchanged.
  }, [skippingEmptyPages, isFetching, fetchNextPage, query.data?.pages.length]);

  const loadMore = useCallback(async () => {
    if (!query.hasNextPage || query.isFetchingNextPage || query.isPending) return;
    await query.fetchNextPage();
  }, [query]);

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey });
  }, [queryClient, queryKey]);

  const errorMessage = query.error
    ? query.error instanceof Error
      ? query.error.message
      : 'Failed to fetch transactions'
    : null;

  const loading = (query.isPending && enabled) || skippingEmptyPages;
  const refreshing = query.isFetching && !query.isPending && !query.isFetchingNextPage;

  return {
    transactions,
    loading,
    hasData: query.data !== undefined,
    loadingMore: query.isFetchingNextPage,
    refreshing,
    error: errorMessage,
    isError: query.isError,
    hasMore: !!query.hasNextPage,
    loadMore,
    refresh,
    totalCount: transactions.length,
    hiddenCount,
  };
}
