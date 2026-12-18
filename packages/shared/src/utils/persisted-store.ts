/**
 * persisted-store — one stored value, shared by every surface that reads it.
 *
 * The store behind the hooks that keep something on this device and are read
 * by more than one mounted surface at once (`useInstalledPowerups`,
 * `usePowerupState`): a module-level value with subscribers, hydrated from
 * storage and written through.
 *
 * The rule it exists for: the value is saved whole, so it is only saved once
 * it has been read. A change made before the read lands, or after a read that
 * failed, is applied on top of what a new read finds; while storage still
 * cannot be read the change lasts for the session and nothing is saved, so
 * what is stored is never replaced by a value built from nothing.
 *
 * @module utils/persisted-store
 */

import { getStorage } from '../storage';

export interface PersistedStore<T> {
  /** `useSyncExternalStore` subscribe; the first subscriber starts the read. */
  subscribe: (listener: () => void) => () => void;
  getValue: () => T;
  /** A read has finished, well or badly: `getValue` is what this session has. */
  isSettled: () => boolean;
  /** Applies a pure change to the value and saves the result; resolves whether it was saved. */
  update: (change: (current: T) => T) => Promise<boolean>;
  /** The last change could not be saved: it lasts for this session only. */
  isSaveFailed: () => boolean;
  /** Test seam: drop the cache so the next subscriber re-reads storage. */
  resetForTest: () => void;
}

export function createPersistedStore<T>(options: {
  key: string;
  /** Prefix of the console errors, the name of the hook in front. */
  label: string;
  empty: T;
  isValid: (stored: unknown) => stored is T;
}): PersistedStore<T> {
  const { key, label, empty, isValid } = options;
  let value = empty;
  let settled = false;
  let readOk = false;
  let reading: Promise<boolean> | null = null;
  let saveFailed = false;
  const listeners = new Set<() => void>();

  function emit(): void {
    for (const listener of listeners) listener();
  }

  /** Resolves false when storage could not be read; the next call reads again. */
  function read(): Promise<boolean> {
    reading ??= (async () => {
      try {
        const stored = await getStorage().getItem<unknown>(key);
        readOk = true;
        value = isValid(stored) ? stored : empty;
        return true;
      } catch (error) {
        console.error(`[${label}] Failed to read ${key}:`, error);
        reading = null;
        return false;
      } finally {
        settled = true;
        emit();
      }
    })();
    return reading;
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (!readOk) void read();
      return () => {
        listeners.delete(listener);
      };
    },
    getValue: () => value,
    isSettled: () => settled,
    isSaveFailed: () => saveFailed,
    async update(change) {
      const wasRead = readOk;
      value = change(value);
      emit();
      let saved = false;
      if (!wasRead && !(await read())) {
        console.error(`[${label}] Not saved: ${key} could not be read.`);
      } else {
        if (!wasRead) {
          value = change(value);
          emit();
        }
        try {
          await getStorage().setItem(key, value);
          saved = true;
        } catch (error) {
          console.error(`[${label}] Failed to persist ${key}:`, error);
        }
      }
      if (saveFailed === saved) {
        saveFailed = !saved;
        emit();
      }
      return saved;
    },
    resetForTest() {
      value = empty;
      settled = false;
      readOk = false;
      reading = null;
      saveFailed = false;
      listeners.clear();
    },
  };
}
