/**
 * useAmountShortcuts — the 25 / 50 / 75 / Max fills under an amount card
 * (CORE 05), on Send, both twins. One hook so the call
 * sites share the truncation and the selection rule:
 *
 * A fill stays lit — the chip and the amount card take the accent — until
 * the user types over it (owner ruling 2026-09-11). Route the field's own
 * edits through `onAmountChange` so a typed digit clears the selection.
 *
 * @module hooks/useAmountShortcuts
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChipOption } from '../types/ui/chip';
import { fromBaseUnits, toBaseUnits } from '../utils/decimals';

/** Whole percents of the balance, so a fill is computed on integers; `100` is MAX. */
export const AMOUNT_SHORTCUTS = [
  { key: '25', percent: 25 },
  { key: '50', percent: 50 },
  { key: '75', percent: 75 },
  { key: 'max', percent: 100 },
] as const;

export type AmountShortcutKey = (typeof AMOUNT_SHORTCUTS)[number]['key'];

export interface UseAmountShortcutsParams {
  /** The balance the fills divide; `undefined` disables every fill. */
  balance: number | undefined;
  /** Token decimals the fill is truncated to (never rounded up past the balance). */
  decimals: number | undefined;
  /**
   * Receives every amount the field shows. A fill also names itself, so the
   * send can tell Max — the whole balance — from an amount that happens to
   * equal it.
   */
  setAmount: (amount: string, shortcut?: AmountShortcutKey) => void;
  /** Translated label for the whole-balance fill. */
  maxLabel: string;
  /**
   * What a send of this token pays out of this same balance (a Bitcoin fee).
   * A fill never exceeds the balance minus it, so Max is the most that can
   * actually be sent. `undefined` while unknown, or when the fee is paid in
   * another token.
   */
  reserve?: number;
}

export interface UseAmountShortcutsResult {
  options: ChipOption[];
  /** The lit fill, or `''` when the amount is the user's own. */
  selected: string;
  /** Apply a fill: sets the amount and lights the chip. */
  select: (key: string) => void;
  /** The amount field's `onChange`: sets the amount and clears the fill. */
  onAmountChange: (amount: string) => void;
}

export function useAmountShortcuts({
  balance,
  decimals,
  setAmount,
  maxLabel,
  reserve,
}: UseAmountShortcutsParams): UseAmountShortcutsResult {
  const [selected, setSelected] = useState('');

  const options = useMemo<ChipOption[]>(
    () =>
      AMOUNT_SHORTCUTS.map((shortcut) => ({
        key: shortcut.key,
        label: shortcut.key === 'max' ? maxLabel : `${shortcut.key}%`,
      })),
    [maxLabel]
  );

  const fill = useCallback(
    (key: string): string | null => {
      const option = AMOUNT_SHORTCUTS.find((shortcut) => shortcut.key === key);
      if (!option || balance === undefined || !(Number.isFinite(balance) && balance >= 0)) {
        return null;
      }
      // On integers, so the fill never loses its last unit to floating point
      // (1.15 * 1e6 is 1149999.9999999998).
      const places = decimals ?? 9;
      const whole = toBaseUnits(balance, places);
      const share = (whole * BigInt(option.percent)) / 100n;
      const sendable = whole - toBaseUnits(reserve && reserve > 0 ? reserve : 0, places);
      const units = share < sendable ? share : sendable;
      return fromBaseUnits(units > 0n ? units : 0n, places);
    },
    [balance, decimals, reserve]
  );

  const select = useCallback(
    (key: string) => {
      const amount = fill(key);
      if (amount === null) return;
      setAmount(amount, key as AmountShortcutKey);
      setSelected(key);
    },
    [fill, setAmount]
  );

  // The fee is estimated only once the field holds an amount, so it arrives
  // after the tap: a fill still lit is recomputed against it.
  useEffect(() => {
    if (!selected) return;
    const amount = fill(selected);
    if (amount !== null) setAmount(amount, selected as AmountShortcutKey);
    // Only a change of the fee refills; the tap itself already filled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reserve]);

  const onAmountChange = useCallback(
    (amount: string) => {
      setSelected('');
      setAmount(amount);
    },
    [setAmount]
  );

  return { options, selected, select, onAmountChange };
}
