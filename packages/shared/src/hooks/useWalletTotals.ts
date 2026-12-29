/**
 * useWalletTotals — one fiat total per wallet, for a screen that lists them all.
 *
 * `useBalance` answers for the wallet the user is looking at; the wallets
 * screen has to answer for every wallet at once, and a hook cannot be called
 * in a loop. So this reads the **same** query key and the same fetcher through
 * `useQueries`: whatever `useBalance` and `usePrefetchBalances` have already
 * put in the cache is what this paints, and nothing is fetched twice.
 *
 * The total is the one for the network currently on screen, which is the same
 * number the home balance shows for the active wallet — one chain, one source
 * (DESIGN.md §Chain identity: every surface reads the chain from `networkId`).
 * Like Home's, it counts what the wallet has staked (`useStaking`'s reads);
 * a stake read that fails adds nothing, and a wallet has no total until its
 * stake reads have answered.
 */
import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';

import { queryKeys } from '../query';
import type { Account, NetworkId } from '../types';
import { getBlockchainFromNetworkId } from '../config';
import { isMainnetNetworkId, stakingSummary } from '../utils';
import { fetchBalanceForAccount } from './useBalance';
import { skrStakeQuery, stakeAccountsQuery, withStakes } from './useStaking';

const NO_LABELS = { sol: '', skr: '' };

export interface UseWalletTotalsParams {
  /** Every wallet to price. */
  accounts: Account[];
  /** The network the screen is reading. */
  networkId: NetworkId | undefined;
  /** Derivation index in use; keep it aligned with the active balance query. */
  pathIndex?: number;
  includeSpam?: boolean;
}

export interface UseWalletTotalsResult {
  /** Wallet id → fiat total, or `undefined` while it has no answer yet. */
  totals: Record<string, number | undefined>;
  /** True while a balance or staking read of any wallet is still out. */
  loading: boolean;
  /** The wallets whose staked amount came without a price, so their total leaves it out. */
  unpriced: string[];
  /** The wallets whose mainnet balance came without any price, so their total is unknown. */
  withoutPrices: string[];
}

/**
 * The aggregated total: the sum of the wallets the user has left included.
 *
 * A wallet with no answer yet counts as zero rather than as unknown — the card
 * shows a number that grows as the chains answer, which is what the home
 * balance does too. Pulled out of the screen so the arithmetic can be tested
 * without a renderer.
 */
export function sumIncludedTotals(
  walletIds: string[],
  excludedFromTotal: string[],
  totals: Record<string, number | undefined>
): number {
  return walletIds.reduce(
    (sum, id) => (excludedFromTotal.includes(id) ? sum : sum + (totals[id] ?? 0)),
    0
  );
}

export function useWalletTotals({
  accounts,
  networkId,
  pathIndex = 0,
  includeSpam = false,
}: UseWalletTotalsParams): UseWalletTotalsResult {
  const entries = useMemo(
    () =>
      accounts.map((account) => {
        const networkAccounts = networkId ? account.networksAccounts?.[networkId] : undefined;
        // A wallet derived from another seed's path sits at its derivation
        // index, so position 0 of its array is empty — `find` takes the one
        // address the wallet actually holds instead of reading the hole.
        const blockchainAccount = networkAccounts?.[pathIndex] ?? networkAccounts?.find(Boolean);
        const address = blockchainAccount?.getReceiveAddress?.();
        return { walletId: account.id, blockchainAccount, address };
      }),
    [accounts, networkId, pathIndex]
  );

  const results = useQueries({
    queries: entries.map(({ blockchainAccount, address }) => ({
      queryKey: queryKeys.balance({
        accountId: address ?? '',
        networkId: networkId ?? ('solana-mainnet' as NetworkId),
        includeSpam,
      }),
      queryFn: () => fetchBalanceForAccount(blockchainAccount!, networkId!, includeSpam),
      enabled: Boolean(blockchainAccount && address && networkId),
    })),
  });

  const onSolana = !!networkId && getBlockchainFromNetworkId(networkId) === 'solana';
  const stakes = useQueries({
    queries: entries.map(({ address }) =>
      stakeAccountsQuery(onSolana ? address : undefined, networkId)
    ),
  });
  const skr = useQueries({
    queries: entries.map(({ address }) =>
      skrStakeQuery(networkId === 'solana-mainnet' ? address : undefined)
    ),
  });

  // The query arrays are fresh every render; their identity is not a signal.
  const updated = [...results, ...stakes, ...skr]
    .map((r) => `${r.dataUpdatedAt}${r.isLoading}`)
    .join(',');

  return useMemo(() => {
    const totals: Record<string, number | undefined> = {};
    let loading = false;
    const unpriced: string[] = [];
    const withoutPrices: string[] = [];
    const onMainnet = !!networkId && isMainnetNetworkId(networkId);
    entries.forEach(({ walletId }, index) => {
      const result = results[index];
      const liquid = result?.data?.usdTotal;
      if (onMainnet && result?.data && liquid === undefined) withoutPrices.push(walletId);
      const summary = stakingSummary({
        stakes: stakes[index]?.data,
        skr: skr[index]?.data,
        labels: NO_LABELS,
      });
      if (summary.unpriced) unpriced.push(walletId);
      const stakesPending = !!(stakes[index]?.isLoading || skr[index]?.isLoading);
      totals[walletId] = withStakes(liquid, summary.stakedUsd, stakesPending);
      // `isLoading`, not `isPending`: a wallet with no address on this network
      // has a disabled query, which stays pending for good.
      if (result?.isLoading || stakesPending) loading = true;
    });
    return { totals, loading, unpriced, withoutPrices };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, updated, results.length]);
}
