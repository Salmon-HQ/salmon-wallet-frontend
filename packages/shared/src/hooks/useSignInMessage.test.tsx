/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { prepareSignInMessage } from '../blockchain';
import type { BlockchainAccount } from '../types';
import { useSignInMessage } from './useSignInMessage';

const ADDRESS = 'Address1111111111111111111111111111111111111';
const ORIGIN = 'https://dapp.example';
const INPUT = { statement: 'Sign in to Example' };

function solanaAccount(canSign: boolean): BlockchainAccount {
  return {
    getRpc: () => ({}),
    canSign,
    getReceiveAddress: () => ADDRESS,
  } as unknown as BlockchainAccount;
}

describe('useSignInMessage', () => {
  it('builds the message the signing path signs, from the request, the site and the account', () => {
    const { result } = renderHook(() => useSignInMessage(INPUT, ORIGIN, solanaAccount(true)));
    expect(result.current).toEqual(prepareSignInMessage(INPUT, ORIGIN, ADDRESS));
    expect(result.current?.message).toBe(
      `dapp.example wants you to sign in with your Solana account:\n${ADDRESS}\n\nSign in to Example`
    );
  });

  it('builds it from an empty request when the site sent no input', () => {
    const { result } = renderHook(() => useSignInMessage(undefined, ORIGIN, solanaAccount(true)));
    expect(result.current).toEqual(prepareSignInMessage({}, ORIGIN, ADDRESS));
  });

  it('builds nothing without an account, or for an account that cannot sign', () => {
    expect(renderHook(() => useSignInMessage(INPUT, ORIGIN, undefined)).result.current).toBeNull();
    expect(
      renderHook(() => useSignInMessage(INPUT, ORIGIN, solanaAccount(false))).result.current
    ).toBeNull();
  });

  it('builds nothing for a request the builder refuses', () => {
    const { result } = renderHook(() =>
      useSignInMessage({ statement: 'two\nlines' }, ORIGIN, solanaAccount(true))
    );
    expect(result.current).toBeNull();
  });

  it('keeps the same message across renders with the same request', () => {
    const account = solanaAccount(true);
    const { result, rerender } = renderHook(() => useSignInMessage(INPUT, ORIGIN, account));
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});
