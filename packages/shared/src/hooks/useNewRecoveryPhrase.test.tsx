/**
 * @vitest-environment jsdom
 */
import { StrictMode, createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { validateMnemonic } from '../crypto';
import { useNewRecoveryPhrase } from './useNewRecoveryPhrase';

describe('useNewRecoveryPhrase', () => {
  it('gives a valid twelve-word phrase', () => {
    const { result } = renderHook(() => useNewRecoveryPhrase());

    expect(result.current.split(' ')).toHaveLength(12);
    expect(validateMnemonic(result.current)).toBe(true);
  });

  it('keeps the same phrase across renders', () => {
    const { result, rerender } = renderHook(() => useNewRecoveryPhrase());
    const first = result.current;

    rerender();
    rerender();

    expect(result.current).toBe(first);
  });

  it('keeps the same phrase across renders under StrictMode', () => {
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(StrictMode, null, children);
    const { result, rerender } = renderHook(() => useNewRecoveryPhrase(), { wrapper });
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });

  it('gives a new phrase on each mount', () => {
    const first = renderHook(() => useNewRecoveryPhrase());
    const second = renderHook(() => useNewRecoveryPhrase());

    expect(second.result.current).not.toBe(first.result.current);
  });
});
