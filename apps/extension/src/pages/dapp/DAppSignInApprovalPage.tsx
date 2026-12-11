import React, { useCallback, useMemo } from 'react';
import { DAppSignInApprovalView } from '@salmon/ui';
import {
  approveSolanaSignIn,
  prepareSignInMessage,
  useDAppMetadata,
  type BlockchainAccount,
  type DAppSignInRequest,
  type TrustedApp,
} from '@salmon/shared';
import { isSignableSolanaAccount } from '@salmon/shared/utils/account';
import { useDAppApproval } from './useDAppApproval';

interface Props {
  origin: string;
  request: DAppSignInRequest;
  account: BlockchainAccount | undefined;
  onDismiss: (approved: boolean) => void;
  /** Records the site as connected, the same grant a connect approval gives. */
  onConnect: (origin: string, app?: TrustedApp) => Promise<void>;
}

/**
 * Approval page for native `solana:signIn` (SIWS). The SIWS message previewed
 * and signed here is built by the WALLET from the real `origin` — see
 * `prepareSignInMessage` / `approveSolanaSignIn` in `@salmon/shared`.
 */
export function DAppSignInApprovalPage({
  origin,
  request,
  account,
  onDismiss,
  onConnect,
}: Props): React.ReactElement {
  const { metadata } = useDAppMetadata(origin);
  const {
    loading,
    reject: handleReject,
    approve,
  } = useDAppApproval({
    requestId: request.id,
    onDismiss,
  });

  const input = request.params?.input;

  // Same builder the signing path uses, so the preview is exactly what gets
  // signed. null when the request is structurally invalid (view blocks approval).
  const prepared = useMemo(() => {
    if (!account || !isSignableSolanaAccount(account)) return null;
    try {
      return prepareSignInMessage(input ?? {}, origin, account.getReceiveAddress());
    } catch {
      return null;
    }
  }, [account, input, origin]);

  const handleApprove = useCallback(
    () =>
      approve(
        async () => {
          const signed = await approveSolanaSignIn(
            account as Parameters<typeof approveSolanaSignIn>[0],
            request.params?.input ?? {},
            origin
          );
          // Signing in hands the site the address, as a connect does. Without
          // the grant the site's next request to sign is refused with no
          // window. A grant that cannot be saved must not undo the sign-in.
          await onConnect(
            origin,
            metadata ? { name: metadata.name, icon: metadata.icon } : undefined
          ).catch((error) => console.error('[dapp-approval] could not save the site:', error));
          return signed;
        },
        {
          guardError:
            !account || !isSignableSolanaAccount(account) ? 'Solana account not available' : null,
          failureError: 'Sign-in failed',
          event: 'dapp_message_signed',
        }
      ),
    [account, approve, metadata, onConnect, origin, request]
  );

  return (
    <DAppSignInApprovalView
      origin={origin}
      appName={metadata?.name}
      appIcon={metadata?.icon}
      siws={prepared?.fields ?? null}
      messageText={prepared?.message ?? ''}
      domainMismatch={prepared?.domainMismatch ?? false}
      requestedDomain={prepared?.requestedDomain}
      isOffchainMessage={!!input?.useOffchainMessage}
      disabled={!account || (prepared?.addressMismatch ?? false)}
      loading={loading}
      onApprove={handleApprove}
      onReject={handleReject}
    />
  );
}
