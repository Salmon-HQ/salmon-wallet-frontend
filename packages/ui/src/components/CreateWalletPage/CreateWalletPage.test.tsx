/**
 * @vitest-environment jsdom
 *
 * Creating a wallet: the optional copy of the new phrase goes through the
 * clipboard Salmon clears, and the screen says when it is cleared.
 */
import React from 'react';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderInMode } from '../../../test/render-in-mode';
import { CreateWalletPage } from './CreateWalletPage';

// The public BIP-39 test vector: no real phrase belongs in a test.
const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

// Where the phrase hook takes its generator from.
vi.mock('../../../../shared/src/crypto/mnemonic', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../shared/src/crypto/mnemonic')>()),
  generateMnemonic: () => PHRASE,
}));

afterEach(cleanup);

describe('CreateWalletPage steps', () => {
  // Warning, phrase, networks, password.
  it('draws the warning as step 1 of 4 and the phrase as step 2 of 4', () => {
    renderInMode('dark', <CreateWalletPage onComplete={vi.fn()} onBack={vi.fn()} />);

    let dots = screen.getByRole('progressbar');
    expect([dots.getAttribute('aria-valuenow'), dots.getAttribute('aria-valuemax')]).toEqual([
      '1',
      '4',
    ]);

    fireEvent.scroll(screen.getByText('wallet.create.messageBody').parentElement!);
    fireEvent.click(screen.getByTestId('seed-warning-continue-button'));

    dots = screen.getByRole('progressbar');
    expect([dots.getAttribute('aria-valuenow'), dots.getAttribute('aria-valuemax')]).toEqual([
      '2',
      '4',
    ]);
  });
});

describe('CreateWalletPage seed-phrase copy', () => {
  it('copies the phrase, counts down to the clear and holds the button until then', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    renderInMode('dark', <CreateWalletPage onComplete={vi.fn()} onBack={vi.fn()} />);

    // The warning step unlocks once its copy has been scrolled to the end.
    fireEvent.scroll(screen.getByText('wallet.create.messageBody').parentElement!);
    fireEvent.click(screen.getByTestId('seed-warning-continue-button'));
    expect(screen.getAllByText('wallet.create.hold_to_copy').length).toBeGreaterThan(0);

    // A keyboard activation commits the hold at once (detail 0).
    fireEvent.click(screen.getByTestId('create-copy-seed-button'), { detail: 0 });

    await waitFor(() => {
      expect(screen.getAllByText('wallet.create.copied_clears').length).toBeGreaterThan(0);
    });
    expect(writeText).toHaveBeenCalledWith(PHRASE);
    // No second copy until the countdown ends.
    expect((screen.getByTestId('create-copy-seed-button') as HTMLButtonElement).disabled).toBe(
      true
    );
  });
});
