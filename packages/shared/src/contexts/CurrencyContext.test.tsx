/**
 * @vitest-environment jsdom
 */

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';

vi.mock('../api/services/exchange-rates', async () => {
  const actual = await vi.importActual<typeof import('../api/services/exchange-rates')>(
    '../api/services/exchange-rates'
  );

  return { ...actual, getExchangeRates: vi.fn() };
});

import { getExchangeRates, FALLBACK_RATES } from '../api/services/exchange-rates';
import { CurrencyProvider, useCurrencyContext } from './CurrencyContext';
import { AccountsContext, type AccountsContextValue } from './AccountsContext';
import {
  initStorage,
  resetStorage,
  createLocalStorageAdapter,
  isStorageInitialized,
} from '../storage';
import type { ExchangeRates } from '../types/currency';

const mockGetExchangeRates = vi.mocked(getExchangeRates);

const REAL_RATES = {
  base: 'usd',
  timestamp: 1710000000,
  rates: { usd: 1, eur: 0.92 },
} as unknown as ExchangeRates;

/** Minimal AccountsContext stand-in — only `ready` and `locked` are read here. */
function accountsValue(ready: boolean, locked: boolean): AccountsContextValue {
  return [{ ready, locked }, {}] as unknown as AccountsContextValue;
}

/**
 * Renders the provider under an accounts state the caller can advance
 * between renders, mirroring the real boot sequence: not-ready (where
 * `locked` is still false), then locked, then unlocked.
 */
function setup(initial: { ready: boolean; locked: boolean }) {
  let state = initial;
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <AccountsContext.Provider value={accountsValue(state.ready, state.locked)}>
      <CurrencyProvider>{children}</CurrencyProvider>
    </AccountsContext.Provider>
  );
  Wrapper.displayName = 'CurrencyTestWrapper';
  const view = renderHook(() => useCurrencyContext(), { wrapper: Wrapper });

  return {
    ...view,
    advance: (next: { ready: boolean; locked: boolean }) => {
      state = next;
      view.rerender();
    },
  };
}

describe('CurrencyProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!isStorageInitialized()) {
      initStorage({ platform: 'extension', adapter: createLocalStorageAdapter() });
    }
  });

  afterEach(() => {
    resetStorage();
    // The chosen currency is persisted; one test's choice is not the next one's.
    localStorage.clear();
  });

  it('holds the rate fetch through boot and lock, and runs it on unlock', async () => {
    mockGetExchangeRates.mockResolvedValue(REAL_RATES);

    // Boot: accounts not ready yet, and `locked` is still false because the
    // vault has not been read. Nothing should leave the device here.
    const { result, advance } = setup({ ready: false, locked: false });
    expect(mockGetExchangeRates).not.toHaveBeenCalled();

    // Init finished and found an encrypted vault: the lock screen is up.
    advance({ ready: true, locked: true });
    expect(mockGetExchangeRates).not.toHaveBeenCalled();

    advance({ ready: true, locked: false });

    await waitFor(() => expect(result.current[0].rates).toEqual(REAL_RATES));
  });

  it('fetches exchange rates once the wallet is unlocked', async () => {
    mockGetExchangeRates.mockResolvedValue(REAL_RATES);

    const { result } = setup({ ready: true, locked: false });

    await waitFor(() => expect(result.current[0].rates).toEqual(REAL_RATES));
    expect(result.current[0].isFallback).toBe(false);
    expect(result.current[0].exchangeRate).toBe(1);
  });

  it('flags fallback rates so the UI can tell the user the amounts are not converted', async () => {
    mockGetExchangeRates.mockResolvedValue(FALLBACK_RATES);

    const { result } = setup({ ready: true, locked: false });
    await waitFor(() => expect(result.current[0].isLoading).toBe(false));
    // In US dollars the fallback changes nothing the user sees.
    expect(result.current[0].isFallback).toBe(false);

    await act(() => result.current[1].changeCurrency('eur'));

    expect(result.current[0].isFallback).toBe(true);
  });

  it('shows no figure while the first rates are on their way for a currency other than US dollars', async () => {
    let answer: (rates: ExchangeRates) => void = () => {};
    mockGetExchangeRates.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = setup({ ready: true, locked: false });

    expect(result.current[0].isPending).toBe(false);
    expect(result.current[1].formatValue(10)).toBe('$10.00');

    await act(() => result.current[1].changeCurrency('eur'));

    expect(result.current[0].isPending).toBe(true);
    expect(result.current[1].formatValue(10)).toBe('-');
    expect(result.current[1].formatChange(10)).toBeNull();

    await act(async () => answer(REAL_RATES));

    expect(result.current[0].isPending).toBe(false);
    expect(result.current[1].formatValue(10)).not.toBe('-');
    expect(result.current[1].formatValue(10)).not.toBe('$10.00');
  });

  it('keeps the rates it holds when a later refresh fails', async () => {
    // A refresh that cannot reach the backend answers the dollar-only
    // fallback. Rates a few minutes old are better than none: the user who
    // chose euros must keep seeing euros.
    mockGetExchangeRates.mockResolvedValue(REAL_RATES);
    const { result, advance } = setup({ ready: true, locked: false });
    await waitFor(() => expect(result.current[0].rates).toEqual(REAL_RATES));

    mockGetExchangeRates.mockResolvedValue(FALLBACK_RATES);
    advance({ ready: true, locked: true });
    advance({ ready: true, locked: false });
    await waitFor(() => expect(mockGetExchangeRates).toHaveBeenCalledTimes(2));
    await act(async () => {});

    expect(result.current[0].rates).toEqual(REAL_RATES);
    expect(result.current[0].isFallback).toBe(false);
  });

  it('shows US dollars, never a dollar figure under another symbol, when the chosen currency has no rate', async () => {
    // An older backend, or its long-term cache, rates only the original 15.
    mockGetExchangeRates.mockResolvedValue(REAL_RATES);
    const { result } = setup({ ready: true, locked: false });
    await waitFor(() => expect(result.current[0].rates).toEqual(REAL_RATES));

    await act(() => result.current[1].changeCurrency('czk'));

    expect(result.current[0].currency).toBe('czk');
    expect(result.current[0].isFallback).toBe(true);
    expect(result.current[1].formatValue(10)).toBe('$10.00');
    expect(result.current[1].convert(10)).toBe(10);
  });

  it('converts into the chosen currency when it has a rate', async () => {
    mockGetExchangeRates.mockResolvedValue({
      ...REAL_RATES,
      rates: { usd: 1, eur: 0.92, czk: 22 },
    } as unknown as ExchangeRates);
    const { result } = setup({ ready: true, locked: false });
    await waitFor(() => expect(result.current[0].rates).not.toBeNull());

    await act(() => result.current[1].changeCurrency('czk'));

    expect(result.current[0].isFallback).toBe(false);
    expect(result.current[1].formatValue(10)).toBe('220.00 Kč');
  });

  it('still surfaces an unexpected failure as a console error', async () => {
    // getExchangeRates handles network failures itself; anything that escapes
    // it is a real bug and must stay loud.
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockGetExchangeRates.mockRejectedValue(new Error('unexpected'));

    const { result } = setup({ ready: true, locked: false });

    await waitFor(() => expect(result.current[0].isLoading).toBe(false));
    expect(errorSpy).toHaveBeenCalledWith(
      '[CurrencyContext] Failed to fetch exchange rates:',
      expect.any(Error)
    );

    errorSpy.mockRestore();
  });
});
