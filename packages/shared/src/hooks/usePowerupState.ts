/**
 * usePowerupState — a Powerup's own persisted state, on this device.
 *
 * The Powerups boundary forbids `storage` under `powerups/**` (spec 027 §2),
 * and a Powerup that holds something the user returns to — a list of payment
 * requests, a position — still has to keep it somewhere. This is the one seam:
 * one storage key holds a record keyed by Powerup id, and each Powerup reads
 * and writes its own slice through this hook, never the key.
 *
 * Same store as `useInstalledPowerups` (`utils/persisted-store`): the same slice is
 * read by more than one mounted surface (a list and the sheet open over it),
 * and a `useState` per caller would let one write what the other never hears
 * about. The record is saved whole, and only once it has been read.
 *
 * @module hooks/usePowerupState
 */

import { useCallback, useSyncExternalStore } from 'react';

import { STORAGE_KEYS } from '../storage';

import { createPersistedStore } from '../utils/persisted-store';

type PowerupStateRecord = Readonly<Record<string, unknown>>;

const EMPTY: PowerupStateRecord = Object.freeze({});

const store = createPersistedStore<PowerupStateRecord>({
  key: STORAGE_KEYS.POWERUP_STATE,
  label: 'usePowerupState',
  empty: EMPTY,
  isValid: (stored): stored is PowerupStateRecord =>
    typeof stored === 'object' && stored !== null && !Array.isArray(stored),
});

export const resetPowerupStateForTest = store.resetForTest;

export type PowerupStateUpdater<T> = T | ((previous: T) => T);

/**
 * The slice for `powerupId`, hydrated from storage, and a setter that takes a
 * value or a functional update. `initial` stands in until storage has been
 * read and whenever the slice was never written.
 */
export function usePowerupState<T>(
  powerupId: string,
  initial: T
): [T, (update: PowerupStateUpdater<T>) => void] {
  const current = useSyncExternalStore(store.subscribe, store.getValue, () => EMPTY);
  const slice = (powerupId in current ? current[powerupId] : initial) as T;

  const setSlice = useCallback(
    (update: PowerupStateUpdater<T>) => {
      void store.update((record) => {
        const previous = (powerupId in record ? record[powerupId] : initial) as T;
        const next = typeof update === 'function' ? (update as (p: T) => T)(previous) : update;
        return { ...record, [powerupId]: next };
      });
    },
    [powerupId, initial]
  );

  return [slice, setSlice];
}
