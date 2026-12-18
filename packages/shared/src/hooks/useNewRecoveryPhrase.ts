import { useState } from 'react';
import { generateMnemonic } from '../crypto';

/**
 * A new 12-word recovery phrase for the create screens. Generated once, on
 * arrival, so the phrase shown and the phrase handed on are the same one
 * however the steps are re-entered.
 */
export function useNewRecoveryPhrase(): string {
  const [mnemonic] = useState<string>(() => generateMnemonic(128));
  return mnemonic;
}
