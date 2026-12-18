/**
 * CurrencyContext - Shared state context for multi-currency display
 *
 * Manages the user's preferred display currency, exchange rates, and
 * provides pre-bound formatting functions so consumers don't need to
 * pass currency/rate on every call.
 *
 * Follows the same [state, actions] tuple pattern as AccountsContext.
 *
 * @module contexts/CurrencyContext
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react';

import {
  SUPPORTED_CURRENCIES,
  CURRENCY_MAP,
  DEFAULT_CURRENCY,
  type CurrencyCode,
  type CurrencyInfo,
  type ExchangeRates,
} from '../types/currency';
import { getExchangeRates, FALLBACK_RATES } from '../api/services/exchange-rates';
import { AccountsContext } from './AccountsContext';
import { getStorage, STORAGE_KEYS } from '../storage';
import {
  formatFiatValue,
  formatFiatPrice,
  formatFiatLarge,
  formatFiatChange,
  formatFiatPrecise,
  getCurrencySymbol,
} from '../utils/currency-formatting';

// ============================================================================
// Types
// ============================================================================

export interface CurrencyState {
  /** Current currency code (e.g. 'eur') */
  currency: CurrencyCode;
  /** Static info for the current currency */
  currencyInfo: CurrencyInfo;
  /** Exchange rate for the current currency (1 for usd) */
  exchangeRate: number;
  /** All exchange rates */
  rates: ExchangeRates | null;
  /** Whether rates are being loaded */
  isLoading: boolean;
  /**
   * True when amounts are not in the chosen currency: the user chose one other
   * than US dollars and the rates are the offline fallback, or they carry no
   * rate for it (an older backend). The
   * formatters then show US dollars with the dollar sign, never a dollar figure
   * under another currency's symbol.
   */
  isFallback: boolean;
  /**
   * True while the first rates are on their way for a user who chose a
   * currency other than US dollars: the formatters show no figure, since a
   * dollar one would be replaced a moment later.
   */
  isPending: boolean;
}

export interface CurrencyActions {
  /** Change the display currency (persists to storage) */
  changeCurrency: (code: CurrencyCode) => Promise<void>;
  /** Convert a USD amount to the current currency */
  convert: (usdAmount: number) => number;
  /** Format a USD amount as a fiat value with symbol (replaces showAmount) */
  formatValue: (usdAmount: number | null | undefined) => string;
  /** Format a USD amount as a token price: more digits below one unit */
  formatPrice: (usdAmount: number | null | undefined) => string;
  /** Format a USD amount as a large-number string (replaces formatUSD) */
  formatLarge: (usdAmount: number | null | undefined) => string;
  /** Format an absolute change with sign and symbol (replaces showAbsoluteChange) */
  formatChange: (usdAmount: number | null | undefined) => string | null;
  /** Format with high precision, no symbol (replaces formatUsdPrecise) */
  formatPrecise: (usdAmount: number | null | undefined, dec?: number) => string;
  /** Currency symbol for the current currency */
  symbol: string;
  /** Force refresh exchange rates */
  refreshRates: () => Promise<void>;
}

type CurrencyContextValue = [CurrencyState, CurrencyActions];

// ============================================================================
// Context
// ============================================================================

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

// ============================================================================
// Constants
// ============================================================================

const REFRESH_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes

// ============================================================================
// Provider
// ============================================================================

interface CurrencyProviderProps {
  children: ReactNode;
}

export function CurrencyProvider({ children }: CurrencyProviderProps) {
  const [currency, setCurrency] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  const [rates, setRates] = useState<ExchangeRates | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Rates are only worth fetching once the user can actually see amounts.
  // While the wallet is locked there is nothing to convert, and a wallet
  // should not make an outbound call before its owner has authenticated.
  // `locked` starts false and only flips once init has read the vault, so
  // `ready` has to gate too — otherwise the fetch races out the door during
  // that window, which is exactly the boot path that lands on the lock
  // screen. Read non-throwing: the provider stays usable without
  // AccountsProvider (tests, storybooks, standalone mounts).
  const accountsContext = useContext(AccountsContext);
  const accountsState = accountsContext?.[0];
  const shouldFetchRates = accountsState ? accountsState.ready && !accountsState.locked : true;

  // Derived values
  const chosenRate = rates?.rates?.[currency];
  // Without a rate for the chosen currency, every figure stays in US dollars.
  const shown: CurrencyCode = chosenRate === undefined ? 'usd' : currency;
  const exchangeRate = chosenRate ?? 1;
  const currencyInfo = CURRENCY_MAP[currency];
  const isFallback =
    currency !== 'usd' &&
    (rates === FALLBACK_RATES || (rates !== null && chosenRate === undefined));
  const isPending = currency !== 'usd' && rates === null && isLoading;

  // --------------------------------------------------
  // Load saved currency from storage
  // --------------------------------------------------
  useEffect(() => {
    (async () => {
      try {
        const storage = getStorage();
        const saved = await storage.getItem<string>(STORAGE_KEYS.CURRENCY);
        if (saved) {
          const normalized = saved.toLowerCase() as CurrencyCode;
          if (SUPPORTED_CURRENCIES.includes(normalized)) {
            setCurrency(normalized);
          }
        }
      } catch (error) {
        console.error('[CurrencyContext] Failed to load saved currency:', error);
      }
    })();
  }, []);

  // --------------------------------------------------
  // Fetch exchange rates on mount + interval
  // --------------------------------------------------
  const fetchRates = useCallback(async () => {
    try {
      const data = await getExchangeRates();
      // The fallback means this refresh failed; it replaces nothing real.
      setRates((held) => (data === FALLBACK_RATES && held ? held : data));
    } catch (error) {
      console.error('[CurrencyContext] Failed to fetch exchange rates:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!shouldFetchRates) {
      return;
    }

    fetchRates();

    const intervalId = setInterval(fetchRates, REFRESH_INTERVAL_MS);
    return () => {
      clearInterval(intervalId);
    };
  }, [fetchRates, shouldFetchRates]);

  // --------------------------------------------------
  // Actions
  // --------------------------------------------------
  const changeCurrency = useCallback(async (code: CurrencyCode) => {
    setCurrency(code);
    try {
      const storage = getStorage();
      await storage.setItem(STORAGE_KEYS.CURRENCY, code);
    } catch (error) {
      console.error('[CurrencyContext] Failed to persist currency:', error);
    }
  }, []);

  const convert = useCallback((usdAmount: number) => usdAmount * exchangeRate, [exchangeRate]);

  const formatValue = useCallback(
    (usdAmount: number | null | undefined) =>
      formatFiatValue(isPending ? null : usdAmount, shown, exchangeRate),
    [shown, exchangeRate, isPending]
  );

  const formatPrice = useCallback(
    (usdAmount: number | null | undefined) =>
      formatFiatPrice(isPending ? null : usdAmount, shown, exchangeRate),
    [shown, exchangeRate, isPending]
  );

  const formatLarge = useCallback(
    (usdAmount: number | null | undefined) =>
      formatFiatLarge(isPending ? null : usdAmount, shown, exchangeRate),
    [shown, exchangeRate, isPending]
  );

  const formatChange = useCallback(
    (usdAmount: number | null | undefined) =>
      formatFiatChange(isPending ? null : usdAmount, shown, exchangeRate),
    [shown, exchangeRate, isPending]
  );

  const formatPrecise = useCallback(
    (usdAmount: number | null | undefined, dec?: number) =>
      formatFiatPrecise(usdAmount, shown, exchangeRate, dec),
    [shown, exchangeRate]
  );

  const symbol = getCurrencySymbol(shown);

  const refreshRates = useCallback(async () => {
    setIsLoading(true);
    await fetchRates();
  }, [fetchRates]);

  // --------------------------------------------------
  // Memoized context value
  // --------------------------------------------------
  const value = useMemo<CurrencyContextValue>(
    () => [
      { currency, currencyInfo, exchangeRate, rates, isLoading, isFallback, isPending },
      {
        changeCurrency,
        convert,
        formatValue,
        formatPrice,
        formatLarge,
        formatChange,
        formatPrecise,
        symbol,
        refreshRates,
      },
    ],
    [
      currency,
      currencyInfo,
      exchangeRate,
      rates,
      isLoading,
      isFallback,
      isPending,
      changeCurrency,
      convert,
      formatValue,
      formatPrice,
      formatLarge,
      formatChange,
      formatPrecise,
      symbol,
      refreshRates,
    ]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

// ============================================================================
// Hook
// ============================================================================

/**
 * Access shared currency state and actions from context.
 *
 * @throws Error if used outside of CurrencyProvider
 *
 * @example
 * ```tsx
 * const [{ currency }, { formatValue, formatLarge }] = useCurrencyContext();
 * return <Text>{formatValue(usdPrice)}</Text>;
 * ```
 */
export function useCurrencyContext(): CurrencyContextValue {
  const context = useContext(CurrencyContext);

  if (!context) {
    throw new Error(
      'useCurrencyContext must be used within a CurrencyProvider. ' +
        'Make sure to wrap your app with <CurrencyProvider>.'
    );
  }

  return context;
}

// ============================================================================
// Exports
// ============================================================================

export { CurrencyContext };
export type { CurrencyContextValue, CurrencyProviderProps };
