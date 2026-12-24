/**
 * useSettledPaymentLink — read a `solana:` payment link once it stops changing.
 *
 * The recipient field takes a pasted payment link as well as an address. Text
 * does not always arrive whole: a hardware keyboard, the simulator, an
 * accessibility tool or a person typing all deliver it a character at a time.
 * Reading the link on every change acted on whatever prefix had arrived — a
 * request for `amount=1` on the way to `amount=10`, a request without the memo
 * that comes after it.
 *
 * So the link is read only after the text has been still for `delayMs`. Plain
 * addresses are not this hook's business; the address validator judges them
 * with its own debounce.
 *
 * @module hooks/useSettledPaymentLink
 */

import { useEffect, useRef } from 'react';
import { readSettledPaymentLink, type SettledPaymentLink } from '../blockchain';
import type { BlockchainType } from '../config';

/** Long enough to outlast keystroke-by-keystroke delivery, short enough to feel immediate. */
export const PAYMENT_LINK_SETTLE_MS = 400;

/**
 * Calls `onSettled` with what the link asks for, read for `activeChain`, once
 * a `solana:` link has stopped changing for `delayMs`. Any further change
 * cancels the pending call.
 */
export function useSettledPaymentLink(
  text: string,
  activeChain: BlockchainType,
  onSettled: (outcome: SettledPaymentLink) => void,
  delayMs: number = PAYMENT_LINK_SETTLE_MS
): void {
  // Read through refs: the timer is armed by the text, never by a re-created
  // callback or a change of chain, or a link already read would be read again.
  const onSettledRef = useRef(onSettled);
  const activeChainRef = useRef(activeChain);
  useEffect(() => {
    onSettledRef.current = onSettled;
    activeChainRef.current = activeChain;
  }, [onSettled, activeChain]);

  useEffect(() => {
    const trimmed = text.trim();
    if (!/^solana:/i.test(trimmed)) return undefined;

    const timer = setTimeout(
      () => onSettledRef.current(readSettledPaymentLink(trimmed, activeChainRef.current)),
      delayMs
    );
    return () => clearTimeout(timer);
  }, [text, delayMs]);
}
