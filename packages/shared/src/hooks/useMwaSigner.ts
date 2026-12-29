/**
 * What the Mobile Wallet Adapter request screen asks of the wallet: the
 * signatures, bound to the account that approves, and the disconnect that
 * arrives from another network than the dApp connected on. Every signature goes through an `mwa*` function of core,
 * so its checks run here too.
 */
import { useCallback, useMemo } from 'react';

import { isSeedVaultError, type SolanaAccount, type SolanaSignInInputFields } from '../blockchain';
import { useAccountsContext } from '../contexts';
import {
  mwaSignAndSend,
  mwaSignIn,
  mwaSignMessages,
  mwaSignTransactions,
  toSignAllTransactionsRequest,
  type MwaSendOptions,
} from '../core';
import { getStorageItem, STORAGE_KEYS } from '../storage';
import type { TrustedApps } from '../types';
import { mwaDeauthorizeOrigin } from '../utils';

export function useMwaSigner(account: SolanaAccount) {
  return useMemo(
    () => ({
      signIn: (payload: SolanaSignInInputFields, origin: string) =>
        mwaSignIn(account, payload, origin),
      signMessages: (payloads: Uint8Array[], origin: string) =>
        mwaSignMessages(account, payloads, origin),
      signTransactions: (payloads: Uint8Array[]) => mwaSignTransactions(account, payloads),
      signAndSend: (payloads: Uint8Array[], options: MwaSendOptions, stillWanted?: () => boolean) =>
        mwaSignAndSend(account, payloads, options, stillWanted),
    }),
    [account]
  );
}

export type MwaSigner = ReturnType<typeof useMwaSigner>;

/** The request the approval sheet previews; throws when a payload cannot be read. */
export const mwaTransactionsPreview = (requestId: string, payloads: Uint8Array[]) =>
  toSignAllTransactionsRequest(requestId, payloads);

/** The user said no on Seed Vault's own screen, which is a decline and not a signing failure. */
export const isSeedVaultCancel = (error: unknown): boolean =>
  isSeedVaultError(error) && error.reason === 'cancelled';

/**
 * A disconnect, which can arrive while Salmon is on another network than the
 * one the dApp connected on: its token is checked on the network it names,
 * read from storage, and the dApp forgotten everywhere. Resolves false when
 * the token is not the one Salmon issued, and nothing is forgotten.
 */
export function useMwaDeauthorize() {
  const [, { removeTrustedApp }] = useAccountsContext();
  return useCallback(
    async (input: Parameters<typeof mwaDeauthorizeOrigin>[0]): Promise<boolean> => {
      const apps = await getStorageItem<TrustedApps>(STORAGE_KEYS.TRUSTED_APPS);
      const origin = mwaDeauthorizeOrigin(input, apps ?? {});
      if (!origin) return false;
      await removeTrustedApp(origin);
      return true;
    },
    [removeTrustedApp]
  );
}
