/**
 * SeedWordInput types, on native — the shared contract plus native's focus and
 * key-event hooks. The DOM twin reads the same `SeedWordInputPropsBase`.
 */
import type { SeedWordInputPropsBase } from '@salmon/shared';
import type { Ref } from 'react';
import type { TextInputInstance, TextInputKeyPressEvent } from 'react-native';

export interface SeedWordInputProps extends SeedWordInputPropsBase {
  /** Handle to focus this box from a grid that owns the focus order. */
  inputRef?: Ref<TextInputInstance>;
  /** Raw key events — a grid uses this to move back on backspace. */
  onKeyPress?: (event: TextInputKeyPressEvent) => void;
  /** Keyboard's return key. `next` by default. */
  returnKeyType?: 'next' | 'done';
}
