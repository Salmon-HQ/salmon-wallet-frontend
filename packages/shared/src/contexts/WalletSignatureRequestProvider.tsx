/**
 * The signature request as the wallet mounts it: the phrase check and the
 * pending banner it hands the request are the ones of the providers above
 * it, so a new wallet's first transaction waits on the phrase check and a
 * signed one is reported in the banner.
 */
import React from 'react';
import { SignatureRequestProvider } from '../core';
import type { SignatureRequestProviderProps } from '../core';
import { usePendingTransactionsOptional } from './PendingTransactionsContext';
import { usePhraseBackup } from './PhraseBackupContext';

export type WalletSignatureRequestProviderProps = Omit<
  SignatureRequestProviderProps,
  'pendingTransactions' | 'requireBackup'
>;

export function WalletSignatureRequestProvider(props: WalletSignatureRequestProviderProps) {
  const pendingTransactions = usePendingTransactionsOptional();
  const { requireBackup } = usePhraseBackup();
  return (
    <SignatureRequestProvider
      {...props}
      pendingTransactions={pendingTransactions}
      requireBackup={requireBackup}
    />
  );
}
