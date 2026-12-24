/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';

import { useScanClassifier } from './useScanClassifier';

describe('useScanClassifier', () => {
  it('reads a payload for the chain it was given', () => {
    const address = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
    const { result, rerender } = renderHook(({ chain }) => useScanClassifier(chain), {
      initialProps: { chain: 'solana' as 'solana' | 'bitcoin' },
    });
    expect(result.current(address)).toEqual({ kind: 'valid', address, amount: undefined });

    rerender({ chain: 'bitcoin' });
    expect(result.current(address)).toEqual({ kind: 'wrongChain' });
  });
});
