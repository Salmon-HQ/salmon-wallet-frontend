import type { FactsCardRow } from './facts-card';
import type { Testable } from './testable';

/** One stake account as the detail screen's facts card (spec 038). */
export interface StakeAccountCard {
  key: string;
  title: string;
  rows: FactsCardRow[];
}

/**
 * The stake accounts detail (spec 038): a facts card per stake account, or
 * the loading, empty and error states (`stakeAccountsBlocks`). Read by the
 * DOM page; the mobile route builds the same blocks from the same hook.
 */
export interface StakeAccountsBodyPropsBase extends Testable {
  state: 'loading' | 'error' | 'empty' | 'ready';
  /** From `useStakeAccountsScreen`. */
  cards: StakeAccountCard[];
  onRetry: () => void;
}
