import type { Testable } from './testable';

/**
 * One path the scan found funded and nobody holds yet.
 *
 * The derivation index is carried because the import needs it; it is never
 * shown — a user reads wallets by name, not by position in a tree.
 */
export interface DerivedAccountFind {
  /** Derivation index the wallet would be created at. Never rendered. */
  index: number;
  /** Receive address on the network the find was made on. */
  address: string;
  /** Native balance already formatted for that network, e.g. "0.0500 SOL". */
  balanceFormatted: string;
  /** Token positions with a balance on the path, native excluded. */
  tokenCount: number;
}

/**
 * The sheet that asks which of a seed's funded paths become wallets.
 *
 * One state, so it is a sheet and not a screen (DESIGN.md §Sheets): a list of
 * what the scan found, and two ways to answer. Nothing here can turn into
 * another surface.
 */
export interface DerivedAccountsSheetPropsBase extends Testable {
  visible: boolean;
  /**
   * A scan the user asked for is running; the sheet shows the wait instead of
   * finds — no list, no buttons, and no way out until it answers.
   */
  scanning: boolean;
  /** The paths found. Empty is a real state: a rescan that found nothing. */
  finds: DerivedAccountFind[];
  /** The chosen derivation indexes — one wallet each. */
  onImport: (indexes: number[]) => void;
  /** "Not now", and every other way out of the sheet. */
  onDismiss: () => void;
}
