import type { SendFailurePropsBase } from '@salmon/shared';

/** The mobile half of `SendFailurePropsBase`: the contract plus the safe-area inset. */
export interface SendFailureProps extends SendFailurePropsBase {
  /** Bottom safe-area inset — the actions sit on the bottom edge. */
  bottomInset: number;
}
