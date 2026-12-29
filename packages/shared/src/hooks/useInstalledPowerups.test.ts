/**
 * @vitest-environment jsdom
 *
 * What matters here: nothing is installed out of the box, an install is
 * persisted, and two consumers of the hook see the same list — Home's tab row
 * and the catalogue sheet floating over it are mounted at once, and an
 * install made in the sheet has to reach the row behind it.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

vi.mock('../storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../storage')>()),
  getStorage: vi.fn(),
}));

import * as storage from '../storage';
import { startTestAnalytics } from '../test-utils/analytics';
import { resetInstalledPowerupsForTest, useInstalledPowerups } from './useInstalledPowerups';

const mockStorage = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  resetInstalledPowerupsForTest();
  mockStorage.getItem.mockResolvedValue(null);
  mockStorage.setItem.mockResolvedValue(undefined);
  vi.mocked(storage.getStorage).mockReturnValue(mockStorage as unknown as never);
});

describe('useInstalledPowerups', () => {
  it('installs nothing out of the box', async () => {
    const { result } = renderHook(() => useInstalledPowerups());
    await waitFor(() => expect(mockStorage.getItem).toHaveBeenCalled());
    expect(result.current.installed).toEqual([]);
    expect(result.current.isInstalled('memo')).toBe(false);
  });

  it('says when the stored list has been read, even when nothing was stored', async () => {
    const { result } = renderHook(() => useInstalledPowerups());
    expect(result.current.hydrated).toBe(false);
    await waitFor(() => expect(result.current.hydrated).toBe(true));
    expect(result.current.installed).toEqual([]);
  });

  it('reads back what was stored', async () => {
    mockStorage.getItem.mockResolvedValue(['memo']);
    const { result } = renderHook(() => useInstalledPowerups());
    await waitFor(() => expect(result.current.isInstalled('memo')).toBe(true));
  });

  it('persists an install and an uninstall', async () => {
    const { result } = renderHook(() => useInstalledPowerups());
    await waitFor(() => expect(mockStorage.getItem).toHaveBeenCalled());

    act(() => result.current.install('memo'));
    expect(result.current.installed).toEqual(['memo']);
    await waitFor(() =>
      expect(mockStorage.setItem).toHaveBeenCalledWith('salmon_installed_powerups', ['memo'])
    );

    act(() => result.current.uninstall('memo'));
    expect(result.current.installed).toEqual([]);
  });

  it('shows one consumer what another installed', async () => {
    const row = renderHook(() => useInstalledPowerups());
    const sheet = renderHook(() => useInstalledPowerups());
    await waitFor(() => expect(mockStorage.getItem).toHaveBeenCalled());

    act(() => sheet.result.current.install('memo'));

    expect(row.result.current.installed).toEqual(['memo']);
  });

  it('reports each install and removal once, and a repeat not at all', async () => {
    const analytics = await startTestAnalytics();
    const { result } = renderHook(() => useInstalledPowerups());
    await waitFor(() => expect(result.current.hydrated).toBe(true));

    act(() => result.current.install('memo'));
    act(() => result.current.install('memo'));
    act(() => result.current.install('swap'));
    act(() => result.current.uninstall('memo'));
    act(() => result.current.uninstall('memo'));

    // Each is reported once its save has answered.
    await waitFor(async () =>
      expect(await analytics.sent()).toEqual([
        { event: 'powerup_installed', props: { powerup: 'memo' } },
        { event: 'powerup_installed', props: { powerup: 'swap' } },
        { event: 'powerup_uninstalled', props: { powerup: 'memo' } },
      ])
    );
  });

  it('says when an install could not be saved, and does not report it as installed', async () => {
    const analytics = await startTestAnalytics();
    mockStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
    const { result } = renderHook(() => useInstalledPowerups());
    await waitFor(() => expect(result.current.hydrated).toBe(true));

    act(() => result.current.install('memo'));
    await waitFor(() => expect(result.current.saveFailed).toBe(true));
    expect(await analytics.sent()).toEqual([]);

    // The next change that saves clears it.
    act(() => result.current.install('swap'));
    await waitFor(() => expect(result.current.saveFailed).toBe(false));
  });

  it('leaves the stored list alone when it could not be read', async () => {
    mockStorage.getItem.mockRejectedValue(new Error('storage unavailable'));
    const { result } = renderHook(() => useInstalledPowerups());
    await waitFor(() => expect(result.current.hydrated).toBe(true));

    act(() => result.current.install('memo'));

    expect(result.current.installed).toEqual(['memo']);
    await waitFor(() => expect(mockStorage.getItem).toHaveBeenCalledTimes(2));
    expect(mockStorage.setItem).not.toHaveBeenCalled();
  });

  it('adds to the stored list once a read after a failed one succeeds', async () => {
    mockStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'));
    mockStorage.getItem.mockResolvedValue(['swap']);
    const { result } = renderHook(() => useInstalledPowerups());
    await waitFor(() => expect(result.current.hydrated).toBe(true));

    act(() => result.current.install('memo'));

    await waitFor(() =>
      expect(mockStorage.setItem).toHaveBeenCalledWith('salmon_installed_powerups', [
        'swap',
        'memo',
      ])
    );
    expect(result.current.installed).toEqual(['swap', 'memo']);
  });
});
