/**
 * @vitest-environment jsdom
 *
 * The strength bar's label: the translation of the strength when there is
 * one, otherwise the English word.
 */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PasswordStrengthBar } from './PasswordStrengthBar';

const translated = (key: string) => `translated:${key}`;
const untranslated = (key: string) => key;

describe('PasswordStrengthBar label', () => {
  afterEach(cleanup);

  it.each([
    ['weak', 'translated:password.strength.weak'],
    ['medium', 'translated:password.strength.medium'],
    ['strong', 'translated:password.strength.strong'],
  ] as const)('shows the translation for a %s password', (strength, label) => {
    render(<PasswordStrengthBar strength={strength} t={translated} />);

    expect(screen.getByText(label)).toBeTruthy();
  });

  it.each([
    ['weak', 'Weak'],
    ['medium', 'Medium'],
    ['strong', 'Strong'],
  ] as const)('shows the English word for a %s password with no translation', (strength, label) => {
    render(<PasswordStrengthBar strength={strength} t={untranslated} />);

    expect(screen.getByText(label)).toBeTruthy();
  });

  it('shows the English word without a translation function', () => {
    render(<PasswordStrengthBar strength="medium" />);

    expect(screen.getByText('Medium')).toBeTruthy();
  });
});
