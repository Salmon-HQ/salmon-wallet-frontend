/**
 * DeveloperModeProvider — feeds `DeveloperModeContext` from one
 * `useUserConfig` instance.
 *
 * The provider mounts on the unlocked session, above every screen: mobile's
 * `(app)` stack, the extension's side panel root. One `useUserConfig`
 * instance feeds it, so the settings rows and the carousel read the same
 * value; mounted lower, the pushed screens read the context default instead
 * of the stored flag.
 *
 * Mounting it also completes an older wallet's mirror addresses the first
 * time the flag asks for them (`useEnsureMirrorNetworks`) — on both platforms,
 * so a devnet page is never offered to a wallet that has no devnet account.
 */
import React, { useEffect, useMemo } from 'react';

import {
  DeveloperModeContext,
  useAccountsContext,
  type DeveloperModeContextValue,
} from '../contexts';
import { useEnsureMirrorNetworks, useUserConfig } from '../hooks';
import { isNetworkChosen } from '../utils';

export function DeveloperModeProvider({ children }: { children: React.ReactNode }) {
  const [accountState, { changeNetwork }] = useAccountsContext();
  const { activeBlockchainAccount, networkId } = accountState;

  // `useUserConfig` keys the explorer choice off this shape; the network half
  // is all it reads.
  const userConfigAccount = useMemo(
    () => ({
      network: {
        environment: (activeBlockchainAccount
          ? networkId || 'solana-mainnet'
          : 'solana-mainnet') as 'solana-mainnet' | 'solana-devnet',
        blockchain: 'solana',
      },
    }),
    [activeBlockchainAccount, networkId]
  );

  const {
    developerNetworks,
    toggleDeveloperNetworks,
    showUnverifiedTokens,
    setShowUnverifiedTokens,
    tokenListPreference,
    setTokenListPreference,
    bitcoinEnabled,
    setBitcoinEnabled,
    isLoading,
  } = useUserConfig({ activeBlockchainAccount: userConfigAccount });

  useEnsureMirrorNetworks(developerNetworks);

  // A session left on Bitcoin with Bitcoin hidden (the app opened that way, or
  // another extension window turned it off) would keep reading Bitcoin.
  useEffect(() => {
    if (isLoading || bitcoinEnabled || !networkId) return;
    if (!isNetworkChosen(networkId, false)) void changeNetwork('solana-mainnet');
  }, [isLoading, bitcoinEnabled, networkId, changeNetwork]);

  const value = useMemo<DeveloperModeContextValue>(
    () => ({
      developerNetworks,
      showUnverifiedTokens,
      toggleDeveloperNetworks,
      setShowUnverifiedTokens,
      tokenListPreference,
      setTokenListPreference,
      bitcoinEnabled,
      setBitcoinEnabled,
    }),
    [
      developerNetworks,
      showUnverifiedTokens,
      toggleDeveloperNetworks,
      setShowUnverifiedTokens,
      tokenListPreference,
      setTokenListPreference,
      bitcoinEnabled,
      setBitcoinEnabled,
    ]
  );

  return <DeveloperModeContext.Provider value={value}>{children}</DeveloperModeContext.Provider>;
}
