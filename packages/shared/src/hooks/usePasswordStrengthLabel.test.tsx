/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePasswordStrengthLabel } from './usePasswordStrengthLabel';

const translated = (key: string) => `translated:${key}`;
const untranslated = (key: string) => key;

describe('usePasswordStrengthLabel', () => {
  it.each(['weak', 'medium', 'strong'] as const)('gives the translation for %s', (strength) => {
    const { result } = renderHook(() => usePasswordStrengthLabel(strength, translated));

    expect(result.current).toBe(`translated:password.strength.${strength}`);
  });

  it.each([
    ['weak', 'Weak'],
    ['medium', 'Medium'],
    ['strong', 'Strong'],
  ] as const)('gives the English word for %s when the translation is missing', (strength, word) => {
    const { result } = renderHook(() => usePasswordStrengthLabel(strength, untranslated));

    expect(result.current).toBe(word);
  });

  it('gives the English word without a translation function', () => {
    const { result } = renderHook(() => usePasswordStrengthLabel('strong'));

    expect(result.current).toBe('Strong');
  });

  it('follows the strength as it changes', () => {
    const { result, rerender } = renderHook(
      ({ strength }: { strength: 'weak' | 'strong' }) => usePasswordStrengthLabel(strength),
      { initialProps: { strength: 'weak' } }
    );

    rerender({ strength: 'strong' });

    expect(result.current).toBe('Strong');
  });
});
