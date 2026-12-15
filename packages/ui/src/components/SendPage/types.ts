import type {
  BlockchainAccount,
  BlockchainType,
  NetworkId,
  NftData,
  RecipientCheckAccess,
  SendFailurePropsBase,
  SendStep,
  SendToken,
} from '@salmon/shared';

export type { SendStep, SendToken };

/**
 * SendPage — the four send screens as one component (the DOM has no route
 * stack). The host hands it what mobile's `SendFlowProvider` reads from the
 * accounts context; the flow's state lives inside.
 */
export interface SendPageProps {
  /** Available tokens from useBalance */
  tokens: SendToken[];
  /** Blockchain type for address validation and transfer routing */
  blockchain: BlockchainType;
  /** The active network, for the queries a step runs of its own. */
  networkId: NetworkId | null;
  /** The account that signs — the active one, or the NFT's owner. */
  account: BlockchainAccount;
  /**
   * A collectible instead of a token: the flow becomes mobile's
   * `nft/[id]/send` — recipient, review, receipt — with no amount step.
   */
  nft?: NftData | null;
  /** The token the flow opens on, when a token's detail sent the user here. */
  initialTokenAddress?: string;
  /** Leave the flow */
  onBack: () => void;
  /** Callback when the transfer completes and the receipt is acknowledged */
  onSuccess?: (txId: string) => void;
  /** Whether token data is still loading */
  loading?: boolean;
  /**
   * Reports whether the flow currently owns the screen: true once the
   * transaction has been signed and while its outcome is being reported.
   * Hosts use it to disable navigation that would discard that report.
   */
  onFlowLockChange?: (locked: boolean) => void;
  /**
   * The browser's side of Noventia's recipient check: the optional host
   * permission, asked for from the tap that opens the review.
   */
  recipientCheckAccess?: RecipientCheckAccess;
}

/** The DOM half of `SendFailurePropsBase`: nothing platform-specific to add. */
export type SendFailureProps = SendFailurePropsBase;
