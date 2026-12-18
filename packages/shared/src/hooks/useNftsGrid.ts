/**
 * What the collectibles grid shows, on both platforms: whose NFTs, the cards
 * built from them, and which of loading, failed, empty or partial it is in.
 *
 * Layout is the platform's own — a virtualized list of rows on mobile, a CSS
 * grid in the extension — and so is what a press on a card does.
 */
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { useAccountsContext } from '../contexts/AccountsContext';
import type { SolanaNetworkId } from '../types/blockchain';
import type { Nft } from '../types/nft';
import type { SolanaNftData } from '../types/nft';
import { canonicalNftToSolanaNftData } from '../utils/nft';
import { useSolanaNfts } from './useSolanaNfts';

// "Show" on the spam line lasts until the app closes and is never saved. It
// lives outside the hook because Home remounts the grid on every tab change.
let spamRevealed = false;
const spamListeners = new Set<() => void>();
const subscribeSpam = (listener: () => void) => {
  spamListeners.add(listener);
  return () => void spamListeners.delete(listener);
};
const readSpamRevealed = () => spamRevealed;
const toggleSpamRevealed = () => {
  spamRevealed = !spamRevealed;
  spamListeners.forEach((listener) => listener());
};

const isMarkedSpam = (nft: Nft) => nft.blacklisted === true || (nft.spamScore ?? 0) > 0;

export interface NftSpamNotice {
  /** True while the grid shows what the backend marks as spam. */
  revealed: boolean;
  /** NFTs left out as spam, or, once revealed, NFTs on screen marked as spam. */
  count: number;
  toggle: () => void;
}

export interface UseNftsGridParams {
  /** Also show what an airdrop left behind. */
  includeSpam?: boolean;
  /** Which derived account of the active network the grid shows. */
  subAccountIndex?: number;
}

export function useNftsGrid({ includeSpam = false, subAccountIndex = 0 }: UseNftsGridParams = {}) {
  const [{ ready, activeAccount, networkId }] = useAccountsContext();

  // A Solana network is the only one with a collectibles surface, and the
  // sub-tab is only offered on Solana, so this is the active network whenever
  // the grid is on screen.
  const activeNetworkId = (networkId ?? 'solana-mainnet') as SolanaNetworkId;

  const ownerAddress = useMemo(
    () =>
      activeAccount?.networksAccounts?.[activeNetworkId]?.[subAccountIndex]?.getReceiveAddress(),
    [activeAccount, activeNetworkId, subAccountIndex]
  );

  const revealed = useSyncExternalStore(subscribeSpam, readSpamRevealed, readSpamRevealed);

  const { nfts, loading, error, partial, hiddenSpam, refresh } = useSolanaNfts({
    publicKey: ready ? ownerAddress : undefined,
    networkId: activeNetworkId,
    includeSpam: includeSpam || revealed,
  });

  // The setting already lists everything, and it also changes what the totals
  // count: the line is only for a user who keeps it off.
  const spamNotice = useMemo<NftSpamNotice | null>(() => {
    if (includeSpam) return null;
    if (revealed) {
      return {
        revealed,
        count: (nfts as Nft[]).filter(isMarkedSpam).length,
        toggle: toggleSpamRevealed,
      };
    }
    return hiddenSpam > 0 ? { revealed, count: hiddenSpam, toggle: toggleSpamRevealed } : null;
  }, [includeSpam, revealed, nfts, hiddenSpam]);

  const cards = useMemo<SolanaNftData[]>(
    () => (nfts as Nft[]).map(canonicalNftToSolanaNftData),
    [nfts]
  );

  // The NFT query only reports its first load, so a refresh the user asked
  // for keeps its own flag.
  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const loadError = error !== null;

  return {
    ready,
    activeAccount,
    activeNetworkId,
    nfts: nfts as Nft[],
    cards,
    loading,
    loadError,
    // A failed load is not "you have no collectibles": the error state owns
    // that render, so the empty state stays out of it.
    isEmpty: !loading && !loadError && cards.length === 0,
    partial: !!partial,
    spamNotice,
    refreshing,
    handleRefresh,
  };
}
