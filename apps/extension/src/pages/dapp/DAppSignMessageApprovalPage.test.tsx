/**
 * @vitest-environment jsdom
 */

import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { startTestAnalytics, type SentEvent } from '@salmon/shared/test-utils/analytics';

const mockUseDAppMetadata = vi.fn();
const mockDecodeDAppMessage = vi.fn();
const mockApproveSolanaSignMessage = vi.fn();
const mockApproveSolanaSignOffchainMessage = vi.fn();

vi.mock('@salmon/shared', async () => ({
  // The real analytics client: the test reads what leaves the window.
  ...(await vi.importActual<object>('@salmon/shared/analytics')),
  useDAppMetadata: (origin: string) => mockUseDAppMetadata(origin),
  decodeDAppMessage: (data: number[]) => mockDecodeDAppMessage(data),
  ...(await vi.importActual<object>(
    '../../../../../packages/shared/src/hooks/useSolanaDAppSigner'
  )),
  isSolanaAccount: () => true,
  isSignableSolanaAccount: () => true,
}));

// The signer is the real hook: the signing functions and the account check stand in by file.
vi.mock('../../../../../packages/shared/src/utils/dapp-approval', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  approveSolanaSignMessage: (...args: unknown[]) => mockApproveSolanaSignMessage(...args),
  approveSolanaSignOffchainMessage: (...args: unknown[]) =>
    mockApproveSolanaSignOffchainMessage(...args),
}));
vi.mock('../../../../../packages/shared/src/utils/account', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isSignableSolanaAccount: () => true,
}));

vi.mock('@salmon/ui', () => ({
  DAppSignMessageApprovalView: (props: Record<string, unknown>) => (
    <div
      data-testid="sign-message-view"
      data-app-name={String(props.appName ?? '')}
      data-app-icon={String(props.appIcon ?? '')}
      data-message={String(props.messageText ?? '')}
      data-signing-account={JSON.stringify(props.signingAccount)}
      data-disabled={String(props.disabled ?? '')}
      data-data={props.data === undefined ? 'undefined' : JSON.stringify(props.data)}
      data-required-signers={
        props.requiredSigners === undefined ? 'undefined' : JSON.stringify(props.requiredSigners)
      }
    >
      <button type="button" data-testid="approve-button" onClick={props.onApprove as () => void} />
      <button type="button" data-testid="reject-button" onClick={props.onReject as () => void} />
    </div>
  ),
}));

import { DAppSignMessageApprovalPage } from './DAppSignMessageApprovalPage';
import type { DAppSignMessageRequest, DAppSignOffchainMessageRequest } from '@salmon/shared';

const messageBytes = [72, 101, 108, 108, 111];
const baseRequest: DAppSignMessageRequest = {
  id: 'req-msg-1',
  method: 'signMessage',
  params: { data: messageBytes },
} as unknown as DAppSignMessageRequest;

const fakeAccount = {
  kind: 'solana',
  getReceiveAddress: () => 'Signer1111111111111111111111111111111111111',
} as unknown as Parameters<typeof DAppSignMessageApprovalPage>[0]['account'];

const baseProps = {
  origin: 'https://dapp.example',
  request: baseRequest,
  account: fakeAccount,
  accountName: 'Savings',
  approvedAddress: 'Signer1111111111111111111111111111111111111',
  onDismiss: vi.fn(),
};

describe('DAppSignMessageApprovalPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDecodeDAppMessage.mockReturnValue({ text: 'Hello' });
  });

  // The background checked the site's grant against the account active
  // then; another account active by the time this window loads must not sign.
  it('refuses without showing the request when another account is active', () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });
    const sendMessage = vi.fn();
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    const onDismiss = vi.fn();

    const { queryByTestId } = render(
      <DAppSignMessageApprovalPage
        {...baseProps}
        approvedAddress="Other11111111111111111111111111111111111111"
        onDismiss={onDismiss}
      />
    );

    expect(queryByTestId('sign-message-view')).toBeNull();
    expect(sendMessage).toHaveBeenCalledWith({
      channel: 'salmon_extension_background_channel',
      data: { error: 'Not connected', id: 'req-msg-1' },
    });
    expect(onDismiss).toHaveBeenCalledWith(false);
    vi.unstubAllGlobals();
  });

  it('tells the view which account signs', () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });

    const { getByTestId } = render(<DAppSignMessageApprovalPage {...baseProps} />);

    expect(JSON.parse(getByTestId('sign-message-view').dataset.signingAccount ?? 'null')).toEqual({
      name: 'Savings',
      address: 'Signer1111111111111111111111111111111111111',
    });
  });
  it('renders sign-message view with metadata and decoded message', () => {
    mockUseDAppMetadata.mockReturnValue({
      metadata: { name: 'Signer dApp', icon: 'https://dapp.example/icon.png' },
    });

    const { getByTestId } = render(<DAppSignMessageApprovalPage {...baseProps} />);

    const view = getByTestId('sign-message-view');
    expect(view.dataset.appName).toBe('Signer dApp');
    expect(view.dataset.appIcon).toBe('https://dapp.example/icon.png');
    expect(view.dataset.message).toBe('Hello');
    expect(view.dataset.disabled).toBe('false');
    expect(mockDecodeDAppMessage).toHaveBeenCalledWith(messageBytes);
  });

  it('renders without throwing when metadata is null', () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });

    const { getByTestId } = render(<DAppSignMessageApprovalPage {...baseProps} />);

    const view = getByTestId('sign-message-view');
    expect(view.dataset.appName).toBe('');
    expect(view.dataset.appIcon).toBe('');
  });

  it('disables the view when message data is missing', () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });
    const requestWithoutData = {
      ...baseRequest,
      params: {},
    } as unknown as DAppSignMessageRequest;

    const { getByTestId } = render(
      <DAppSignMessageApprovalPage {...baseProps} request={requestWithoutData} />
    );

    expect(getByTestId('sign-message-view').dataset.disabled).toBe('true');
    expect(mockDecodeDAppMessage).not.toHaveBeenCalled();
  });

  it('passes raw data (banner path) but no requiredSigners on the legacy sign method', () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });

    const { getByTestId } = render(<DAppSignMessageApprovalPage {...baseProps} />);

    const view = getByTestId('sign-message-view');
    expect(view.dataset.data).toBe(JSON.stringify(messageBytes));
    expect(view.dataset.requiredSigners).toBe('undefined');
  });

  it('passes data and requiredSigners to the view for a signOffchain request', () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });
    const signer = '11111111111111111111111111111111';
    const offchainRequest: DAppSignOffchainMessageRequest = {
      id: 'req-ocms-1',
      method: 'signOffchain',
      params: { data: messageBytes, requiredSigners: [signer] },
    };

    const { getByTestId } = render(
      <DAppSignMessageApprovalPage {...baseProps} request={offchainRequest} />
    );

    const view = getByTestId('sign-message-view');
    expect(view.dataset.data).toBe(JSON.stringify(messageBytes));
    expect(view.dataset.requiredSigners).toBe(JSON.stringify([signer]));
  });

  it('approves a signOffchain request via the OCMS approval path and returns the payload', async () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });
    const sendMessage = vi.fn();
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    const payload = {
      signedOffchainMessage: 'bs58-buffer',
      signature: 'bs58-signature',
      signatureType: 'ed25519',
    };
    mockApproveSolanaSignOffchainMessage.mockReturnValue(payload);
    const signer = '11111111111111111111111111111111';
    const onDismiss = vi.fn();
    const offchainRequest: DAppSignOffchainMessageRequest = {
      id: 'req-ocms-2',
      method: 'signOffchain',
      params: { data: messageBytes, requiredSigners: [signer] },
    };

    const { getByTestId } = render(
      <DAppSignMessageApprovalPage {...baseProps} request={offchainRequest} onDismiss={onDismiss} />
    );
    fireEvent.click(getByTestId('approve-button'));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledWith(true));

    expect(mockApproveSolanaSignOffchainMessage).toHaveBeenCalledTimes(1);
    const [accountArg, dataArg, signersArg, originArg] =
      mockApproveSolanaSignOffchainMessage.mock.calls[0];
    expect(accountArg).toBe(baseProps.account);
    expect(dataArg).toEqual(messageBytes);
    expect(signersArg).toEqual([signer]);
    // The real origin, so SIWS text for another domain is refused.
    expect(originArg).toBe(baseProps.origin);
    expect(mockApproveSolanaSignMessage).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledWith({
      channel: 'salmon_extension_background_channel',
      data: { result: payload, id: 'req-ocms-2' },
    });
    vi.unstubAllGlobals();
  });

  it('approves a legacy sign request via the raw sign path (unchanged)', async () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });
    const sendMessage = vi.fn();
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    const payload = { signature: 'bs58-signature', publicKey: 'pubkey' };
    mockApproveSolanaSignMessage.mockReturnValue(payload);
    const onDismiss = vi.fn();

    const { getByTestId } = render(
      <DAppSignMessageApprovalPage {...baseProps} onDismiss={onDismiss} />
    );
    fireEvent.click(getByTestId('approve-button'));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledWith(true));

    expect(mockApproveSolanaSignMessage).toHaveBeenCalledWith(
      baseProps.account,
      messageBytes,
      baseProps.origin
    );
    expect(mockApproveSolanaSignOffchainMessage).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledWith({
      channel: 'salmon_extension_background_channel',
      data: { result: payload, id: 'req-msg-1' },
    });
    vi.unstubAllGlobals();
  });

  it('sends a user-rejection error to the background and dismisses on reject', () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });
    const sendMessage = vi.fn();
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    const onDismiss = vi.fn();

    const { getByTestId } = render(
      <DAppSignMessageApprovalPage {...baseProps} onDismiss={onDismiss} />
    );
    fireEvent.click(getByTestId('reject-button'));

    expect(sendMessage).toHaveBeenCalledWith({
      channel: 'salmon_extension_background_channel',
      data: { error: 'User rejected the request', id: 'req-msg-1' },
    });
    expect(onDismiss).toHaveBeenCalledWith(false);
    expect(mockApproveSolanaSignMessage).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('sends the fixed unavailable-account error when approving without a Solana account', () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });
    const sendMessage = vi.fn();
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    const onDismiss = vi.fn();

    const { getByTestId } = render(
      <DAppSignMessageApprovalPage {...baseProps} account={undefined} onDismiss={onDismiss} />
    );
    fireEvent.click(getByTestId('approve-button'));

    expect(sendMessage).toHaveBeenCalledWith({
      channel: 'salmon_extension_background_channel',
      data: { error: 'Solana account not available', id: 'req-msg-1' },
    });
    expect(onDismiss).toHaveBeenCalledWith(false);
    expect(mockApproveSolanaSignMessage).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('sends the fixed missing-data error when approving a request without message data', () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });
    const sendMessage = vi.fn();
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    const onDismiss = vi.fn();
    const requestWithoutData = {
      ...baseRequest,
      params: {},
    } as unknown as DAppSignMessageRequest;

    const { getByTestId } = render(
      <DAppSignMessageApprovalPage
        {...baseProps}
        request={requestWithoutData}
        onDismiss={onDismiss}
      />
    );
    fireEvent.click(getByTestId('approve-button'));

    expect(sendMessage).toHaveBeenCalledWith({
      channel: 'salmon_extension_background_channel',
      data: { error: 'Missing message data', id: 'req-msg-1' },
    });
    expect(onDismiss).toHaveBeenCalledWith(false);
    expect(mockApproveSolanaSignMessage).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('sends only the fixed protocol string when signing fails, never the raw error', async () => {
    mockUseDAppMetadata.mockReturnValue({ metadata: null });
    const sendMessage = vi.fn();
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    const onDismiss = vi.fn();
    mockApproveSolanaSignMessage.mockRejectedValue(new Error('some internal RPC detail'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { getByTestId } = render(
      <DAppSignMessageApprovalPage {...baseProps} onDismiss={onDismiss} />
    );
    fireEvent.click(getByTestId('approve-button'));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledWith(false));

    expect(sendMessage).toHaveBeenCalledWith({
      channel: 'salmon_extension_background_channel',
      data: { error: 'Message signing failed', id: 'req-msg-1' },
    });
    // The internal error detail must never leak to the dApp origin; it goes to the console.
    expect(JSON.stringify(sendMessage.mock.calls)).not.toContain('some internal RPC detail');
    expect(consoleError).toHaveBeenCalledWith('[dapp-approval]', expect.any(Error));
    consoleError.mockRestore();
    vi.unstubAllGlobals();
  });
});

// FR-011–FR-013, FR-015: one prop-less event per approved message, already on
// its way when the background hears the answer (it closes this window on it);
// nothing for a refusal, a guard error or a failed signature.
describe('DAppSignMessageApprovalPage analytics', () => {
  let analytics: Awaited<ReturnType<typeof startTestAnalytics>>;
  let atAnswer: SentEvent[][];

  beforeEach(async () => {
    vi.clearAllMocks();
    mockUseDAppMetadata.mockReturnValue({ metadata: null });
    mockDecodeDAppMessage.mockReturnValue({ text: 'Hello' });
    analytics = await startTestAnalytics();
    atAnswer = [];
    vi.stubGlobal('chrome', {
      runtime: { sendMessage: vi.fn(() => atAnswer.push(analytics.delivered())) },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const offchainRequest: DAppSignOffchainMessageRequest = {
    id: 'req-ocms-3',
    method: 'signOffchain',
    params: { data: messageBytes, requiredSigners: [] },
  };

  it.each([
    ['message', baseRequest],
    ['off-chain message', offchainRequest],
  ])('counts an approved %s before answering, with no props', async (_, request) => {
    mockApproveSolanaSignMessage.mockResolvedValue({ signature: 'sig' });
    mockApproveSolanaSignOffchainMessage.mockResolvedValue({ signature: 'sig' });
    const onDismiss = vi.fn();

    const { getByTestId } = render(
      <DAppSignMessageApprovalPage {...baseProps} request={request} onDismiss={onDismiss} />
    );
    fireEvent.click(getByTestId('approve-button'));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledWith(true));

    expect(atAnswer).toEqual([[{ event: 'dapp_message_signed', props: {} }]]);
    expect(await analytics.sent()).toEqual([{ event: 'dapp_message_signed', props: {} }]);
  });

  it('records nothing when the user rejects', async () => {
    const { getByTestId } = render(<DAppSignMessageApprovalPage {...baseProps} />);
    fireEvent.click(getByTestId('reject-button'));

    expect(atAnswer).toEqual([[]]);
    expect(await analytics.sent()).toEqual([]);
  });

  it('records nothing when the approval is refused before signing', async () => {
    const { getByTestId } = render(
      <DAppSignMessageApprovalPage {...baseProps} account={undefined} />
    );
    fireEvent.click(getByTestId('approve-button'));

    expect(atAnswer).toEqual([[]]);
    expect(await analytics.sent()).toEqual([]);
  });

  it('records nothing when signing fails', async () => {
    mockApproveSolanaSignMessage.mockRejectedValue(new Error('rpc'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onDismiss = vi.fn();

    const { getByTestId } = render(
      <DAppSignMessageApprovalPage {...baseProps} onDismiss={onDismiss} />
    );
    fireEvent.click(getByTestId('approve-button'));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledWith(false));

    expect(atAnswer).toEqual([[]]);
    expect(await analytics.sent()).toEqual([]);
    consoleError.mockRestore();
  });
});
