/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { getStashItem, initStash, setStashItem, STASH_KEYS } from '../storage';
import { usePendingPhrase } from './usePendingPhrase';

// The BIP-39 test vector for all-zero entropy: public, and holds nothing.
const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

describe('usePendingPhrase', () => {
  beforeEach(() => initStash('mobile'));

  it('leaves the phrase in the stash under the pending key', async () => {
    const { result } = renderHook(() => usePendingPhrase());

    await result.current.stash(PHRASE);

    expect(await getStashItem(STASH_KEYS.PENDING_MNEMONIC)).toBe(PHRASE);
  });

  it('reads what the last step left, and nothing when it left nothing', async () => {
    const { result } = renderHook(() => usePendingPhrase());

    expect(await result.current.read()).toBeUndefined();
    await setStashItem(STASH_KEYS.PENDING_MNEMONIC, PHRASE);
    expect(await result.current.read()).toBe(PHRASE);
  });

  it('takes the phrase out and leaves every other key', async () => {
    await setStashItem(STASH_KEYS.PENDING_MNEMONIC, PHRASE);
    await setStashItem(STASH_KEYS.DERIVED_KEY, 'other');
    const { result } = renderHook(() => usePendingPhrase());

    await result.current.clear();

    expect(await getStashItem(STASH_KEYS.PENDING_MNEMONIC)).toBeUndefined();
    expect(await getStashItem(STASH_KEYS.DERIVED_KEY)).toBe('other');
  });

  it('returns the same functions on every render', () => {
    const { result, rerender } = renderHook(() => usePendingPhrase());
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
    expect(result.current.stash).toBe(first.stash);
  });
});
