/**
 * @vitest-environment jsdom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../api/services/powerups', () => ({ getPowerupAvailability: vi.fn() }));

import { focusManager } from '@tanstack/react-query';
import { getPowerupAvailability } from '../api/services/powerups';
import { resetNetworkPowerupsCache, useNetworkPowerups } from './useNetworkPowerups';
import { EMPTY_POWERUP_ALLOWLIST } from '../utils/powerup-switches';

const availability = vi.mocked(getPowerupAvailability);

describe("useNetworkPowerups — the caller's availability, fail closed", () => {
  beforeEach(() => {
    resetNetworkPowerupsCache();
    availability.mockReset();
  });
  afterEach(() => {
    focusManager.setFocused(undefined);
    vi.clearAllMocks();
  });

  it('is empty until the route answers, then carries ids, reasons and providers', async () => {
    availability.mockResolvedValue([
      { id: 'payments', enabled: true },
      { id: 'swap', enabled: true, provider: 'jupiter' },
      { id: 'memo', enabled: false, reason: 'maintenance' },
    ]);
    const { result } = renderHook(() => useNetworkPowerups('solana-mainnet'));
    expect(result.current.allowlist).toBe(EMPTY_POWERUP_ALLOWLIST);
    await waitFor(() => expect(result.current.allowlist.enabled).toEqual(['payments', 'swap']));
    expect(result.current.allowlist.providers).toEqual({ swap: 'jupiter' });
    expect(result.current.allowlist.disabled).toEqual({ memo: 'maintenance' });
    expect(availability).toHaveBeenCalledWith('solana-mainnet');
  });

  it('asks once when two Homes mount together, and both get the answer', async () => {
    availability.mockResolvedValue([{ id: 'swap', enabled: true }]);
    const a = renderHook(() => useNetworkPowerups('solana-mainnet'));
    const b = renderHook(() => useNetworkPowerups('solana-mainnet'));
    await waitFor(() => expect(a.result.current.allowlist.enabled).toEqual(['swap']));
    await waitFor(() => expect(b.result.current.allowlist.enabled).toEqual(['swap']));
    expect(availability).toHaveBeenCalledTimes(1);
  });

  it('never asks on a network without Powerups: the route exists only for Solana', async () => {
    const { result } = renderHook(() => useNetworkPowerups('bitcoin-mainnet'));
    await act(async () => {});
    expect(result.current.allowlist).toBe(EMPTY_POWERUP_ALLOWLIST);
    expect(availability).not.toHaveBeenCalled();
  });

  it('reads the last answer synchronously on a later mount, and asks again', async () => {
    availability.mockResolvedValue([{ id: 'swap', enabled: true, provider: '0x' }]);
    const first = renderHook(() => useNetworkPowerups('solana-mainnet'));
    await waitFor(() => expect(first.result.current.allowlist.enabled).toEqual(['swap']));
    first.unmount();

    const second = renderHook(() => useNetworkPowerups('solana-mainnet'));
    expect(second.result.current.allowlist.providers).toEqual({ swap: '0x' });
    await waitFor(() => expect(availability).toHaveBeenCalledTimes(2));
  });

  // A wallet that travelled while in the background must not keep the
  // answer from where it was: the blocked Powerup's tab shows its reason.
  it('asks again when the app returns to the foreground', async () => {
    availability
      .mockResolvedValueOnce([{ id: 'swap', enabled: true, provider: 'jupiter' }])
      .mockResolvedValueOnce([{ id: 'swap', enabled: false, reason: 'region' }]);
    const { result, unmount } = renderHook(() => useNetworkPowerups('solana-mainnet'));
    await waitFor(() => expect(result.current.allowlist.enabled).toEqual(['swap']));

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => expect(result.current.allowlist.disabled).toEqual({ swap: 'region' }));
    expect(result.current.allowlist.enabled).toEqual([]);
    unmount();
  });

  it('asks afresh on return even while an older question is in flight, and the older answer loses', async () => {
    let answerOld: (entries: unknown) => void = () => {};
    availability
      .mockReturnValueOnce(new Promise((resolve) => (answerOld = resolve)) as never)
      .mockResolvedValueOnce([{ id: 'swap', enabled: false, reason: 'region' }]);
    const { result, unmount } = renderHook(() => useNetworkPowerups('solana-mainnet'));

    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(result.current.allowlist.disabled).toEqual({ swap: 'region' }));

    await act(async () => answerOld([{ id: 'swap', enabled: true, provider: 'jupiter' }]));
    expect(availability).toHaveBeenCalledTimes(2);
    expect(result.current.allowlist.disabled).toEqual({ swap: 'region' });
    expect(result.current.allowlist.enabled).toEqual([]);
    unmount();
  });

  it('keeps the last answer when the re-ask on return fails', async () => {
    availability
      .mockResolvedValueOnce([{ id: 'swap', enabled: true, provider: 'jupiter' }])
      .mockRejectedValueOnce(new Error('offline'));
    const { result, unmount } = renderHook(() => useNetworkPowerups('solana-mainnet'));
    await waitFor(() => expect(result.current.allowlist.enabled).toEqual(['swap']));

    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    expect(availability).toHaveBeenCalledTimes(2);
    expect(result.current.allowlist.enabled).toEqual(['swap']);
    unmount();
  });

  it('keeps the last answer when Home opens again and the route fails', async () => {
    availability
      .mockResolvedValueOnce([{ id: 'swap', enabled: true, provider: 'jupiter' }])
      .mockRejectedValueOnce(new Error('down'));
    const first = renderHook(() => useNetworkPowerups('solana-mainnet'));
    await waitFor(() => expect(first.result.current.allowlist.enabled).toEqual(['swap']));
    first.unmount();

    const second = renderHook(() => useNetworkPowerups('solana-mainnet'));
    await waitFor(() => expect(availability).toHaveBeenCalledTimes(2));
    await act(async () => {});

    expect(second.result.current.allowlist.enabled).toEqual(['swap']);
  });

  it('closes when the route fails with no answer yet, and offers nothing without a network', async () => {
    availability.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useNetworkPowerups('solana-mainnet'));
    await waitFor(() => expect(availability).toHaveBeenCalled());
    await act(async () => {});
    expect(result.current.allowlist).toBe(EMPTY_POWERUP_ALLOWLIST);

    const none = renderHook(() => useNetworkPowerups(null));
    expect(none.result.current.allowlist).toBe(EMPTY_POWERUP_ALLOWLIST);
    expect(availability).toHaveBeenCalledTimes(1);
  });

  it('says it could not check only with no answer held, and a retry asks again', async () => {
    availability.mockRejectedValueOnce(new Error('down'));
    const { result, unmount } = renderHook(() => useNetworkPowerups('solana-mainnet'));
    expect(result.current.unverified).toBe(false);
    await waitFor(() => expect(result.current.unverified).toBe(true));

    availability.mockResolvedValueOnce([{ id: 'swap', enabled: true }]);
    act(() => result.current.retry());
    expect(result.current.unverified).toBe(false);
    await waitFor(() => expect(result.current.allowlist.enabled).toEqual(['swap']));
    expect(result.current.unverified).toBe(false);

    // A later failure leaves the held answer in place, so there is nothing to say.
    availability.mockRejectedValueOnce(new Error('down'));
    act(() => focusManager.setFocused(true));
    await waitFor(() => expect(availability).toHaveBeenCalledTimes(3));
    await act(async () => {});
    expect(result.current.unverified).toBe(false);
    unmount();
  });
});
