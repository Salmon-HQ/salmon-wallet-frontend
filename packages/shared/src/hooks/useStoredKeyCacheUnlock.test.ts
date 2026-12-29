/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

import type { DerivedKeyCache } from '../crypto';
import {
  createMemoryStash,
  initStashWithCustom,
  resetStash,
  setStashItem,
  STASH_KEYS,
} from '../storage';
import { withVaultWriteLock } from './useAccountsMutationHelpers';
import { useStoredKeyCacheUnlock } from './useStoredKeyCacheUnlock';

const cachedKey = (expiresAt: number): DerivedKeyCache => ({
  key: [1, 2, 3],
  salt: 'salt',
  iterations: 1,
  digest: 'sha256',
  expiresAt,
});

function mount(unlockWithCachedKey = vi.fn(async (_cache: DerivedKeyCache) => true)) {
  const actions = { unlockWithCachedKey };
  const view = renderHook(
    (props: { actions: typeof actions }) => useStoredKeyCacheUnlock(props.actions),
    {
      initialProps: { actions },
    }
  );
  return { ...view, actions, unlockWithCachedKey };
}

describe('useStoredKeyCacheUnlock', () => {
  beforeEach(() => {
    initStashWithCustom(createMemoryStash());
  });

  afterEach(() => {
    resetStash();
  });

  it('unlocks with the cached key when it is still valid, and answers what the unlock answers', async () => {
    const cache = cachedKey(Date.now() + 60_000);
    await setStashItem(STASH_KEYS.DERIVED_KEY, cache);
    const { result, unlockWithCachedKey } = mount(vi.fn(async () => false));

    await expect(result.current()).resolves.toBe(false);
    expect(unlockWithCachedKey).toHaveBeenCalledTimes(1);
    expect(unlockWithCachedKey).toHaveBeenCalledWith(cache);
  });

  it('answers false without unlocking when no key is cached', async () => {
    const { result, unlockWithCachedKey } = mount();

    await expect(result.current()).resolves.toBe(false);
    expect(unlockWithCachedKey).not.toHaveBeenCalled();
  });

  it('answers false without unlocking when the cached key has expired', async () => {
    await setStashItem(STASH_KEYS.DERIVED_KEY, cachedKey(Date.now() - 1));
    const { result, unlockWithCachedKey } = mount();

    await expect(result.current()).resolves.toBe(false);
    expect(unlockWithCachedKey).not.toHaveBeenCalled();
  });

  it('reads the key and unlocks inside one vault write turn', async () => {
    await setStashItem(STASH_KEYS.DERIVED_KEY, cachedKey(Date.now() + 60_000));
    let finishUnlock: () => void = () => {};
    const { result, unlockWithCachedKey } = mount(
      vi.fn(() => new Promise<boolean>((resolve) => (finishUnlock = () => resolve(true))))
    );
    let releaseHeld: () => void = () => {};
    const held = withVaultWriteLock(() => new Promise<void>((done) => (releaseHeld = done)));

    const unlocked = result.current();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(unlockWithCachedKey).not.toHaveBeenCalled();

    releaseHeld();
    await held;
    await vi.waitFor(() => expect(unlockWithCachedKey).toHaveBeenCalledTimes(1));
    let saved = false;
    const save = withVaultWriteLock(async () => {
      saved = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(saved).toBe(false);

    finishUnlock();
    await expect(unlocked).resolves.toBe(true);
    await save;
    expect(saved).toBe(true);
  });

  it('keeps one callback while the actions stay the same, and a new one when they change', () => {
    const { result, rerender, actions } = mount();
    const first = result.current;

    rerender({ actions });
    expect(result.current).toBe(first);

    rerender({ actions: { unlockWithCachedKey: actions.unlockWithCachedKey } });
    expect(result.current).not.toBe(first);
  });
});
