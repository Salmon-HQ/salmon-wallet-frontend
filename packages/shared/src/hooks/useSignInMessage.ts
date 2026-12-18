/**
 * The Sign-In With Solana message an approval shows: built by the wallet from
 * the real site and the signing account with the same builder the signing
 * path uses, so the preview is exactly what gets signed. `null` when there is
 * no account that can sign, or when the request is malformed (the view then
 * blocks approval).
 */
import { useMemo } from 'react';
import { prepareSignInMessage } from '../blockchain';
import type { PreparedSignInMessage, SolanaSignInInputFields } from '../blockchain';
import type { BlockchainAccount } from '../types';
import { isSignableSolanaAccount } from '../utils';

export function useSignInMessage(
  input: SolanaSignInInputFields | undefined,
  origin: string,
  account: BlockchainAccount | undefined
): PreparedSignInMessage | null {
  return useMemo(() => {
    if (!account || !isSignableSolanaAccount(account)) return null;
    try {
      return prepareSignInMessage(input ?? {}, origin, account.getReceiveAddress());
    } catch {
      return null;
    }
  }, [account, input, origin]);
}
