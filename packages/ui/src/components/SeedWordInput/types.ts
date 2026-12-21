/**
 * SeedWordInput types, on the DOM — the shared contract plus the DOM's focus
 * and key-event hooks. The mobile twin reads the same `SeedWordInputPropsBase`.
 */
import type { SeedWordInputPropsBase, SeedWordValidationState } from '@salmon/shared';

export type ValidationState = SeedWordValidationState;

export interface SeedWordInputProps extends SeedWordInputPropsBase {
  /** Handle to focus this box from a grid that owns the focus order. */
  inputRef?: React.Ref<HTMLInputElement>;
  /** Raw key events — a grid uses this to move back on backspace. */
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  /** Whole-blob paste, so the grid can distribute it across every box. */
  onPasteText?: (text: string) => void;
}
