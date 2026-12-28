/**
 * @vitest-environment jsdom
 * Tests for useAddressbook — load/reload and the classified write path.
 */

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../analytics', () => ({
  trackEvent: vi.fn(),
}));

import { useAddressbook, AddressbookError } from './useAddressbook';
import {
  initStorage,
  resetStorage,
  isStorageInitialized,
  createLocalStorageAdapter,
  getStorageItem,
  setStorageItem,
  STORAGE_KEYS,
} from '../storage';
import type { NetworkAdapter, StoredAddress, AddressBookNetwork } from '../types/address';

const SOLANA_NETWORK = { id: 'solana-mainnet', name: 'Solana' } as unknown as AddressBookNetwork;

function makeAdapter(
  getNetwork: NetworkAdapter['getNetwork'] = async () => SOLANA_NETWORK
): NetworkAdapter {
  return { getNetwork, getNetworks: async () => [SOLANA_NETWORK] };
}

const CONTACT_INPUT = { address: 'addr-1', name: 'Alice', networkId: 'solana-mainnet' };
const STORED: StoredAddress = { address: 'addr-0', name: 'Bob', networkId: 'solana-mainnet' };

describe('useAddressbook', () => {
  beforeEach(() => {
    initStorage({ platform: 'extension', adapter: createLocalStorageAdapter() });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (isStorageInitialized()) resetStorage();
    window.localStorage.clear();
  });

  it('loads stored contacts on mount', async () => {
    await setStorageItem(STORAGE_KEYS.CONTACTS, [STORED]);

    const adapter = makeAdapter();
    const { result } = renderHook(() => useAddressbook({ networkAdapter: adapter }));

    await waitFor(() => expect(result.current[0].isLoading).toBe(false));
    expect(result.current[0].contacts).toHaveLength(1);
    expect(result.current[0].contacts[0].name).toBe('Bob');
  });

  it('reload re-runs the load effect and clears the error', async () => {
    const getNetwork = vi
      .fn<NetworkAdapter['getNetwork']>()
      .mockRejectedValueOnce(new Error('adapter down'))
      .mockResolvedValue(SOLANA_NETWORK);
    await setStorageItem(STORAGE_KEYS.CONTACTS, [STORED]);

    const adapter = makeAdapter(getNetwork);
    const { result } = renderHook(() => useAddressbook({ networkAdapter: adapter }));

    await waitFor(() => expect(result.current[0].isLoading).toBe(false));
    expect(result.current[0].isError).toBe(true);
    expect(result.current[0].contacts).toHaveLength(0);

    act(() => {
      result.current[1].reload();
    });

    await waitFor(() => expect(result.current[0].contacts).toHaveLength(1));
    expect(result.current[0].isError).toBe(false);
  });

  it('adds a contact and persists it', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useAddressbook({ networkAdapter: adapter }));
    await waitFor(() => expect(result.current[0].isLoading).toBe(false));

    await act(async () => {
      await result.current[1].addContact(CONTACT_INPUT);
    });

    expect(result.current[0].contacts.map((c) => c.name)).toEqual(['Alice']);
    const stored = await getStorageItem<StoredAddress[]>(STORAGE_KEYS.CONTACTS);
    expect(stored).toHaveLength(1);
  });

  it('throws a persist-classified error and leaves state untouched when storage fails', async () => {
    const adapter = makeAdapter();
    const { result } = renderHook(() => useAddressbook({ networkAdapter: adapter }));
    await waitFor(() => expect(result.current[0].isLoading).toBe(false));

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('disk full');
    });

    await act(async () => {
      await expect(result.current[1].addContact(CONTACT_INPUT)).rejects.toMatchObject({
        name: 'AddressbookError',
        kind: 'persist',
      });
    });
    setItemSpy.mockRestore();

    expect(result.current[0].contacts).toHaveLength(0);
    expect(await getStorageItem<StoredAddress[]>(STORAGE_KEYS.CONTACTS)).toBeNull();

    // A failed write does not hold up the next one.
    await act(async () => {
      await result.current[1].addContact(CONTACT_INPUT);
    });
    expect(await getStorageItem<StoredAddress[]>(STORAGE_KEYS.CONTACTS)).toHaveLength(1);
  });

  it('reports a failed first read even when a save elsewhere restarts it', async () => {
    await setStorageItem(STORAGE_KEYS.CONTACTS, [STORED]);
    const down = makeAdapter(async () => {
      throw new Error('adapter down');
    });
    const working = makeAdapter();
    const form = renderHook(() => useAddressbook({ networkAdapter: working }));
    await waitFor(() => expect(form.result.current[0].isLoading).toBe(false));
    const list = renderHook(() => useAddressbook({ networkAdapter: down }));

    // Lands while the list's first read is still running.
    await act(async () => {
      await form.result.current[1].addContact(CONTACT_INPUT);
    });

    await waitFor(() => expect(list.result.current[0].isLoading).toBe(false));
    expect(list.result.current[0].isError).toBe(true);
  });

  it('keeps the persisted contacts in state when resolution fails after a successful write', async () => {
    // Initial load has an empty book, so the adapter's first call is the
    // resolve-after-write — make that one fail, then recover.
    const getNetwork = vi
      .fn<NetworkAdapter['getNetwork']>()
      .mockRejectedValueOnce(new Error('adapter down'))
      .mockResolvedValue(SOLANA_NETWORK);

    const adapter = makeAdapter(getNetwork);
    const { result } = renderHook(() => useAddressbook({ networkAdapter: adapter }));
    await waitFor(() => expect(result.current[0].isLoading).toBe(false));

    let thrown: unknown = null;
    await act(async () => {
      try {
        await result.current[1].addContact(CONTACT_INPUT);
      } catch (err) {
        thrown = err;
      }
    });

    expect(thrown).toBeInstanceOf(AddressbookError);
    expect((thrown as AddressbookError).kind).toBe('resolve');
    // The write reached storage even though resolution failed.
    expect(await getStorageItem<StoredAddress[]>(STORAGE_KEYS.CONTACTS)).toHaveLength(1);

    // A follow-up write builds on what storage holds, so the saved contact stays.
    await act(async () => {
      await result.current[1].addContact({ ...CONTACT_INPUT, address: 'addr-2', name: 'Carol' });
    });
    expect(result.current[0].contacts.map((c) => c.name).sort()).toEqual(['Alice', 'Carol']);
    expect(await getStorageItem<StoredAddress[]>(STORAGE_KEYS.CONTACTS)).toHaveLength(2);
  });

  // On mobile the list, the add form and the edit form are separate screens,
  // each with its own mounted hook.
  it('shows a contact saved by one mounted hook in every other one', async () => {
    const adapter = makeAdapter();
    const loadingSeen: boolean[] = [];
    const list = renderHook(() => {
      const book = useAddressbook({ networkAdapter: adapter });
      loadingSeen.push(book[0].isLoading);
      return book;
    });
    const form = renderHook(() => useAddressbook({ networkAdapter: adapter }));
    await waitFor(() => expect(list.result.current[0].isLoading).toBe(false));
    await waitFor(() => expect(form.result.current[0].isLoading).toBe(false));
    loadingSeen.length = 0;

    await act(async () => {
      await form.result.current[1].addContact(CONTACT_INPUT);
    });

    await waitFor(() =>
      expect(list.result.current[0].contacts.map((c) => c.name)).toEqual(['Alice'])
    );
    // No render of the list showed the loading state: it just gained a row.
    expect(loadingSeen).not.toContain(true);
  });

  it('leaves the error state when a save elsewhere makes the list readable', async () => {
    await setStorageItem(STORAGE_KEYS.CONTACTS, [STORED]);
    const getNetwork = vi
      .fn<NetworkAdapter['getNetwork']>()
      .mockRejectedValueOnce(new Error('adapter down'))
      .mockResolvedValue(SOLANA_NETWORK);
    const failingOnce = makeAdapter(getNetwork);
    const working = makeAdapter();
    const list = renderHook(() => useAddressbook({ networkAdapter: failingOnce }));
    const form = renderHook(() => useAddressbook({ networkAdapter: working }));
    await waitFor(() => expect(list.result.current[0].isError).toBe(true));
    await waitFor(() => expect(form.result.current[0].isLoading).toBe(false));

    await act(async () => {
      await form.result.current[1].addContact(CONTACT_INPUT);
    });

    await waitFor(() => expect(list.result.current[0].contacts).toHaveLength(2));
    expect(list.result.current[0].isError).toBe(false);
  });

  it('keeps the list on screen when the read after a save elsewhere fails', async () => {
    await setStorageItem(STORAGE_KEYS.CONTACTS, [STORED]);
    const getNetwork = vi
      .fn<NetworkAdapter['getNetwork']>()
      .mockResolvedValueOnce(SOLANA_NETWORK)
      .mockRejectedValueOnce(new Error('adapter down'))
      .mockResolvedValue(SOLANA_NETWORK);
    const failingSecond = makeAdapter(getNetwork);
    const working = makeAdapter();
    const list = renderHook(() => useAddressbook({ networkAdapter: failingSecond }));
    const form = renderHook(() => useAddressbook({ networkAdapter: working }));
    await waitFor(() => expect(list.result.current[0].contacts).toHaveLength(1));
    await waitFor(() => expect(form.result.current[0].isLoading).toBe(false));

    await act(async () => {
      await form.result.current[1].addContact(CONTACT_INPUT);
    });

    await waitFor(() => expect(getNetwork).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(list.result.current[0].contacts.map((c) => c.name)).toEqual(['Bob']);
    expect(list.result.current[0].isError).toBe(false);
  });

  it('keeps both changes when two hooks write at the same moment', async () => {
    await setStorageItem(STORAGE_KEYS.CONTACTS, [STORED]);
    const adapter = makeAdapter();
    const list = renderHook(() => useAddressbook({ networkAdapter: adapter }));
    const form = renderHook(() => useAddressbook({ networkAdapter: adapter }));
    await waitFor(() => expect(list.result.current[0].isLoading).toBe(false));
    await waitFor(() => expect(form.result.current[0].isLoading).toBe(false));

    await act(async () => {
      await Promise.all([
        list.result.current[1].removeContact(STORED.address),
        form.result.current[1].addContact(CONTACT_INPUT),
      ]);
    });

    const stored = await getStorageItem<StoredAddress[]>(STORAGE_KEYS.CONTACTS);
    expect(stored?.map((c) => c.name)).toEqual(['Alice']);
  });

  it('keeps a contact saved elsewhere when a hook that loaded earlier writes', async () => {
    await setStorageItem(STORAGE_KEYS.CONTACTS, [STORED]);
    const adapter = makeAdapter();
    const list = renderHook(() => useAddressbook({ networkAdapter: adapter }));
    await waitFor(() => expect(list.result.current[0].contacts).toHaveLength(1));

    // Saved behind the list's back, as another screen's hook does.
    await setStorageItem(STORAGE_KEYS.CONTACTS, [
      STORED,
      { address: 'addr-1', name: 'Alice', networkId: 'solana-mainnet' },
    ]);

    await act(async () => {
      await list.result.current[1].removeContact(STORED.address);
    });

    const stored = await getStorageItem<StoredAddress[]>(STORAGE_KEYS.CONTACTS);
    expect(stored?.map((c) => c.name)).toEqual(['Alice']);
  });
});
