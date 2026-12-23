/**
 * The signatures a dApp approval screen can ask for, bound to the account
 * that approves. Every one goes through an `approveSolana*` function, so its
 * checks run here too. An account that cannot sign (none, another chain,
 * watch-only) is refused before any of them is reached.
 */
import { useMemo } from 'react';
import type { SolanaAccount, SolanaSignInInputFields } from '../blockchain';
import type { BlockchainAccount, DAppTransactionRequest } from '../types';
import {
  approveSolanaSignIn,
  approveSolanaSignMessage,
  approveSolanaSignOffchainMessage,
  approveSolanaTransactionRequest,
} from '../core';
import { isSignableSolanaAccount } from '../utils';

function signable(account: BlockchainAccount | undefined): SolanaAccount {
  if (!account || !isSignableSolanaAccount(account)) {
    throw new Error('Solana account not available');
  }
  return account;
}

export function useSolanaDAppSigner(account: BlockchainAccount | undefined) {
  return useMemo(
    () => ({
      signIn: async (input: SolanaSignInInputFields, origin: string) =>
        approveSolanaSignIn(signable(account), input, origin),
      signMessage: async (data: number[], origin: string) =>
        approveSolanaSignMessage(signable(account), data, origin),
      signOffchainMessage: async (data: number[], requiredSigners: string[], origin: string) =>
        approveSolanaSignOffchainMessage(signable(account), data, requiredSigners, origin),
      signTransactionRequest: async (request: DAppTransactionRequest) =>
        approveSolanaTransactionRequest(signable(account), request),
    }),
    [account]
  );
}

export type SolanaDAppSigner = ReturnType<typeof useSolanaDAppSigner>;
