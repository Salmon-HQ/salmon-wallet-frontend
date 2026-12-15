/**
 * @vitest-environment jsdom
 *
 * What matters: a created request opens as a readable transfer request, the
 * open pending request polls and flips to paid on a settlement, expiry is
 * judged on read, and removing drops it from the device's list.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { UsePaymentsScreenLogicParams } from './usePaymentsScreenLogic';
import type { PaymentsState } from './types';
import { act, renderHook } from '@testing-library/react';
import { useCallback, useState } from 'react';

const accounts = vi.hoisted(() => ({ activeBlockchainAccount: null as unknown }));
// The last state the mocked seam held and its setter, so a test can deliver a
// stored list late, the way the real seam does after its storage read.
const seam = vi.hoisted(() => ({
  state: null as unknown,
  set: null as null | ((value: unknown) => void),
}));
vi.mock('../../contexts/AccountsContext', () => ({
  useAccountsContext: () => [
    {
      accountId: 'acc-1',
      activeAccount: { name: 'Main' },
      activeBlockchainAccount: accounts.activeBlockchainAccount,
    },
    {},
  ],
}));
vi.mock('../../contexts/CurrencyContext', () => ({
  useCurrencyContext: () => [
    { currency: 'usd' },
    { formatPrecise: (value: number | null | undefined) => (value ?? 0).toFixed(2) },
  ],
}));
vi.mock('../../hooks/useBalance', () => ({
  useBalance: () => ({ tokens: [] }),
}));
vi.mock('../../hooks/usePowerupState', () => ({
  usePowerupState: <T>(_id: string, initial: T) => {
    const [state, setState] = useState<T>(initial);
    // Stable like the real seam's setter; a fresh function per render would
    // be a different hook than the one shipped.
    const set = useCallback(
      (update: T | ((previous: T) => T)) =>
        setState((previous) =>
          typeof update === 'function' ? (update as (p: T) => T)(previous) : update
        ),
      []
    );
    seam.state = state;
    seam.set = set as (value: unknown) => void;
    return [state, set];
  },
}));
vi.mock('../../blockchain/solana/networks', () => ({ solanaRpcFor: () => ({}) }));

import { parseTransferRequest } from '../../blockchain/solana/transfer-request';
import { startTestAnalytics } from '../../test-utils/analytics';
import { PAYMENTS_COUNTDOWN_TICK_MS, PAYMENTS_STATUS_POLL_MS } from './constants';
import { usePaymentsScreenLogic } from './usePaymentsScreenLogic';

const REFERENCE = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const RECIPIENT = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';

function setup(
  findSettlement = vi.fn().mockResolvedValue(null),
  start = 1_000_000,
  onPay?: () => void,
  extra: Partial<UsePaymentsScreenLogicParams> = {}
) {
  let now = start;
  const hook = renderHook(
    (props: Partial<UsePaymentsScreenLogicParams>) =>
      usePaymentsScreenLogic({
        publicKey: RECIPIENT,
        networkId: 'solana-devnet',
        onPay,
        findSettlement,
        newReference: async () => REFERENCE,
        now: () => now,
        ...props,
      }),
    { initialProps: extra }
  );
  return { hook, findSettlement, advance: (ms: number) => (now += ms) };
}

// Only the intervals are faked: `act` flushes through real microtasks.
beforeEach(() => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] }));
afterEach(() => {
  vi.useRealTimers();
  accounts.activeBlockchainAccount = null;
});

describe('usePaymentsScreenLogic', () => {
  it('opens the ask sheet from its action, and a dismiss cancels what was typed', () => {
    const { hook } = setup();
    expect(hook.result.current.ask.visible).toBe(false);
    act(() => hook.result.current.actions.ask.onPress());
    expect(hook.result.current.ask.visible).toBe(true);
    act(() => {
      hook.result.current.ask.form.amountCard.onChangeValue('3');
      hook.result.current.ask.form.noteField.onChangeText('Coffee');
      hook.result.current.ask.form.expiryChips.onChange('h1');
    });
    act(() => hook.result.current.ask.onClose());
    expect(hook.result.current.ask.visible).toBe(false);
    expect(hook.result.current.ask.form.amountCard.value).toBe('');
    expect(hook.result.current.ask.form.noteField.value).toBe('');
    expect(hook.result.current.ask.form.expiryChips.value).toBe('h24');
    expect(hook.result.current.requests).toHaveLength(0);
  });

  it('a create closes the ask sheet and opens the request sheet, never both', async () => {
    const { hook } = setup();
    act(() => hook.result.current.actions.ask.onPress());
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('5'));
    await act(() => hook.result.current.create());
    expect(hook.result.current.ask.visible).toBe(false);
    expect(hook.result.current.sheet.visible).toBe(true);
    expect(hook.result.current.sheet.nested).toBe(true);
    expect(hook.result.current.ask.form.amountCard.value).toBe('');
  });

  it('resumes each check where the last one stopped', async () => {
    const findSettlement = vi.fn(
      async (_rpc, _query, onResume?: (point: { after?: string; marks?: string[] }) => void) => {
        onResume?.({ after: 'examined-1' });
        return null;
      }
    );
    const { hook } = setup(findSettlement);
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('5'));
    await act(() => hook.result.current.create());
    await act(async () => vi.advanceTimersByTime(PAYMENTS_STATUS_POLL_MS));
    await act(async () => vi.advanceTimersByTime(PAYMENTS_STATUS_POLL_MS));

    expect(findSettlement.mock.calls[0][1].after).toBeUndefined();
    expect(findSettlement.mock.calls.at(-1)?.[1]).toMatchObject({ after: 'examined-1' });
  });

  it('goes on down a list too long for one check, then drops the mark once the stretch is read', async () => {
    const points = [{ marks: ['deep-1'] }, { after: 'examined-1' }];
    const findSettlement = vi.fn(
      async (_rpc, _query, onResume?: (point: { after?: string; marks?: string[] }) => void) => {
        onResume?.(points.shift() ?? {});
        return null;
      }
    );
    const { hook } = setup(findSettlement);
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('5'));
    await act(() => hook.result.current.create());
    await act(async () => vi.advanceTimersByTime(PAYMENTS_STATUS_POLL_MS));
    await act(async () => vi.advanceTimersByTime(PAYMENTS_STATUS_POLL_MS));
    await act(async () => vi.advanceTimersByTime(PAYMENTS_STATUS_POLL_MS));

    const queries = findSettlement.mock.calls.map((call) => call[1]);
    expect(queries[1]).toMatchObject({ marks: ['deep-1'] });
    expect(queries[2]).toMatchObject({ after: 'examined-1' });
    expect(queries[2].marks).toBeUndefined();
  });

  // A node can answer one check with a list that lacks an entry; the check
  // made when the screen opens reads from the start, as a floor under the
  // resumed ones.
  it('walks from the start when the screen opens, whatever the last check examined', async () => {
    const resuming = vi.fn(
      async (_rpc, _query, onResume?: (point: { after?: string; marks?: string[] }) => void) => {
        onResume?.({ after: 'examined-1' });
        return null;
      }
    );
    const first = setup(resuming);
    act(() => first.hook.result.current.ask.form.amountCard.onChangeValue('5'));
    await act(() => first.hook.result.current.create());
    await act(async () => vi.advanceTimersByTime(PAYMENTS_STATUS_POLL_MS));
    const saved = seam.state;
    first.hook.unmount();

    const onOpen = vi.fn(
      async (_rpc, _query, onResume?: (point: { after?: string; marks?: string[] }) => void) => {
        onResume?.({ after: 'examined-2' });
        return null;
      }
    );
    setup(onOpen);
    await act(async () => seam.set?.(saved));

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen.mock.calls[0][1]).not.toHaveProperty('after');
    expect(onOpen.mock.calls[0][1]).not.toHaveProperty('marks');
    const stored = Object.values((seam.state as PaymentsState).requests).flat()[0];
    expect(stored.checkedThrough).toBe('examined-1');
  });

  it('checks the unpaid requests when the saved list arrives after the screen mounted', async () => {
    const first = setup();
    act(() => first.hook.result.current.ask.form.amountCard.onChangeValue('5'));
    await act(() => first.hook.result.current.create());
    const saved = seam.state;
    first.hook.unmount();

    // After an app start the list is still being read from storage at mount.
    const { hook, findSettlement } = setup();
    expect(findSettlement).not.toHaveBeenCalled();
    await act(async () => seam.set?.(saved));

    expect(hook.result.current.requests).toHaveLength(1);
    expect(findSettlement).toHaveBeenCalledTimes(1);
  });

  it('leaves alone, when it opens, a request that expired more than a week ago', async () => {
    const first = setup();
    act(() => first.hook.result.current.ask.form.amountCard.onChangeValue('5'));
    await act(() => first.hook.result.current.create());
    const saved = seam.state;
    first.hook.unmount();

    const DAY = 24 * 60 * 60 * 1000;
    // The request lasts a day by default: nine days on, it expired eight days ago.
    const { hook, findSettlement } = setup(undefined, 1_000_000 + 9 * DAY);
    await act(async () => seam.set?.(saved));

    expect(hook.result.current.requests).toHaveLength(1);
    expect(findSettlement).not.toHaveBeenCalled();
  });

  it('checks the saved unpaid requests one at a time, not all at once', async () => {
    const first = setup();
    for (const amount of ['5', '6']) {
      act(() => first.hook.result.current.ask.form.amountCard.onChangeValue(amount));
      await act(() => first.hook.result.current.create());
      act(() => first.hook.result.current.closeRequest());
    }
    const saved = seam.state;
    first.hook.unmount();

    const answers: Array<(found: null) => void> = [];
    const findSettlement = vi.fn(() => new Promise<null>((resolve) => answers.push(resolve)));
    const { hook } = setup(findSettlement);
    await act(async () => seam.set?.(saved));
    expect(hook.result.current.requests).toHaveLength(2);
    expect(answers).toHaveLength(1);

    await act(async () => answers[0](null));
    expect(answers).toHaveLength(2);
  });

  it('offers Pay only to an account that can sign, and only when the platform wired it', () => {
    expect(setup().hook.result.current.actions.pay).toBeNull();
    const onPay = vi.fn();
    accounts.activeBlockchainAccount = { getRpc: () => ({}) };
    expect(setup(undefined, undefined, onPay).hook.result.current.actions.pay).toBeNull();
    accounts.activeBlockchainAccount = { getRpc: () => ({}), canSign: true };
    const { hook } = setup(undefined, undefined, onPay);
    act(() => hook.result.current.actions.pay?.onPress());
    expect(onPay).toHaveBeenCalled();
  });

  it('creates a request the standard reads back, and opens it', async () => {
    const { hook } = setup();
    act(() => {
      hook.result.current.ask.form.amountCard.onChangeValue('12,5');
      hook.result.current.ask.form.noteField.onChangeText('Table 4');
    });
    expect(hook.result.current.ask.form.createButton.disabled).toBe(false);
    expect(hook.result.current.ask.form.amountCard.subtext).toBe('≈ 12.50 USD');
    await act(() => hook.result.current.create());
    const { open, openUri, requests } = hook.result.current;
    const openAmountLabel = hook.result.current.sheet.amountLabel;
    expect(open?.id).toBe('pr_EPjFWdd5Aufq');
    expect(openAmountLabel).toBe('12.50 USDC');
    expect(requests.map((row) => [row.state, row.listRow.title, row.listRow.subtitle])).toEqual([
      ['pending', '12.50 USDC', 'Table 4'],
    ]);
    const parsed = parseTransferRequest(openUri);
    expect(parsed.ok && parsed.request).toMatchObject({
      recipient: RECIPIENT,
      amount: '12.50',
      splToken: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
      references: [REFERENCE],
      label: 'Main',
      message: 'Table 4',
      memo: 'pr_EPjFWdd5Aufq',
    });
  });

  it('refuses a bad amount with the reason, and zero', () => {
    const { hook } = setup();
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('0.0000001'));
    expect(hook.result.current.ask.form.noteField.error).toBe(
      'payments.errors.amountTooManyDecimals'
    );
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('0'));
    expect(hook.result.current.ask.form.noteField.error).toBe('payments.errors.amountInvalid');
    expect(hook.result.current.ask.form.createButton.disabled).toBe(true);
  });

  it('polls the open pending request and flips it to paid on a settlement', async () => {
    const settlement = {
      signature: 'sig',
      payer: 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN',
      blockTime: 1_700_000_000,
    };
    const findSettlement = vi.fn().mockResolvedValueOnce(null).mockResolvedValue(settlement);
    const { hook } = setup(findSettlement);
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('1'));
    await act(() => hook.result.current.create());
    // Mount check ran once for the new pending request; the poll ticks next.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PAYMENTS_STATUS_POLL_MS + 1);
    });
    expect(findSettlement).toHaveBeenCalled();
    expect(hook.result.current.open?.status).toBe('paid');
    expect(hook.result.current.openStatus?.state).toBe('paid');
    expect(hook.result.current.openStatus?.signature).toBe('sig');
    expect(hook.result.current.openStatus?.rows.map((row) => row.key)).toEqual([
      'status',
      'paidBy',
      'paidAt',
    ]);
  });

  it('keeps the last state when a check throws, and judges expiry on read', async () => {
    const findSettlement = vi.fn().mockRejectedValue(new Error('rpc down'));
    const { hook, advance } = setup(findSettlement);
    act(() => {
      hook.result.current.ask.form.amountCard.onChangeValue('1');
      hook.result.current.ask.form.expiryChips.onChange('h1');
    });
    await act(() => hook.result.current.create());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(hook.result.current.openStatus?.state).toBe('pending');
    expect(hook.result.current.openStatus?.checkFailed).toBe(true);
    advance(2 * 60 * 60 * 1000);
    act(() => hook.result.current.closeRequest());
    expect(hook.result.current.requests[0].state).toBe('expired');
  });

  it('a request that expires while only the list is on screen reads as expired', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const { hook, advance } = setup();
    act(() => {
      hook.result.current.ask.form.amountCard.onChangeValue('1');
      hook.result.current.ask.form.expiryChips.onChange('h1');
    });
    await act(() => hook.result.current.create());
    act(() => hook.result.current.closeRequest());
    expect(hook.result.current.requests[0].state).toBe('pending');

    // No sheet is opened or closed from here on: only time passes.
    const hour = 60 * 60 * 1000;
    advance(hour + 1000);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(hour + 1000);
    });

    expect(hook.result.current.requests[0].state).toBe('expired');
  });

  it('removes a request from the list and closes it if open', async () => {
    const { hook } = setup();
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('1'));
    await act(() => hook.result.current.create());
    const id = hook.result.current.open!.id;
    act(() => hook.result.current.remove(id));
    expect(hook.result.current.open).toBeNull();
    expect(hook.result.current.requests).toEqual([]);
  });

  it('the tab lists only what is still open; the history lists everything', async () => {
    const { hook, advance } = setup(undefined, undefined, undefined, { scope: 'pending' });
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('5'));
    await act(() => hook.result.current.create());
    expect(hook.result.current.list.rows).toHaveLength(1);
    const id = hook.result.current.list.rows[0].id;

    // The request expires (24h default): the tab drops it, the history keeps it.
    advance(25 * 60 * 60 * 1000);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PAYMENTS_STATUS_POLL_MS + 1);
    });
    expect(hook.result.current.list.rows).toHaveLength(0);
    const pendingEmpty = hook.result.current.list.empty.title;

    hook.rerender({ scope: 'all' });
    expect(hook.result.current.list.rows.map((row) => [row.id, row.state])).toEqual([
      [id, 'expired'],
    ]);
    expect(hook.result.current.list.empty.title).not.toBe(pendingEmpty);
  });

  it('offers the history action only when the caller can open one', () => {
    const onHistory = vi.fn();
    const { hook } = setup(undefined, undefined, undefined, { onHistory });
    expect(hook.result.current.actions.history?.testID).toBe('payments-history-button');
    hook.result.current.actions.history?.onPress();
    expect(onHistory).toHaveBeenCalledTimes(1);

    hook.rerender({ onHistory: undefined });
    expect(hook.result.current.actions.history).toBeNull();
  });
});

describe('what Payments reports (FR-010)', () => {
  const settlement = { signature: 'sig', payer: RECIPIENT, blockTime: 1_700_000_000 };

  it('reports a request once it is saved and shown, and a failed create not at all', async () => {
    const analytics = await startTestAnalytics();
    const failing = setup(undefined, undefined, undefined, {
      newReference: async () => {
        throw new Error('no entropy');
      },
    });
    act(() => failing.hook.result.current.ask.form.amountCard.onChangeValue('1'));
    await act(() => failing.hook.result.current.create());
    expect(failing.hook.result.current.open).toBeNull();

    const { hook } = setup();
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('1'));
    await act(() => hook.result.current.create());
    expect(hook.result.current.open).not.toBeNull();

    expect(await analytics.sent()).toEqual([{ event: 'payment_request_created', props: {} }]);
  });

  it('reports a payment once, asks again only after the check in flight answered, and never again', async () => {
    const analytics = await startTestAnalytics();
    const answers: Array<(found: typeof settlement) => void> = [];
    const findSettlement = vi.fn(
      () => new Promise<typeof settlement>((resolve) => answers.push(resolve))
    );
    const { hook } = setup(findSettlement);
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('1'));
    await act(() => hook.result.current.create());
    // The open request's first check is still out when the poll comes round:
    // a slow node is not asked the same question again on top of it.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * PAYMENTS_STATUS_POLL_MS + 1);
    });
    expect(answers).toHaveLength(1);

    await act(async () => {
      for (const answer of answers) answer(settlement);
    });
    expect(hook.result.current.open?.status).toBe('paid');

    // Already paid: closing, reopening and waiting out more polls report nothing.
    const id = hook.result.current.open!.id;
    act(() => hook.result.current.closeRequest());
    act(() => hook.result.current.openRequest(id));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3 * PAYMENTS_STATUS_POLL_MS);
    });

    expect(await analytics.sent()).toEqual([
      { event: 'payment_request_created', props: {} },
      { event: 'payment_request_paid', props: {} },
    ]);
  });
});

describe('a request paid after it expired', () => {
  it('still flips to paid: the chain does not know about the expiry', async () => {
    const settlement = { signature: 'sig', payer: RECIPIENT, blockTime: 1_700_000_000 };
    const findSettlement = vi.fn().mockResolvedValue(null);
    const { hook, advance } = setup(findSettlement);
    act(() => {
      hook.result.current.ask.form.amountCard.onChangeValue('1');
      hook.result.current.ask.form.expiryChips.onChange('h1');
    });
    await act(() => hook.result.current.create());

    // The hour passes unpaid — and the countdown's own clock sees it, which is
    // what takes the request out of `pending`.
    advance(2 * 60 * 60 * 1000);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PAYMENTS_COUNTDOWN_TICK_MS + 1);
    });
    expect(hook.result.current.openStatus?.state).toBe('expired');

    // Then someone pays the code they kept: the chain knows no expiry.
    findSettlement.mockResolvedValue(settlement);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PAYMENTS_STATUS_POLL_MS + 1);
    });

    expect(hook.result.current.open?.status).toBe('paid');
    expect(hook.result.current.openStatus?.state).toBe('paid');
  });
});

describe('a request paid with more than was asked', () => {
  it('shows what arrived', async () => {
    const findSettlement = vi.fn().mockResolvedValue({
      signature: 'sig',
      payer: RECIPIENT,
      blockTime: null,
      receivedAtomic: '1500000',
    });
    const { hook } = setup(findSettlement);
    act(() => hook.result.current.ask.form.amountCard.onChangeValue('1'));
    await act(() => hook.result.current.create());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PAYMENTS_STATUS_POLL_MS + 1);
    });

    const received = hook.result.current.openStatus?.rows.find((row) => row.key === 'received');
    expect(received?.value).toBe('1.50 USDC');
  });
});
