/**
 * Props for the PendingActivityBanner (base - platform-agnostic).
 *
 * The banner is the visible half of the pending-transaction system: the shared
 * state survives navigation, lock and restart, and this is where the user can
 * see that it did.
 */
import type { SignatureOutcome } from '../../blockchain/solana/signature-status';

export type PendingActivityKind = 'send';

export interface PendingActivityItem {
  /** Stable identity: a signature. */
  id: string;
  kind: PendingActivityKind;
  /** The type `PendingTransactionStatus` stands for, so the row and the context stay in step. */
  status: SignatureOutcome;
  /**
   * Amounts, symbols or a reference id — never prose, so it can sit beside
   * translated copy without needing translation itself.
   */
  detail?: string;
  /** Whether the user may clear this row. */
  dismissible: boolean;
}

export interface PendingActivityBannerPropsBase<TStyle> {
  /** Rows to show, in-flight and recently resolved. Empty renders nothing. */
  items: readonly PendingActivityItem[];
  /** Clear an acknowledged row. */
  onDismiss: (id: string) => void;
  /** Additional styles */
  style?: TStyle;
}
