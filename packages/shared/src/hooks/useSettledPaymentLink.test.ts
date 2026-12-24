/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

import { PAYMENT_LINK_SETTLE_MS, useSettledPaymentLink } from './useSettledPaymentLink';

const RECIPIENT = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const LINK = `solana:${RECIPIENT}?amount=10&memo=order-12`;

describe('useSettledPaymentLink', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  // Text can arrive a character at a time. Reading each prefix acted on a
  // half-typed link: a request for 1 on the way to 10, one without its memo.
  it('reads a link once, whole, after it stops changing', () => {
    const onSettled = vi.fn();
    const { rerender } = renderHook(
      ({ text }) => useSettledPaymentLink(text, 'solana', onSettled),
      {
        initialProps: { text: '' },
      }
    );

    for (let end = 'solana:'.length; end <= LINK.length; end += 1) {
      rerender({ text: LINK.slice(0, end) });
      vi.advanceTimersByTime(50);
    }
    expect(onSettled).not.toHaveBeenCalled();

    vi.advanceTimersByTime(PAYMENT_LINK_SETTLE_MS);
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled).toHaveBeenCalledWith({
      kind: 'request',
      address: RECIPIENT,
      request: expect.objectContaining({ recipient: RECIPIENT, amount: '10', memo: 'order-12' }),
    });
  });

  it('reads the link for the active chain', () => {
    const onSettled = vi.fn();
    renderHook(() => useSettledPaymentLink(LINK, 'bitcoin', onSettled));

    vi.advanceTimersByTime(PAYMENT_LINK_SETTLE_MS);
    expect(onSettled).toHaveBeenCalledWith({
      kind: 'error',
      key: 'send.request.errors.notSolanaPay',
    });
  });

  it('does not read a settled link again when the chain changes', () => {
    const onSettled = vi.fn();
    const { rerender } = renderHook(
      ({ chain }: { chain: 'solana' | 'bitcoin' }) => useSettledPaymentLink(LINK, chain, onSettled),
      { initialProps: { chain: 'solana' } }
    );
    vi.advanceTimersByTime(PAYMENT_LINK_SETTLE_MS);
    expect(onSettled).toHaveBeenCalledTimes(1);

    rerender({ chain: 'bitcoin' });
    vi.advanceTimersByTime(PAYMENT_LINK_SETTLE_MS * 2);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('reads for the chain and with the callback of the latest render, at the first deadline', () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = renderHook(
      ({ chain, onSettled }: { chain: 'solana' | 'bitcoin'; onSettled: typeof first }) =>
        useSettledPaymentLink(LINK, chain, onSettled),
      { initialProps: { chain: 'solana', onSettled: first } }
    );
    vi.advanceTimersByTime(PAYMENT_LINK_SETTLE_MS - 100);

    rerender({ chain: 'bitcoin', onSettled: latest });
    vi.advanceTimersByTime(100);

    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
    expect(latest).toHaveBeenCalledWith({
      kind: 'error',
      key: 'send.request.errors.notSolanaPay',
    });
  });

  it('leaves anything that is not a payment link alone', () => {
    const onSettled = vi.fn();
    renderHook(() => useSettledPaymentLink(RECIPIENT, 'solana', onSettled));

    vi.advanceTimersByTime(PAYMENT_LINK_SETTLE_MS * 2);
    expect(onSettled).not.toHaveBeenCalled();
  });
});
