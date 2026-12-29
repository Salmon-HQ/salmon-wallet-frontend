/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, fallback?: string) => fallback ?? key }),
}));

vi.mock('@salmon/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@salmon/shared')>()),
  markPaths: ['M0 0H1V1H0Z'],
}));

import { createSemantic, shadows, ThemeContext } from '@salmon/shared';
import type { ThemeContextValue } from '@salmon/shared';
import { DAppConnectApprovalView } from './DAppConnectApprovalView';
import { armApproval } from '../../../test/arm-approval';
import { APPROVE_ARM_MS } from '../../hooks/useApprovalArming';

function hexToRgb(hex: string): string {
  const value = hex.replace('#', '');
  return `rgb(${parseInt(value.slice(0, 2), 16)}, ${parseInt(value.slice(2, 4), 16)}, ${parseInt(value.slice(4, 6), 16)})`;
}

const ADDRESS = 'Fg6PaFpoAXY1WYzMFyBQ2GfKcVxVfpJTUAFEEeUMKzXf';

describe('DAppConnectApprovalView', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows the origin, the wallet address in full, and routes both buttons', () => {
    vi.useFakeTimers();
    const onApprove = vi.fn();
    const onReject = vi.fn();
    render(
      <DAppConnectApprovalView
        origin="https://app.example.com"
        appName="Example"
        address={ADDRESS}
        showOriginWarning
        onApprove={onApprove}
        onReject={onReject}
      />
    );

    expect(screen.getByText('Example')).toBeInTheDocument();
    expect(screen.getByText('app.example.com')).toBeInTheDocument();
    expect(screen.getByText('Fg6P...KzXf')).toBeInTheDocument();
    expect(screen.getByText(ADDRESS)).toBeInTheDocument();
    expect(screen.getByText('This origin does not use HTTPS.')).toBeInTheDocument();

    // Approve waits for the window to have been in front a moment; Deny never does.
    expect(screen.getByRole('button', { name: 'APPROVE' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'DENY' })).not.toBeDisabled();
    armApproval();

    fireEvent.click(screen.getByRole('button', { name: 'APPROVE' }));
    fireEvent.click(screen.getByRole('button', { name: 'DENY' }));
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledTimes(1);
  });

  // A page can ask for keys pressed in a rhythm, as it can for clicks. A key
  // press reaches Approve only after Approve has held the focus a moment, and
  // only when the press began after it got the focus.
  it('takes a key press only after Approve has held the focus for the arming delay', () => {
    vi.useFakeTimers();
    render(
      <DAppConnectApprovalView
        origin="https://app.example.com"
        address={ADDRESS}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />
    );
    armApproval();
    const approve = screen.getByTestId('dapp-approve-button');

    act(() => approve.focus());
    expect(fireEvent.keyDown(approve, { key: 'Enter' })).toBe(false);
    expect(fireEvent.keyUp(approve, { key: 'Enter' })).toBe(false);

    act(() => vi.advanceTimersByTime(APPROVE_ARM_MS));
    expect(fireEvent.keyDown(approve, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(approve, { key: ' ' })).toBe(true);
    expect(fireEvent.keyUp(approve, { key: ' ' })).toBe(true);
  });

  it('opens with the focus on its title, and that alone never turns Approve on', () => {
    vi.useFakeTimers();
    render(
      <DAppConnectApprovalView
        origin="https://app.example.com"
        address={ADDRESS}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />
    );
    const title = screen.getByTestId('approval-title');
    expect(document.activeElement).toBe(title);

    act(() => vi.advanceTimersByTime(APPROVE_ARM_MS * 10));
    expect(screen.getByTestId('dapp-approve-button')).toBeDisabled();

    // Sent behind and brought back: the browser hands the focus to the title
    // again, and the window has been in front long enough once more.
    act(() => {
      window.dispatchEvent(new Event('blur'));
      title.blur();
      window.dispatchEvent(new Event('focus'));
      title.focus();
    });
    act(() => vi.advanceTimersByTime(APPROVE_ARM_MS * 10));
    act(() => {
      title.blur();
      title.focus();
    });
    expect(screen.getByTestId('dapp-approve-button')).toBeDisabled();

    // Tab reaches Deny, the first control: that is a person in the window.
    act(() => screen.getByTestId('dapp-reject-button').focus());
    expect(screen.getByTestId('dapp-approve-button')).not.toBeDisabled();
  });

  it('tells assistive technology how to turn a waiting Approve on', () => {
    vi.useFakeTimers();
    render(
      <DAppConnectApprovalView
        origin="https://app.example.com"
        address={ADDRESS}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />
    );
    const approve = screen.getByTestId('dapp-approve-button');

    const hint = document.getElementById(approve.getAttribute('aria-describedby') ?? '');
    expect(hint).toHaveTextContent('move the pointer onto it or move the keyboard focus');

    armApproval();
    expect(approve).not.toHaveAttribute('aria-describedby');
  });

  // Trust is per origin: another port or plain http on the same host is
  // another site, and the screen must not make it look like the trusted one.
  it('shows the scheme and port of an origin that does not use the defaults', () => {
    render(
      <DAppConnectApprovalView
        origin="http://localhost:3000"
        address={ADDRESS}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />
    );

    expect(screen.getByTestId('dapp-origin')).toHaveTextContent('http://localhost:3000');
  });

  it('stands on bedrock in the live mode with the mark in the brand accent', () => {
    const light = createSemantic('light');
    const value = {
      mode: 'light',
      preference: 'light',
      setPreference: async () => undefined,
      semantic: light,
      shadows,
      ready: true,
    } as unknown as ThemeContextValue;

    render(
      <ThemeContext.Provider value={value}>
        <DAppConnectApprovalView
          origin="https://app.example.com"
          onApprove={vi.fn()}
          onReject={vi.fn()}
        />
      </ThemeContext.Provider>
    );

    expect(screen.getByTestId('dapp-connect-approval').style.backgroundColor).toBe(
      hexToRgb(light.surface.bedrock)
    );
    expect(screen.getByTestId('brand-mark').getAttribute('fill')).toBe(light.accent.fill);
  });
});
