/**
 * DeveloperModeContext — the user's two "show me more" settings, read once.
 *
 * The provider mounts on the unlocked session, above every screen: mobile's
 * `(app)` stack, the extension's side panel root. One `useUserConfig`
 * instance feeds it, so the settings rows and the carousel read the same
 * value; mounted lower, the pushed screens read the context default instead
 * of the stored flag.
 *
 * Two settings, not one: Developer Networks decides which networks are
 * *offered*; unverified tokens decide what a list *shows*. They used to be the
 * same boolean (spec 026 D4).
 *
 * This file holds the context, the shape of its value and the hooks that read
 * it. The provider (`providers/DeveloperModeProvider.tsx`) lives above the hooks.
 */
import { createContext, useContext } from 'react';

import { DEFAULT_TOKEN_LIST_PREFERENCE, type TokenListPreference } from '../utils';

/**
 * What `toggleDeveloperNetworks` needs to know to leave the session somewhere
 * reachable when the flag goes off.
 *
 * The seam is here rather than in the accounts layer because this hook already
 * owns the flag and the accounts layer does not read user config at all:
 * handing it the active network and the switch it already exports is two
 * optional arguments, while the reverse would make every accounts consumer
 * load the settings store.
 */
export interface ToggleDeveloperNetworksOptions {
  /** The network the session is standing on. */
  activeNetworkId?: string | null;
  /** The accounts layer's `changeNetwork`, awaited before the flag is cleared. */
  changeNetwork?: (networkId: string) => Promise<void>;
}

export interface DeveloperModeContextValue {
  developerNetworks: boolean;
  showUnverifiedTokens: boolean;
  toggleDeveloperNetworks: (options?: ToggleDeveloperNetworksOptions) => Promise<void>;
  setShowUnverifiedTokens: (show: boolean) => Promise<void>;
  tokenListPreference: TokenListPreference;
  setTokenListPreference: (next: Partial<TokenListPreference>) => Promise<void>;
  bitcoinEnabled: boolean;
  /** Resolves to whether the choice was stored. */
  setBitcoinEnabled: (
    enabled: boolean,
    options?: ToggleDeveloperNetworksOptions
  ) => Promise<boolean>;
}

const noop = async () => {};

export const DeveloperModeContext = createContext<DeveloperModeContextValue>({
  developerNetworks: false,
  showUnverifiedTokens: false,
  toggleDeveloperNetworks: noop,
  setShowUnverifiedTokens: noop,
  tokenListPreference: DEFAULT_TOKEN_LIST_PREFERENCE,
  setTokenListPreference: noop,
  bitcoinEnabled: true,
  // Nothing is stored without the provider.
  setBitcoinEnabled: async () => false,
});

/** Whether testnet and devnet networks are offered. */
export function useDeveloperMode(): boolean {
  return useContext(DeveloperModeContext).developerNetworks;
}

/** Whether unverified (spam-flagged) tokens and collectibles are shown. */
export function useUnverifiedTokens(): boolean {
  return useContext(DeveloperModeContext).showUnverifiedTokens;
}

/** How many tokens Home shows and from what value, and the setter Settings writes it with. */
export function useTokenListPreference(): Pick<
  DeveloperModeContextValue,
  'tokenListPreference' | 'setTokenListPreference'
> {
  const { tokenListPreference, setTokenListPreference } = useContext(DeveloperModeContext);
  return { tokenListPreference, setTokenListPreference };
}

/** The whole slice, for the Settings rows that write it. */
export function useDeveloperModeSettings(): DeveloperModeContextValue {
  return useContext(DeveloperModeContext);
}
