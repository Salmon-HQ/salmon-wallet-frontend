/**
 * @vitest-environment jsdom
 *
 * The send flow's four steps, the verb between them, and the passage.
 *
 * The contract, mobile's: recipient → amount → review → receipt for a token;
 * recipient → review → receipt for a collectible; a step change sinks what
 * leaves and floats what arrives, the first step and the receipt excepted;
 * the wait holds the receipt back until its last wave has left; a failure
 * stays on the surface, and a broadcast whose outcome could not be
 * established is reported as unconfirmed, never as failed.
 *
 * The steps' own pixels are pinned by their suites; here they are recorders.
 */
import React from 'react';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider, createSemantic } from '@salmon/shared';

import { asRenderedColor, renderInMode } from '../../../test/render-in-mode';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

/** What the send hook reports this render. Mutable so a test can move it. */
const sendState = {
  status: 'idle' as string,
  settling: false,
  error: null as string | null,
  feeEstimateFailed: false,
};
const sendTransaction = vi.fn(async () => ({ txId: 'tx-1' }));
const sendNft = vi.fn(async () => ({ txId: 'nft-tx-1' }));

// The flow's state is the shared `useSendFlowState`, which reaches the
// transfer hook by its own module path — so the fake has to sit on that
// module, not only on the barrel the page imports from.
vi.mock('@salmon/shared/src/hooks/useSendTransaction', () => ({
  useSendTransaction: () => ({
    ...sendState,
    reset: vi.fn(),
    estimateFee: vi.fn(async () => null),
    sendTransaction,
  }),
}));

vi.mock('@salmon/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@salmon/shared')>()),
  useNftTransfer: () => ({ sendNft, settling: false, reset: vi.fn() }),
  getTransactionUrl: () => 'https://explorer.example/tx',
  getDefaultExplorer: () => 'explorer',
  classifyTransactionError: () => 'transaction.errors.generic',
}));

/** Every `transitionKey` / `floatMs` the page has handed the verb, in order. */
const verbProps: Array<{ transitionKey: string; floatMs?: number }> = [];

vi.mock('../SinkFloat', () => ({
  SinkFloat: ({
    transitionKey,
    floatMs,
    children,
  }: {
    transitionKey: string;
    floatMs?: number;
    children: React.ReactNode;
  }) => {
    verbProps.push({ transitionKey, floatMs });
    return <div data-testid="send-step-frame">{children}</div>;
  },
}));

/** What the recipient stub's paste reported last. */
let lastRequestOutcome: { ok: boolean } | null = null;

vi.mock('./StepRecipient', () => ({
  StepRecipient: ({
    onContinue,
    onRequest,
    nft,
  }: {
    onContinue: (r: { address: string }) => void;
    onRequest?: (request: {
      recipient: string;
      amount?: string;
      splToken?: string;
      references: string[];
    }) => { ok: boolean };
    nft?: unknown;
  }) => (
    <>
      <button
        data-testid={nft ? 'step-recipient-nft' : 'step-recipient'}
        onClick={() => onContinue({ address: 'recipient' })}
      />
      <button
        data-testid="step-recipient-request"
        onClick={() => {
          lastRequestOutcome =
            onRequest?.({ recipient: 'r', amount: '1', splToken: 'sol', references: [] }) ?? null;
        }}
      />
      <button
        data-testid="step-recipient-request-no-amount"
        onClick={() => {
          lastRequestOutcome =
            onRequest?.({ recipient: 'r', splToken: 'sol', references: [] }) ?? null;
        }}
      />
      <button
        data-testid="step-recipient-request-not-held"
        onClick={() => {
          lastRequestOutcome =
            onRequest?.({ recipient: 'r', amount: '1', splToken: 'usdc', references: [] }) ?? null;
        }}
      />
    </>
  ),
}));

vi.mock('./StepAmount', () => ({
  StepAmount: ({
    onReview,
    setAmount,
  }: {
    onReview: () => void;
    setAmount: (a: string) => void;
  }) => (
    <button
      data-testid="step-amount"
      onClick={() => {
        setAmount('1');
        onReview();
      }}
    />
  ),
}));

vi.mock('./StepReview', () => ({
  StepReview: ({
    onConfirm,
    nftError,
    request,
  }: {
    onConfirm: () => void;
    nftError?: string | null;
    request?: { locked: { amount: boolean } } | null;
  }) => (
    <button
      data-testid="step-review"
      data-nft-error={nftError ?? ''}
      data-request-locked={request ? String(request.locked.amount) : ''}
      onClick={onConfirm}
    />
  ),
}));

vi.mock('./StepSuccess', () => ({
  StepSuccess: ({ txId, nft }: { txId: string; nft?: unknown }) => (
    <div data-testid="step-success" data-tx={txId} data-nft={nft ? 'yes' : 'no'} />
  ),
}));

vi.mock('../LoadingScreen', () => ({
  // Stand-in that keeps the exit contract without a frame clock: it reports
  // `onExited` only when the test says the last wave has left.
  LoadingScreen: ({ visible, onExited }: { visible?: boolean; onExited?: () => void }) => (
    <div data-testid="send-wave-screen" data-visible={String(visible)}>
      <button data-testid="wave-last-front-gone" onClick={() => onExited?.()} />
    </div>
  ),
}));

vi.mock('../DepthBackground', () => ({ DepthBackground: () => null }));
vi.mock('../ScalesBackground', () => ({ ScalesBackground: () => null }));

const solToken = { address: 'sol', name: 'Solana', symbol: 'SOL', decimals: 9, uiAmount: 1 };
const account = { getReceiveAddress: () => 'sender', getNetworkId: () => 'solana-mainnet' };

const { SendPage } = await import('./SendPage');

/** What the verb was last told, which is what is on screen now. */
const lastVerb = () => verbProps[verbProps.length - 1];

const pageProps = () => ({
  tokens: [solToken] as never,
  blockchain: 'solana' as never,
  networkId: 'solana-mainnet' as never,
  account: account as never,
  onBack: vi.fn(),
});

const renderPage = (props: Record<string, unknown> = {}, mode: 'dark' | 'light' = 'dark') =>
  renderInMode(mode, <SendPage {...pageProps()} {...props} />);

/** The same tree the page was rendered in, so a rerender keeps its state. */
const wrapped = () => (
  <ThemeProvider systemScheme="dark">
    <SendPage {...pageProps()} />
  </ThemeProvider>
);

beforeEach(() => {
  verbProps.length = 0;
  lastRequestOutcome = null;
  sendState.status = 'idle';
  sendState.settling = false;
  sendState.error = null;
  sendTransaction.mockClear();
  sendNft.mockClear();
});

afterEach(() => {
  cleanup();
});

describe('SendPage — four steps, and the verb between them', () => {
  it('opens on the recipient with no entrance — the page is what arrives', () => {
    renderPage();
    expect(screen.getByTestId('step-recipient')).toBeTruthy();
    expect(lastVerb()).toEqual({ transitionKey: 'recipient', floatMs: 0 });
  });

  it('walks recipient → amount → review, floating each step that arrives', () => {
    renderPage();
    fireEvent.click(screen.getByTestId('step-recipient'));
    expect(screen.getByTestId('step-amount')).toBeTruthy();
    expect(lastVerb()).toEqual({ transitionKey: 'amount', floatMs: undefined });

    fireEvent.click(screen.getByTestId('step-amount'));
    expect(screen.getByTestId('step-review')).toBeTruthy();
    expect(lastVerb()).toEqual({ transitionKey: 'review', floatMs: undefined });
  });

  it('a pasted request with an amount goes straight to review, locked (spec 033 US3)', () => {
    renderPage();
    fireEvent.click(screen.getByTestId('step-recipient-request'));
    expect(lastRequestOutcome).toEqual({ ok: true, next: 'review' });
    expect(screen.getByTestId('step-review').getAttribute('data-request-locked')).toBe('true');
    expect(lastVerb()).toEqual({ transitionKey: 'review', floatMs: undefined });
  });

  it('a pasted request without an amount lands on the amount step', () => {
    renderPage();
    fireEvent.click(screen.getByTestId('step-recipient-request-no-amount'));
    expect(lastRequestOutcome).toEqual({ ok: true, next: 'amount' });
    expect(screen.getByTestId('step-amount')).toBeTruthy();
  });

  it('a request for a token the account does not hold stays on the recipient step', () => {
    renderPage();
    fireEvent.click(screen.getByTestId('step-recipient-request-not-held'));
    expect(lastRequestOutcome).toEqual({ ok: false, reason: 'tokenNotHeld' });
    expect(screen.getByTestId('step-recipient')).toBeTruthy();
    expect(screen.queryByTestId('step-review')).toBeNull();
  });

  it('the transfer of a pasted request carries its memo and references', async () => {
    renderPage();
    fireEvent.click(screen.getByTestId('step-recipient-request'));
    fireEvent.click(screen.getByTestId('step-review'));
    await vi.waitFor(() => expect(sendTransaction).toHaveBeenCalled());
    expect(sendTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ recipientAddress: 'r', amount: 1, references: [] })
    );
  });

  it('skips the amount for a collectible — recipient goes straight to review', () => {
    renderPage({ nft: { name: 'Fish #1', blockchain: 'solana', mint: 'm' } });
    fireEvent.click(screen.getByTestId('step-recipient-nft'));
    expect(screen.getByTestId('step-review')).toBeTruthy();
    expect(screen.queryByTestId('step-amount')).toBeNull();
  });

  it('sends the collectible through useNftTransfer, waits on the wave, then lands on the receipt', async () => {
    // A real send takes a round trip; one that settles in the same tick as
    // the phrase check would never show the wait at all.
    sendNft.mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(() => resolve({ txId: 'nft-tx-1' }), 0))
    );
    renderPage({ nft: { name: 'Fish #1', blockchain: 'solana', mint: 'm' } });
    fireEvent.click(screen.getByTestId('step-recipient-nft'));
    fireEvent.click(screen.getByTestId('step-review'));

    // The phrase check is awaited first, so the send starts a tick later.
    await vi.waitFor(() => expect(sendNft).toHaveBeenCalledTimes(1));
    // The wait covers the send; the receipt comes only once its last wave leaves.
    const wave = await screen.findByTestId('send-wave-screen');
    await vi.waitFor(() => expect(wave.getAttribute('data-visible')).toBe('false'));
    expect(screen.queryByTestId('step-success')).toBeNull();
    fireEvent.click(screen.getByTestId('wave-last-front-gone'));

    const receipt = await screen.findByTestId('step-success');
    expect(receipt.getAttribute('data-tx')).toBe('nft-tx-1');
    expect(receipt.getAttribute('data-nft')).toBe('yes');
    expect(sendTransaction).not.toHaveBeenCalled();
  });
});

describe('SendPage — the passage', () => {
  const reachReview = () => {
    const view = renderPage();
    fireEvent.click(screen.getByTestId('step-recipient'));
    fireEvent.click(screen.getByTestId('step-amount'));
    return view;
  };

  it('shows the wave wait while the transaction is in flight', () => {
    const { rerender } = reachReview();
    sendState.status = 'sending';
    rerender(wrapped());

    expect(screen.getByTestId('send-wave-screen').getAttribute('data-visible')).toBe('true');
    expect(screen.queryByTestId('step-success')).toBeNull();
  });

  it('holds the receipt back until the wait reports its last wave has left', async () => {
    const { rerender } = reachReview();
    sendState.status = 'sending';
    rerender(wrapped());

    // The transaction lands: the flow holds a txId, but the water is not calm.
    fireEvent.click(screen.getByTestId('step-review'));
    await vi.waitFor(() => expect(sendTransaction).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(screen.queryByTestId('step-success')).toBeNull();

    sendState.status = 'idle';
    rerender(wrapped());
    expect(screen.getByTestId('send-wave-screen').getAttribute('data-visible')).toBe('false');
    expect(screen.queryByTestId('step-success')).toBeNull();

    // Last front off the screen: only now does the receipt arrive, whole.
    fireEvent.click(screen.getByTestId('wave-last-front-gone'));
    const receipt = await screen.findByTestId('step-success');
    expect(receipt.getAttribute('data-tx')).toBe('tx-1');
    expect(lastVerb()).toEqual({ transitionKey: 'success', floatMs: 0 });
  });

  it('reports a failure on the surface the wait stood on, with retry and the way out', () => {
    const { rerender } = reachReview();
    sendState.status = 'failed';
    sendState.error = 'transaction.errors.generic';
    rerender(wrapped());

    expect(screen.getByTestId('send-failure-surface')).toBeTruthy();
    expect(screen.getByTestId('send-failure-title').textContent).toBe('transaction.sendFailed');
    expect(screen.getByTestId('send-failure-retry')).toBeTruthy();
    expect(screen.getByTestId('send-failure-dismiss')).toBeTruthy();
  });

  it('says "unconfirmed", never "failed", when the broadcast outcome is unknown', () => {
    const { rerender } = reachReview();
    sendState.status = 'failed';
    sendState.error = 'transaction.errors.broadcastUnknown';
    rerender(wrapped());

    expect(screen.getByTestId('send-failure-title').textContent).toBe(
      'transaction.sendUnconfirmed'
    );
    // The transaction may have landed: a retry would send it twice.
    expect(screen.queryByTestId('send-failure-retry')).toBeNull();
  });

  it('paints the failure surface off the live mode', () => {
    sendState.status = 'failed';
    sendState.error = 'transaction.errors.generic';
    renderPage({}, 'light');

    expect(screen.getByTestId('send-failure-title').style.color).toBe(
      asRenderedColor(createSemantic('light').text.primary)
    );
  });
});

describe("SendPage — Noventia's recipient check asks for its permission", () => {
  const gate = () => ({ granted: vi.fn(async () => false), request: vi.fn(async () => false) });

  beforeEach(() => {
    vi.stubEnv('VITE_NOVENTIA_API_KEY', 'test-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('from the tap that opens the review, and from no other', () => {
    const access = gate();
    renderPage({ recipientCheckAccess: access });
    fireEvent.click(screen.getByTestId('step-recipient'));
    expect(access.request).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('step-amount'));
    expect(screen.getByTestId('step-review')).toBeTruthy();
    expect(access.request).toHaveBeenCalledTimes(1);
  });

  it("never for a collectible's review", () => {
    const access = gate();
    renderPage({
      nft: { name: 'Fish #1', blockchain: 'solana', mint: 'm' },
      recipientCheckAccess: access,
    });
    fireEvent.click(screen.getByTestId('step-recipient-nft'));
    expect(screen.getByTestId('step-review')).toBeTruthy();
    expect(access.request).not.toHaveBeenCalled();
  });
});
