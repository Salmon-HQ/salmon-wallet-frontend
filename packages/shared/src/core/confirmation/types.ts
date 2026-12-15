/**
 * core/confirmation — the contract between a Powerup and the confirmation
 * screen core renders before anything is signed (spec 027 §2).
 *
 * A Powerup proposes; it never signs. The proposal carries the unsigned bytes
 * and everything the user must see to decide: what leaves and what arrives,
 * every fee as its own line, who routed it, and how long the quote holds.
 * Every string here is already in the user's language — the Powerup resolves
 * its own copy, core only lays it out.
 */
import type { SolanaNetworkId } from '../../types/blockchain';
import type { DeclaredTransactionEffects } from '../verify';

/** One side of the exchange graphic: the token being sent or received. */
export interface ExchangeSide {
  /** Microcopy above the side (e.g., "You Send", "You Receive (estimated)") */
  label: string;
  /** Token logo URL; the symbol renders as fallback when missing */
  logo?: string;
  /** Token symbol, used for the logo fallback */
  symbol: string;
  /** Amount with symbol (e.g., "0.009 SOL") */
  amount: string;
  /** USD equivalent (e.g., "~$84.65") */
  usdValue?: string;
  /** Whether the amount is being recalculated */
  pendingAmount?: boolean;
  /** Whether the USD equivalent is being recalculated */
  pendingUsdValue?: boolean;
  /**
   * Render this side's amount one rank up (success receipts give the
   * received amount the greater hierarchy).
   */
  emphasis?: boolean;
}

/** One row of the confirmation's detail card. */
export interface ConfirmationRow {
  label: string;
  value: string;
  /** True while a refresh may change this value; fixed rows never set it. */
  pending?: boolean;
  /** Sets the value under its label and lets it wrap: for a sentence that must be read whole. */
  stacked?: boolean;
}

export interface ConfirmationWarning {
  title: string;
  /** Omitted when the title says all there is to say. */
  body?: string;
}

/** What the confirmation screen shows. */
export interface ProposalDisplay {
  /** The screen title, e.g. "Memo Review". */
  title: string;
  /** Sent → received graphic; the protagonist of an exchange. */
  exchange?: {
    send: ExchangeSide;
    receive: ExchangeSide;
  };
  /** Always-visible rows: the Salmon fee, the route's fee, and whatever the Powerup adds. */
  rows: ConfirmationRow[];
  /** Rows folded behind the "Details" disclosure. */
  advancedRows?: ConfirmationRow[];
  /** Provider attribution rendered verbatim, e.g. "Powered by 0x". */
  attribution?: string;
  /** Who made the Powerup, shown beside the attribution (spec 029 §5.1). */
  contributor?: { name: string; url: string };
  warning?: ConfirmationWarning;
  /**
   * What the receipt shows once core has signed: its own title and the two
   * lines the exchange keeps. The Powerup resolves this copy like the rest of
   * the proposal; core only lays it out. Without it the receipt falls back to
   * `title`, which is the review's wording.
   */
  receipt?: {
    title: string;
    /** Effective rate line, e.g. "1 USDC ≈ 0.0127 SOL". */
    rate?: string;
    /** The Salmon fee as a rate, e.g. "0.85%". */
    fee?: string;
  };
  /** The wave wait's title while core signs and broadcasts, e.g. "Sending memo". */
  pendingTitle: string;
  /** Amounts and symbols only, e.g. `1.5 SOL → 210 USDC`. */
  pendingSubtitle?: string;
  /**
   * Who asks, drawn above the rows: name, icon (rendered only when `https:`,
   * otherwise the placeholder) and the domain the user can check.
   */
  requester?: { name: string; icon?: string | null; domain: string };
  /** Confirm must be held, not tapped (the dApp hold cases). */
  requiresHold?: boolean;
  /** Confirm cannot be pressed (e.g. not enough SOL for the network fee). */
  confirmDisabled?: boolean;
}

/** What every proposal kind carries, whoever built its bytes. */
interface ProposalBase {
  /** Identity of this build: a new proposal from `refresh` has a new id. */
  id: string;
  networkId: SolanaNetworkId;
  /** ISO timestamp after which the transaction must be rebuilt. */
  expiresAt?: string;
  /** Asked before confirming; `true` sends the press to `refresh` instead of signing. */
  isStale?: () => Promise<boolean>;
  display: ProposalDisplay;
  /**
   * How the pending-activity banner reports this transaction once signed.
   * Core records the confirmed signature there the moment the receipt shows;
   * without this, the signature is not reported in the banner at all.
   */
  pending?: {
    kind: 'send';
    /** Amounts and symbols only — rendered verbatim beside translated copy. */
    summary?: string;
  };
  /**
   * How each signing attempt ended: `true` once the network confirmed it,
   * `false` when signing or sending failed. Backing out is not an attempt, and
   * an unknown outcome (sent, but the network never answered) calls nothing.
   * Core ignores whatever this throws, so it never changes what is signed or
   * what the user sees.
   */
  onOutcome?: (success: boolean) => void;
}

/**
 * An unsigned transaction and its rendering. `refresh` returns a new proposal
 * for the same intent — called when the quote expired before the user
 * confirmed, or when they ask for a fresh one.
 */
export interface TransactionProposal extends ProposalBase {
  /** Base64 unsigned transaction, wire format. */
  transaction: string;
  /**
   * What this transaction may do: the programs the Powerup's manifest declares
   * and, where the flow knows them, the accounts it must name. Core checks the
   * bytes against this before signing, so a build that disagrees with the
   * screen is refused rather than confirmed.
   */
  expect: DeclaredTransactionEffects;
  refresh?: () => Promise<TransactionProposal>;
}

/**
 * A transaction someone else built and may already have signed (a Solana Pay
 * merchant and its fee sponsor, spec 043). Core only: a Powerup's door
 * refuses it. Signed byte-for-byte as received, in the `signer` slot only.
 */
export interface ReceivedTransactionProposal extends ProposalBase {
  source: 'received';
  /** Base64 wire transaction, signatures included. */
  transaction: string;
  /** The only address that may sign: the one the transaction was requested for. */
  signer: string;
  refresh?: () => Promise<ReceivedTransactionProposal>;
}

/** Either kind, as core parks and signs it. */
export type AnyTransactionProposal = TransactionProposal | ReceivedTransactionProposal;

export interface SignedResult {
  /** The confirmed signature. */
  signature: string;
}

/** The user backed out of the confirmation. */
export class SignatureRequestCancelledError extends Error {
  constructor() {
    super('transaction.errors.cancelled');
    this.name = 'SignatureRequestCancelledError';
  }
}

/** No signing account for the proposal's network, or a watch-only one. */
export class NoSigningAccountError extends Error {
  constructor() {
    super('transaction.errors.watchOnlyAccount');
    this.name = 'NoSigningAccountError';
  }
}
