import type { RecipientInputPropsBase } from '@salmon/shared';

/** The mobile half of `RecipientInputPropsBase`: the contract plus the QR scan affordance. */
export interface RecipientInputProps extends RecipientInputPropsBase {
  onScanPress: () => void;
  scanLabel: string;
}
