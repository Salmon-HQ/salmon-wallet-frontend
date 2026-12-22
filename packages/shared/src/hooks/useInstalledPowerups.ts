/**
 * useInstalledPowerups — which Powerups this device has installed.
 *
 * Installation is per device and persisted (nothing about it is on-chain or
 * on the account): the catalogue installs, the Home tab row and the tab-order
 * sheet read, and uninstalling takes the tab away again. Nothing is installed
 * out of the box.
 *
 * It lives in `hooks/`, not under `powerups/`, because it touches storage and
 * the Powerups boundary forbids that (spec 027 §2). Two surfaces read it at
 * once on the same screen — Home's tab row and the catalogue sheet floating
 * over it — so the state is a module-level store with subscribers rather than
 * a `useState` per caller, which would let the sheet install a Powerup the
 * row behind it never hears about.
 *
 * @module hooks/useInstalledPowerups
 */

import { useCallback, useSyncExternalStore } from 'react';

import { trackEvent } from '../analytics';
import { STORAGE_KEYS } from '../storage';

import { createPersistedStore } from '../utils/persisted-store';

const EMPTY: readonly string[] = [];

const store = createPersistedStore<readonly string[]>({
  key: STORAGE_KEYS.INSTALLED_POWERUPS,
  label: 'useInstalledPowerups',
  empty: EMPTY,
  isValid: (stored): stored is readonly string[] =>
    Array.isArray(stored) && stored.every((id) => typeof id === 'string'),
});

export const resetInstalledPowerupsForTest = store.resetForTest;

export interface UseInstalledPowerupsResult {
  /** The installed ids, in the order they were installed. */
  installed: readonly string[];
  /** The list has been read from storage: what `installed` says is what this device has. */
  hydrated: boolean;
  isInstalled: (id: string) => boolean;
  /** The last install or removal could not be saved: it is gone after a restart. */
  saveFailed: boolean;
  install: (id: string) => void;
  uninstall: (id: string) => void;
}

export function useInstalledPowerups(): UseInstalledPowerupsResult {
  const ids = useSyncExternalStore(store.subscribe, store.getValue, () => EMPTY);
  const isHydrated = useSyncExternalStore(store.subscribe, store.isSettled, () => false);
  const saveFailed = useSyncExternalStore(store.subscribe, store.isSaveFailed, () => false);

  const isInstalled = useCallback((id: string) => ids.includes(id), [ids]);
  // Both read the store, not the render, so they never go stale and never
  // need to change identity.
  const install = useCallback((id: string) => {
    if (store.getValue().includes(id)) return;
    // Reported once it is saved: an install lost at the next start is not one.
    void store
      .update((list) => (list.includes(id) ? list : [...list, id]))
      .then((saved) => saved && trackEvent('powerup_installed', { powerup: id }));
  }, []);
  const uninstall = useCallback((id: string) => {
    if (!store.getValue().includes(id)) return;
    void store
      .update((list) => list.filter((entry) => entry !== id))
      .then((saved) => saved && trackEvent('powerup_uninstalled', { powerup: id }));
  }, []);

  return { installed: ids, hydrated: isHydrated, saveFailed, isInstalled, install, uninstall };
}
