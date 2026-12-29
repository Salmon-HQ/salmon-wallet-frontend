/**
 * Address book hook for managing saved contacts.
 *
 * Provides CRUD operations for address book entries with
 * persistent storage and network resolution.
 *
 * @module hooks/useAddressbook
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { trackEvent } from '../analytics';
import { getStorage, STORAGE_KEYS } from '../storage';
import type { StoredAddress, Address, AddressInput, NetworkAdapter } from '../types';

// ============================================================================
// Types
// ============================================================================

export interface UseAddressbookParams {
  networkAdapter: NetworkAdapter;
}

export interface UseAddressbookState {
  contacts: Address[];
  isLoading: boolean;
  error: string | null;
  isError: boolean;
}

export interface UseAddressbookActions {
  addContact: (input: AddressInput) => Promise<void>;
  editContact: (originalAddress: string, input: AddressInput) => Promise<void>;
  removeContact: (address: string) => Promise<void>;
  /** Re-runs the initial load from storage (retry UI hook). */
  reload: () => void;
}

export type UseAddressbookResult = [UseAddressbookState, UseAddressbookActions];

/** Which stage of an address-book write failed. */
export type AddressbookErrorKind = 'persist' | 'resolve';

/**
 * Classified failure thrown by address-book writes.
 *
 * - `persist`: storage write failed — nothing was saved, state is unchanged.
 * - `resolve`: the contacts were saved, but resolving them for display failed —
 *   the persisted list is intact and will render after a reload.
 */
export class AddressbookError extends Error {
  readonly kind: AddressbookErrorKind;
  readonly cause: unknown;

  constructor(kind: AddressbookErrorKind, cause: unknown) {
    super(
      kind === 'persist' ? 'Failed to save address book' : 'Failed to resolve address book contacts'
    );
    this.name = 'AddressbookError';
    this.kind = kind;
    this.cause = cause;
  }
}

// ============================================================================
// Helpers
// ============================================================================

/**
 * Resolves StoredAddress[] to Address[] using the network adapter.
 * Entries whose networkId cannot be resolved are silently skipped.
 */
async function resolveContacts(
  stored: StoredAddress[],
  networkAdapter: NetworkAdapter
): Promise<Address[]> {
  const resolved: Address[] = [];
  for (const entry of stored) {
    const network = await networkAdapter.getNetwork(entry.networkId);
    if (network) {
      resolved.push({
        address: entry.address,
        name: entry.name,
        domain: entry.domain,
        network,
      });
    }
  }
  return resolved;
}

/** The saved list, read at the moment of use: a mounted hook's copy can be behind. */
async function readStored(): Promise<StoredAddress[]> {
  return (await getStorage().getItem<StoredAddress[]>(STORAGE_KEYS.CONTACTS)) || [];
}

// Each mounted hook holds its own copy of the list (on mobile the list, the add
// form and the edit form are separate screens), so a write tells the others to
// read again.
const changeListeners = new Set<() => void>();

// Writes read the list and save it whole, so they run one at a time.
let lastWrite: Promise<unknown> = Promise.resolve();

// ============================================================================
// Hook Implementation
// ============================================================================

export function useAddressbook({ networkAdapter }: UseAddressbookParams): UseAddressbookResult {
  const [contacts, setContacts] = useState<Address[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadToken, setLoadToken] = useState(0);
  // The next load answers another hook's write: the list stays on screen meanwhile.
  const quietLoad = useRef(false);
  // Only a list already read can stay on screen: before that, a load shows itself.
  const hasList = useRef(false);
  const onChangeElsewhere = useCallback(() => {
    quietLoad.current = true;
    setLoadToken((token) => token + 1);
  }, []);

  useEffect(() => {
    changeListeners.add(onChangeElsewhere);
    return () => {
      changeListeners.delete(onChangeElsewhere);
    };
  }, [onChangeElsewhere]);

  // Load contacts from storage on mount (and on reload())
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const quiet = quietLoad.current && hasList.current;
      quietLoad.current = false;
      if (!quiet) setIsLoading(true);
      try {
        const resolved = await resolveContacts(await readStored(), networkAdapter);
        if (!cancelled) {
          hasList.current = true;
          setContacts(resolved);
          setError(null);
        }
      } catch (err) {
        console.error('Failed to load address book:', err);
        // A quiet load that fails keeps the list already on screen.
        if (!cancelled && !quiet)
          setError(err instanceof Error ? err.message : 'Failed to load address book');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [networkAdapter, loadToken]);

  /** Re-runs the load effect so a failed load can be retried from the UI. */
  const reload = useCallback(() => {
    setError(null);
    hasList.current = false;
    setLoadToken((token) => token + 1);
  }, []);

  /**
   * Applies a change to the saved list, persists it and resolves it to Address[].
   *
   * The change is applied to what storage holds now, never to this hook's
   * copy, so a hook that loaded earlier cannot erase what another one saved.
   * Throws an {@link AddressbookError} classifying which stage failed.
   */
  const persistAndResolve = useCallback(
    async (change: (stored: StoredAddress[]) => StoredAddress[]) => {
      const write = lastWrite.then(async () => {
        const next = change(await readStored());
        await getStorage().setItem(STORAGE_KEYS.CONTACTS, next);
        return next;
      });
      lastWrite = write.catch(() => undefined);
      let newStored: StoredAddress[];
      try {
        newStored = await write;
      } catch (err) {
        console.error('Failed to persist address book:', err);
        throw new AddressbookError('persist', err);
      }
      for (const listener of changeListeners) {
        if (listener !== onChangeElsewhere) listener();
      }
      try {
        const resolved = await resolveContacts(newStored, networkAdapter);
        hasList.current = true;
        setContacts(resolved);
        setError(null);
      } catch (err) {
        console.error('Failed to resolve address book contacts:', err);
        throw new AddressbookError('resolve', err);
      }
    },
    [networkAdapter, onChangeElsewhere]
  );

  const addContact = useCallback(
    async (input: AddressInput) => {
      const entry: StoredAddress = {
        address: input.address,
        name: input.name,
        networkId: input.networkId,
        domain: input.domain,
      };
      await persistAndResolve((stored) => [...stored, entry]);
      // Anonymous feature-adoption event: a contact was saved. No address, name
      // or network — just that the address book was used.
      trackEvent('address_book_used');
    },
    [persistAndResolve]
  );

  const editContact = useCallback(
    async (originalAddress: string, input: AddressInput) => {
      const entry: StoredAddress = {
        address: input.address,
        name: input.name,
        networkId: input.networkId,
        domain: input.domain,
      };
      await persistAndResolve((stored) => [
        ...stored.filter((c) => c.address !== originalAddress),
        entry,
      ]);
    },
    [persistAndResolve]
  );

  const removeContact = useCallback(
    async (address: string) => {
      await persistAndResolve((stored) => stored.filter((c) => c.address !== address));
    },
    [persistAndResolve]
  );

  return [
    { contacts, isLoading, error, isError: error !== null },
    { addContact, editContact, removeContact, reload },
  ];
}
