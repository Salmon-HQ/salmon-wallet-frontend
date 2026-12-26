import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY_CACHE_TTL } from './encryption';
import { updateLastActivity } from './session-activity';
import {
  getLastActivity,
  getStashItem,
  initStash,
  isSessionTimedOut,
  resetStash,
  setStashItem,
  STASH_KEYS,
} from '../storage';

const TIMEOUT_MS = 5 * 60 * 1000;

describe('updateLastActivity', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-12T12:00:00Z'));
    initStash('mobile');
  });

  afterEach(() => {
    resetStash();
    vi.useRealTimers();
  });

  it('stores the current timestamp', async () => {
    await updateLastActivity();
    expect(await getLastActivity()).toBe(Date.now());
    expect(await getStashItem<number>(STASH_KEYS.LAST_ACTIVITY)).toBe(Date.now());
  });

  // The derived key lives as long as the user keeps acting, and no longer:
  // the background re-arms the auto-lock whenever it is written, so only
  // activity may extend it — never a window opening.
  it('extends a cached key by the key lifetime', async () => {
    await setStashItem(STASH_KEYS.DERIVED_KEY, { key: 'k', salt: 's', expiresAt: 0 });
    await updateLastActivity();
    expect(await getStashItem<{ expiresAt: number }>(STASH_KEYS.DERIVED_KEY)).toMatchObject({
      key: 'k',
      expiresAt: Date.now() + KEY_CACHE_TTL,
    });
  });

  it('caches no key when there is none', async () => {
    await updateLastActivity();
    expect(await getStashItem(STASH_KEYS.DERIVED_KEY)).toBeUndefined();
  });

  it('refreshes the timeout window', async () => {
    await updateLastActivity();
    vi.advanceTimersByTime(TIMEOUT_MS + 1);
    expect(await isSessionTimedOut(TIMEOUT_MS)).toBe(true);

    await updateLastActivity();
    expect(await isSessionTimedOut(TIMEOUT_MS)).toBe(false);
  });
});
