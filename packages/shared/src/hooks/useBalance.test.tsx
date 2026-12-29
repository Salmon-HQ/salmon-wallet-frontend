/**
 * @vitest-environment jsdom
 *
 * Guards the three-way balance state described in PRODUCT.md under
 * "Failure modes are visible, not silent": "you have none" and "we couldn't
 * load this" must stay distinguishable, and a failure must never keep looking
 * like a load that is still going.
 */

import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';

vi.mock('../utils/account', () => ({
  isSolanaAccount: () => true,
  isBitcoinAccount: () => false,
  isEthereumAccount: () => false,
}));

vi.mock('../storage', () => ({
  getStorageItem: vi.fn().mockResolvedValue(null),
  setStorageItem: vi.fn().mockResolvedValue(undefined),
  STORAGE_KEYS: { HIDDEN_BALANCE: 'hidden_balance' },
}));

import { getBlockchainFromNetworkId } from '../config/blockchains';
import { useBalance } from './useBalance';
import { createTestQueryClient, QueryWrapper } from '../test-utils/query-wrapper';

function makeWrapper() {
  const client = createTestQueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryWrapper client={client}>{children}</QueryWrapper>
  );
  return { client, wrapper };
}

function makeAccount(getBalance: () => Promise<unknown>) {
  return {
    getReceiveAddress: () => 'wallet-1',
    getBalance,
  } as any;
}

const oneToken = {
  items: [
    {
      mint: 'mint-1',
      amount: '1000',
      decimals: 3,
      uiAmount: 1,
      symbol: 'TKN',
      name: 'Token',
    },
  ],
  usdTotal: 10,
  last24HoursChange: 0,
};

function renderBalance(getBalance: () => Promise<unknown>) {
  const { wrapper } = makeWrapper();
  return renderHook(
    () => useBalance({ account: makeAccount(getBalance), networkId: 'solana-mainnet' as any }),
    { wrapper }
  );
}

describe('useBalance state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reaches the error state when the first load fails with nothing cached', async () => {
    const { result } = renderBalance(() => Promise.reject(new Error('rpc down')));

    await waitFor(() => expect(result.current.state).toBe('error'));
    expect(result.current.hasData).toBe(false);
    expect(result.current.loading).toBe(false);
  });

  it('returns to the loading state while a retry after that failure is in flight', async () => {
    let settle: ((value: unknown) => void) | undefined;
    let attempt = 0;
    const getBalance = vi.fn(() => {
      attempt += 1;
      if (attempt === 1) return Promise.reject(new Error('rpc down'));
      return new Promise((resolve) => {
        settle = resolve;
      });
    });

    const { result } = renderBalance(getBalance as any);
    await waitFor(() => expect(result.current.state).toBe('error'));

    act(() => {
      void result.current.refresh();
    });

    await waitFor(() => expect(result.current.state).toBe('loading'));

    await act(async () => {
      settle?.(oneToken);
    });

    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(result.current.tokens).toHaveLength(1);
  });

  it('keeps the cached balance readable when a refetch fails', async () => {
    let attempt = 0;
    const getBalance = vi.fn(() => {
      attempt += 1;
      if (attempt === 1) return Promise.resolve(oneToken);
      return Promise.reject(new Error('rpc down'));
    });

    const { result } = renderBalance(getBalance as any);
    await waitFor(() => expect(result.current.state).toBe('ready'));

    await act(async () => {
      await result.current.refresh();
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.state).toBe('ready');
    expect(result.current.tokens).toHaveLength(1);
  });

  it('reads an empty wallet as ready and empty, never as an error', async () => {
    const { result } = renderBalance(() =>
      Promise.resolve({ items: [], usdTotal: 0, last24HoursChange: 0 })
    );

    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(result.current.tokens).toEqual([]);
    expect(result.current.isError).toBe(false);
  });
});

describe('useBalance off mainnet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const pricedToken = {
    items: [
      {
        mint: 'mint-1',
        amount: '1000',
        decimals: 3,
        uiAmount: 1,
        symbol: 'TKN',
        name: 'Token',
        price: 42,
        usdBalance: 42,
        priceChange24h: 3,
      },
    ],
    usdTotal: 42,
    last24HoursChange: 1,
  };

  function renderOn(networkId: string) {
    const { wrapper } = makeWrapper();
    return renderHook(
      () =>
        useBalance({
          account: makeAccount(() => Promise.resolve(pricedToken)),
          networkId: networkId as any,
        }),
      { wrapper }
    );
  }

  it('says the prices are missing only for a mainnet balance held without a total', async () => {
    // What the account answers when the API sent the balance without prices.
    const { price, usdBalance, priceChange24h, ...held } = pricedToken.items[0];
    const unpriced = { items: [held], usdTotal: 0, last24HoursChange: 0 };
    const on = (networkId: string, balance: object) => {
      const { wrapper } = makeWrapper();
      return renderHook(
        () =>
          useBalance({
            account: makeAccount(() => Promise.resolve(balance)),
            networkId: networkId as any,
          }),
        { wrapper }
      );
    };

    const mainnet = on('solana-mainnet', unpriced);
    await waitFor(() => expect(mainnet.result.current.state).toBe('ready'));
    expect(mainnet.result.current.usdTotal).toBeUndefined();
    expect(mainnet.result.current.pricesUnavailable).toBe(true);

    const priced = on('solana-mainnet', pricedToken);
    await waitFor(() => expect(priced.result.current.state).toBe('ready'));
    expect(priced.result.current.pricesUnavailable).toBe(false);

    const empty = on('solana-mainnet', { items: [], usdTotal: 0, last24HoursChange: 0 });
    await waitFor(() => expect(empty.result.current.state).toBe('ready'));
    expect(empty.result.current.usdTotal).toBe(0);
    expect(empty.result.current.pricesUnavailable).toBe(false);

    const devnet = on('solana-devnet', unpriced);
    await waitFor(() => expect(devnet.result.current.state).toBe('ready'));
    expect(devnet.result.current.pricesUnavailable).toBe(false);
  });

  it('shows no USD for a devnet token that is not the native coin', async () => {
    const { result } = renderOn('solana-devnet');

    await waitFor(() => expect(result.current.tokens).toHaveLength(1));
    expect(result.current.tokens[0].price).toBeUndefined();
    expect(result.current.tokens[0].usdBalance).toBeUndefined();
    expect(result.current.tokens[0].priceChange24h).toBeUndefined();
    expect(result.current.usdTotal).toBeUndefined();
    // The token itself is still there — only its price is unknown.
    expect(result.current.tokens[0].symbol).toBe('TKN');
  });

  // A test wallet reads like a real one: its native coin at the mainnet price,
  // the total in dollars and its 24h change. Other tokens stay unpriced.
  it('prices devnet SOL at the mainnet price, with the total and its 24h change', async () => {
    const nativeMint = getBlockchainFromNetworkId('solana-devnet' as any);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(
      () =>
        useBalance({
          account: makeAccount(() =>
            Promise.resolve({
              items: [
                {
                  ...pricedToken.items[0],
                  mint: nativeMint,
                  symbol: 'SOL',
                  usdBalance: 110,
                  priceChange24h: 10,
                },
                pricedToken.items[0],
              ],
              usdTotal: 152,
              last24HoursChange: 11,
            })
          ),
          networkId: 'solana-devnet' as any,
        }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.tokens).toHaveLength(2));
    expect(result.current.usdTotal).toBe(110);
    expect(result.current.changePercent).toBe(10);
    expect(result.current.changeAmount).toBeCloseTo(10);
    expect(result.current.tokens[1].usdBalance).toBeUndefined();
  });

  it('keeps the USD figures on mainnet', async () => {
    const { result } = renderOn('solana-mainnet');

    await waitFor(() => expect(result.current.tokens).toHaveLength(1));
    expect(result.current.tokens[0].usdBalance).toBe(42);
    expect(result.current.usdTotal).toBe(42);
  });
});
