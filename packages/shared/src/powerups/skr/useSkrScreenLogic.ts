/**
 * useSkrScreenLogic — the SKR tab on both twins (spec 040): reads the
 * position through the shared staking query and SKR's market data, and lays
 * them out with `skrView`; `skrBlocks` turns the result into the tab.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useCurrencyContext } from '../../contexts/CurrencyContext';
import { useCoinMarketData } from '../../hooks/useCoinMarketData';
import { useSkrStake } from '../../hooks/useStaking';
import type { PriceChartPeriod } from '../../types';
import { formatPercentage } from '../../utils/formatting';
import { PERIOD_TO_DAYS } from '../../utils/price-constants';
import type { SkrMarket, SkrScreenInput } from './skr-blocks';
import { skrView, type SkrView } from './skr-view';

export interface UseSkrScreenLogicParams {
  publicKey: string;
}

export interface UseSkrScreenLogicResult extends SkrScreenInput {
  view: SkrView | null;
  market: SkrMarket;
}

// CoinGecko lists SKR as `seeker`.
const SKR_COINGECKO_ID = 'seeker';
const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3';
const MINUTE_MS = 60_000;

export function useSkrScreenLogic({ publicKey }: UseSkrScreenLogicParams): UseSkrScreenLogicResult {
  const { t, i18n } = useTranslation();
  const [, { formatValue, formatPrice }] = useCurrencyContext();
  const [period, setPeriod] = useState<PriceChartPeriod>('1M');
  const [rewardsExpanded, setRewardsExpanded] = useState(false);
  const expandRewards = useCallback(() => setRewardsExpanded(true), []);
  const coin = useCoinMarketData({
    coinId: SKR_COINGECKO_ID,
    contractAddress: SKR_MINT,
    days: PERIOD_TO_DAYS[period],
  });
  const chartData = useMemo(() => coin.chartData ?? [], [coin.chartData]);
  const query = useSkrStake(publicKey);
  // The countdown to the next payout recomputes each minute, cleared on unmount.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => clearInterval(id);
  }, []);
  const view = useMemo(
    () =>
      query.data
        ? skrView(query.data, {
            t,
            formatValue,
            formatDate: (ms) => new Date(ms).toLocaleDateString(i18n.language),
            now,
            locale: i18n.language,
          })
        : null,
    [query.data, t, formatValue, i18n.language, now]
  );

  const market = useMemo((): SkrMarket => {
    const data = coin.coinInfo?.marketData;
    const first = chartData[0]?.price;
    const last = chartData[chartData.length - 1]?.price;
    const change = first && last !== undefined ? ((last - first) / first) * 100 : null;
    // The position's price when it has one, so the header and the staked
    // amounts never show two prices; the market's only until it arrives.
    const usd = query.data?.usdPrice ?? data?.currentPrice;
    return {
      ...(coin.coinInfo?.image ? { logo: coin.coinInfo.image } : {}),
      price: usd === undefined ? null : formatPrice(usd),
      change:
        change === null
          ? null
          : {
              label: `${formatPercentage(change, i18n.language)} · ${period}`,
              tone: change < 0 ? 'negative' : 'positive',
            },
      totalSupply: data?.totalSupply ?? null,
      circulatingSupply: data?.circulatingSupply ?? null,
    };
  }, [coin.coinInfo, query.data?.usdPrice, chartData, formatPrice, i18n.language, period]);

  const { refetch } = query;
  const refresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const state = view ? (view.empty ? 'empty' : 'ready') : query.isError ? 'error' : 'loading';
  return {
    state,
    view,
    market,
    refresh,
    stale: view !== null && query.isError,
    rewardsExpanded,
    expandRewards,
    chart: {
      data: chartData,
      selectedPeriod: period,
      onPeriodChange: setPeriod,
      loading: coin.chartLoading && chartData.length === 0,
      error: !!coin.error && chartData.length === 0,
    },
  };
}
