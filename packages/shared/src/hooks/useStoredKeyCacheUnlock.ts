import { useCallback } from 'react';
import { isKeyCacheValid, type DerivedKeyCache } from '../crypto';
import { getStashItem, STASH_KEYS } from '../storage';
import { withVaultWriteLock } from './useAccountsMutationHelpers';
import type { UseAccountsActions } from './useAccounts';

/**
 * Re-reads the wallets through the key cached in the stash; false when no
 * valid key is cached or the unlock fails.
 *
 * Read inside a write turn of its own: a save holds the lock, and one landing
 * between the vault read and the list read would fail the reload and lock
 * the window. Nothing on this path takes the lock again.
 */
export function useStoredKeyCacheUnlock(
  actions: Pick<UseAccountsActions, 'unlockWithCachedKey'>
): () => Promise<boolean> {
  return useCallback(
    () =>
      withVaultWriteLock(async () => {
        const keyCache = await getStashItem<DerivedKeyCache>(STASH_KEYS.DERIVED_KEY);
        return isKeyCacheValid(keyCache) ? actions.unlockWithCachedKey(keyCache) : false;
      }),
    [actions]
  );
}
