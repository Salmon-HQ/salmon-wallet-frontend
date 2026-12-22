/**
 * @vitest-environment jsdom
 */

import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestQueryClient, QueryWrapper } from '../test-utils/query-wrapper';

vi.mock('../api/services', () => ({
  getTokenList: vi.fn(),
}));

import { getTokenList } from '../api/services';
import { useTokenCatalog, verifiedSymbolsByMint } from './useTokenCatalog';

const mockGetTokenList = vi.mocked(getTokenList);

describe('useTokenCatalog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('fetches and maps token list', async () => {
    mockGetTokenList.mockResolvedValue([
      { address: 'A', symbol: 'A', name: 'A' } as any,
      { address: 'B', symbol: 'B', name: 'B' } as any,
    ]);

    const client = createTestQueryClient();
    const { result } = renderHook(() => useTokenCatalog({ networkId: 'solana-mainnet' }), {
      wrapper: ({ children }) => <QueryWrapper client={client}>{children}</QueryWrapper>,
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockGetTokenList).toHaveBeenCalledWith('solana-mainnet');
    expect(result.current.tokens).toHaveLength(2);
  });

  it('skips when networkId is undefined', () => {
    const client = createTestQueryClient();
    const { result } = renderHook(() => useTokenCatalog({ networkId: undefined }), {
      wrapper: ({ children }) => <QueryWrapper client={client}>{children}</QueryWrapper>,
    });
    expect(mockGetTokenList).not.toHaveBeenCalled();
    expect(result.current.tokens).toEqual([]);
    expect(result.current.loading).toBe(false);
  });

  it('names only verified entries: a community token can copy a known ticker', async () => {
    mockGetTokenList.mockResolvedValue([
      { address: 'real', symbol: 'USDC', name: 'USD Coin', tags: ['verified'] } as any,
      { address: 'copy', symbol: 'USDC', name: 'USD Coin', tags: ['community'] } as any,
      { address: 'bare', symbol: 'X', name: 'X' } as any,
    ]);

    const client = createTestQueryClient();
    const { result } = renderHook(() => useTokenCatalog({ networkId: 'solana-mainnet' }), {
      wrapper: ({ children }) => <QueryWrapper client={client}>{children}</QueryWrapper>,
    });

    await waitFor(() => expect(result.current.tokens).toHaveLength(3));
    expect([...verifiedSymbolsByMint(result.current.tokens)]).toEqual([['real', 'USDC']]);
  });
});
