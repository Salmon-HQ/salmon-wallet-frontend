/**
 * @vitest-environment jsdom
 *
 * The default path out of a destructive sheet must be the one that destroys
 * nothing. These assertions are about order and weight, not colour — the
 * colour half of the rule is asserted on the tokens themselves, in
 * `packages/shared/src/theme/contrast.test.ts`.
 */

import React from 'react';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderInMode } from '../../../test/render-in-mode';
import { ConfirmDialog } from './ConfirmDialog';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
}));

function stubMatchMedia() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderConfirm(
  isDanger: boolean,
  extra: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}
) {
  stubMatchMedia();
  const onConfirm = vi.fn();
  renderInMode(
    'dark',
    <ConfirmDialog
      visible
      onClose={vi.fn()}
      onConfirm={onConfirm}
      isDanger={isDanger}
      title="Reset Wallet"
      message="This erases every wallet on this device."
      cancelText="Cancel"
      confirmText="Delete All Data"
      confirmTestID="confirm"
      {...extra}
    />
  );
  return {
    cancel: screen.getByRole('button', { name: 'Cancel' }),
    confirm: screen.getByTestId('confirm'),
    onConfirm,
  };
}

describe('ConfirmDialog: the safe path is the default one', () => {
  it('puts Cancel ahead of the destructive action in reading and tab order', () => {
    const { cancel, confirm } = renderConfirm(true);
    // Node.DOCUMENT_POSITION_FOLLOWING — confirm comes after cancel.
    expect(cancel.compareDocumentPosition(confirm) & 4).toBeTruthy();
  });

  it('puts the ordinary confirmation last, as the primary', () => {
    const { cancel, confirm } = renderConfirm(false);
    expect(cancel.compareDocumentPosition(confirm) & 4).toBeTruthy();
  });

  it('states the danger with a glyph as well as with colour', () => {
    renderConfirm(true);
    expect(screen.getByTestId('confirm-dialog').querySelector('svg')).toBeTruthy();
  });

  it('is a sheet, on the <dialog> element', () => {
    renderConfirm(true);
    expect(screen.getByTestId('confirm-dialog').tagName).toBe('DIALOG');
  });

  it('confirms through the password gate when one is required', async () => {
    const validatePassword = vi.fn((password: string) => Promise.resolve(password === 'ok-000'));
    const { onConfirm } = renderConfirm(false, { requirePassword: true, validatePassword });

    fireEvent.change(screen.getByTestId('confirm-dialog-password'), {
      target: { value: 'wrong-000' },
    });
    fireEvent.click(screen.getByTestId('confirm'));
    await waitFor(() => expect(screen.getByText('Invalid password')).toBeTruthy());
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId('confirm-dialog-password'), {
      target: { value: 'ok-000' },
    });
    fireEvent.click(screen.getByTestId('confirm'));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('ok-000'));
  });

  // DESIGN.md §Sheets: a sheet has no Close button. One that only reports
  // something leaves the way every sheet does — Escape or the backdrop.
  it('draws no buttons on an acknowledge-only sheet', () => {
    stubMatchMedia();
    renderInMode(
      'dark',
      <ConfirmDialog
        visible
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        acknowledgeOnly
        title="Something failed"
        message="Nothing to do here."
      />
    );
    expect(screen.getByText('Nothing to do here.')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  // Who is asking, with what, comes before what confirming does.
  it('draws the detail above the message', () => {
    renderConfirm(false, { children: <p>Site</p> });
    const site = screen.getByText('Site');
    const message = screen.getByTestId('confirm-dialog-message');
    expect(site.compareDocumentPosition(message) & 4).toBeTruthy();
  });

  // The Bedrock Rule: an approval never shows the page through itself.
  it('stands on opaque bedrock when asked to, and on the thermocline otherwise', () => {
    renderConfirm(false, { bedrock: true });
    expect(screen.getByTestId('confirm-dialog-bedrock')).toBeTruthy();
    cleanup();
    renderConfirm(false);
    expect(screen.queryByTestId('confirm-dialog-bedrock')).toBeNull();
  });

  it('stays open and announces its error text when the action fails', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onClose = vi.fn();
    renderConfirm(false, {
      onClose,
      onConfirm: vi.fn().mockRejectedValue(new Error('not stored')),
      errorText: 'Could not save',
    });

    fireEvent.click(screen.getByTestId('confirm'));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Could not save'));
    expect(onClose).not.toHaveBeenCalled();
    quiet.mockRestore();
  });

  it('is announced by its title and its message', () => {
    renderConfirm(false);
    const dialog = screen.getByRole('dialog', { name: 'Reset Wallet' });
    const describedBy = dialog.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)?.textContent).toBe(
      'This erases every wallet on this device.'
    );
  });
});
