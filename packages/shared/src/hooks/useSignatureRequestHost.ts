/**
 * What a platform's confirmation host renders from: the parked proposal, the
 * seconds its quote has left, and the three controls. The countdown and the
 * "expired → rebuild before signing" rule live here once, so both twins
 * behave the same.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import i18n from 'i18next';
import { buildConfirmationReceipt, useSignatureRequestContext } from '../core';
import type {
  ConfirmationReceiptView,
  PendingSignatureRequest,
  SignatureRequestReceipt,
} from '../core';

export interface SignatureRequestHost {
  request: PendingSignatureRequest | null;
  /** The signed outcome to show, once the wave has left. */
  receipt: SignatureRequestReceipt | null;
  /** What the receipt draws for `receipt`; `null` while there is none. */
  receiptView: ConfirmationReceiptView | null;
  /** A request or a receipt is up. */
  isOpen: boolean;
  /** The request on review is being signed. */
  isSigning: boolean;
  /** Whole seconds until `expiresAt`; `null` when the proposal never expires. */
  secondsLeft: number | null;
  /** True while a refreshed proposal is being built. */
  refreshing: boolean;
  /** The confirm control's label: "Confirm (12)", "Refresh Quote" once expired, or "Close" after an unknown outcome. */
  confirmLabel: string;
  /** Confirm, rebuild first when the quote expired, or only close after an unknown outcome: never sign again. */
  confirmOrRefresh: () => Promise<void>;
  cancel: () => void;
  /** The receipt's one button: close the window, hand the Powerup back. */
  dismissReceipt: () => void;
}

function secondsUntil(expiresAt: string | undefined, now: number): number | null {
  if (!expiresAt) return null;
  const at = Date.parse(expiresAt);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.ceil((at - now) / 1000));
}

export function useSignatureRequestHost(): SignatureRequestHost {
  const { pending, receipt, confirm, cancel, dismissReceipt, refresh, refreshStale, heldRequest } =
    useSignatureRequestContext();
  /** A press is between its first wait and its end: further presses do nothing. */
  const pressingRef = useRef(false);
  const expiresAt = pending?.proposal.expiresAt;
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!expiresAt) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  const secondsLeft = useMemo(() => secondsUntil(expiresAt, now), [expiresAt, now]);
  const expired = secondsLeft === 0;

  const confirmOrRefresh = useCallback(async () => {
    if (!pending || pressingRef.current) return;
    // The last attempt may have landed: another press must never sign again.
    if (pending.unresolved) {
      cancel();
      return;
    }
    // Taken before any wait: this press acts on this request or on nothing,
    // and a second press waits for it to end.
    const pressed = heldRequest() ?? undefined;
    const stillPressed = () => heldRequest() === pressed;
    pressingRef.current = true;
    try {
      if (expired) {
        // A build that has run out is not signable. When the Powerup can rebuild
        // it, the press rebuilds; when it cannot, the press dismisses. What it
        // must never do is sign the stale transaction — the button said "Refresh
        // Quote" and signed the old bytes anyway, so the press the user meant as
        // "rebuild this" was the press that authorised it.
        if (!pending.proposal.refresh) {
          cancel();
          return;
        }

        setRefreshing(true);
        try {
          await refresh();
        } finally {
          setRefreshing(false);
        }
        return;
      }
      const { isStale } = pending.proposal;
      if (isStale) {
        // Bytes past their lifetime are never signed: they are rebuilt, and the
        // same press signs only when the rebuilt review is the one the user saw.
        // A check that cannot answer counts as stale. The press shows as
        // busy from here: the check is a network wait too.
        setRefreshing(true);
        let unchanged = true;
        try {
          const stale = await isStale().catch(() => true);
          if (!stillPressed()) return;
          if (stale) {
            if (!pending.proposal.refresh) {
              cancel();
              return;
            }
            unchanged = await refreshStale(pressed);
          }
        } finally {
          setRefreshing(false);
        }
        if (!unchanged) return;
      }
      await confirm(pressed);
    } finally {
      pressingRef.current = false;
    }
  }, [pending, expired, refresh, refreshStale, confirm, cancel, heldRequest]);

  const confirmLabel = useMemo(() => {
    if (pending?.unresolved) return i18n.t('actions.close', { defaultValue: 'Close' });
    if (expired) {
      return pending?.proposal.refresh
        ? i18n.t('confirmation.refreshQuote', { defaultValue: 'Refresh Quote' })
        : i18n.t('confirmation.expiredDismiss', { defaultValue: 'Expired — Dismiss' });
    }
    if (secondsLeft === null) return i18n.t('confirmation.confirm', { defaultValue: 'Confirm' });
    return i18n.t('confirmation.confirmCountdown', {
      seconds: secondsLeft,
      defaultValue: 'Confirm ({{seconds}})',
    });
  }, [expired, pending, secondsLeft]);

  const receiptView = useMemo(
    () => (receipt ? buildConfirmationReceipt(receipt) : null),
    [receipt]
  );

  return {
    request: pending,
    receipt,
    receiptView,
    isOpen: pending !== null || receiptView !== null,
    isSigning: pending?.phase === 'signing',
    secondsLeft,
    refreshing,
    confirmLabel,
    confirmOrRefresh,
    cancel,
    dismissReceipt,
  };
}
