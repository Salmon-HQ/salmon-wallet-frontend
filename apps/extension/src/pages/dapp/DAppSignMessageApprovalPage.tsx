import React, { useCallback, useMemo } from 'react';
import { DAppSignMessageApprovalView } from '@salmon/ui';
import {
  decodeDAppMessage,
  useDAppMetadata,
  useSolanaDAppSigner,
  type BlockchainAccount,
  type DAppSignMessageRequest,
  type DAppSignOffchainMessageRequest,
  isSignableSolanaAccount,
} from '@salmon/shared';
import { useDAppApproval } from './useDAppApproval';

interface Props {
  origin: string;
  request: DAppSignMessageRequest | DAppSignOffchainMessageRequest;
  account: BlockchainAccount | undefined;
  /** The signing account's name, shown beside its address. */
  accountName?: string;
  /** The account the background checked the site against, from the window's URL. */
  approvedAddress: string | null;
  onDismiss: (approved: boolean) => void;
}

export function DAppSignMessageApprovalPage({
  origin,
  request,
  account,
  accountName,
  approvedAddress,
  onDismiss,
}: Props): React.ReactElement | null {
  const { metadata } = useDAppMetadata(origin);
  const {
    loading,
    reject: handleReject,
    approve,
    refused,
  } = useDAppApproval({
    requestId: request.id,
    onDismiss,
    binding: { approved: approvedAddress, active: account?.getReceiveAddress() },
  });
  const signer = useSolanaDAppSigner(account);

  const messageData = useMemo(() => {
    const data = request.params?.data;
    if (!data || !Array.isArray(data)) return null;
    return decodeDAppMessage(data);
  }, [request.params?.data]);

  // Presence of requiredSigners switches the shared view into OCMS mode;
  // undefined keeps the legacy raw-sign rendering (incl. tx-lookalike banner).
  const requiredSigners = useMemo(
    () => (request.method === 'signOffchain' ? (request.params?.requiredSigners ?? []) : undefined),
    [request]
  );

  const handleApprove = useCallback(() => {
    const data = request.params?.data;
    const signable = !!account && isSignableSolanaAccount(account);
    return approve(
      () =>
        request.method === 'signOffchain'
          ? signer.signOffchainMessage(
              data as number[],
              request.params?.requiredSigners ?? [],
              origin
            )
          : signer.signMessage(data as number[], origin),
      {
        // Same order as before: the account is checked before the payload.
        guardError: !signable
          ? 'Solana account not available'
          : !data || !Array.isArray(data)
            ? 'Missing message data'
            : null,
        failureError: 'Message signing failed',
        event: 'dapp_message_signed',
      }
    );
  }, [account, approve, origin, request, signer]);

  if (refused) return null;

  return (
    <DAppSignMessageApprovalView
      origin={origin}
      appName={metadata?.name}
      appIcon={metadata?.icon}
      signingAccount={
        account ? { name: accountName, address: account.getReceiveAddress() } : undefined
      }
      messageText={messageData?.text ?? ''}
      data={request.params?.data}
      requiredSigners={requiredSigners}
      disabled={!account || !messageData}
      loading={loading}
      onApprove={handleApprove}
      onReject={handleReject}
    />
  );
}
