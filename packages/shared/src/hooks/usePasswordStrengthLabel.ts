import { getPasswordStrengthLabel, type PasswordStrength } from '../crypto';

/** The word the strength bar shows beside its bars: translated, or English. */
export function usePasswordStrengthLabel(
  strength: PasswordStrength,
  t?: (key: string) => string
): string {
  return getPasswordStrengthLabel(strength, t);
}
