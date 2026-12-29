/**
 * HomeScreen - Main wallet overview screen
 *
 * One layout, both sub-tabs. Top to bottom, all of it in flow:
 * - WalletHeader row: account name, address, settings navigation
 * - BalanceHeader: swipeable per-chain balance + Send / Receive / History
 * - PortfolioSubTabs: the in-page "Portfolio | NFTs" row — ONE instance under
 *   ONE parent, so `UnderlineTabs` never remounts and its underline slides
 * - the content region (`flex: 1`), which holds the active tab's own scroll
 *   view: TokenList, the Bitcoin column, or the NFT grid
 *
 * Nothing above the sub-tabs scrolls, on either tab (owner, 2026-09-01;
 * DESIGN.md §Navigation). The only mask is one fade at the seam between the
 * row and the content region, opacity driven by the active list's offset —
 * no measurement, no overlay, no scrim.
 *
 * Features:
 * - Pull-to-refresh for balance updates
 * - Balance visibility toggle (privacy mode)
 * - Multi-chain carousel (Solana, Bitcoin, Ethereum)
 * - Navigation to token detail, send, receive, and activity screens
 */

import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Dimensions,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  Text,
  View,
  type ViewInstance,
} from 'react-native';
import Reanimated, { Easing, LinearTransition, useReducedMotion } from 'react-native-reanimated';

import {
  useAccountActivity,
  useAccountsContext,
  useAvailableNetworks,
  useBalance,
  usePrefetchBalances,
  useHomeShell,
  useHomePowerupTabs,
  useHomePowerupsCatalog,
  useInstalledPowerups,
  mapBalanceToToken,
  STAKED_SKR_KEY,
  STAKED_SOL_KEY,
  stakingSectionBlocks,
  useHomeStaking,
  useTotalNote,
  useTokenListFold,
  usePhraseBackup,
  type HomeSubTabKey,
  isWatchOnlyAccount,
  getNetworkLabel,
  getHeldNetworkIds,
  type NetworkId,
  FLOAT_IN_MS,
  SINK_OUT_MS,
  motionEasing,
  type PriceChartPeriod,
  type Token,
  useFocusModePhase,
  hasInstalledPowerupTab,
  useNetworkPowerups,
  allowlistForDevice,
  EMPTY_POWERUP_ALLOWLIST,
  useHomeSubTabContent,
  fontFamilyNative,
  fontSize,
  lineHeight,
  s,
  spacing,
  vs,
} from '@salmon/shared';
import {
  BalanceHeader,
  DataAttribution,
  BlockList,
  HomeTabOrderSheet,
  NftsTab,
  PortfolioSubTabs,
  PowerupsFab,
  ReceiveSheet,
  SkeletonRow,
  StateBlock,
  TokenList,
  TokenListFoldRow,
  WalletHeader,
  TextButton,
  WarningNotice,
  type BlockchainId,
} from '../../../src/components';
import {
  POWERUPS,
  POWERUPS_ENABLED,
  PowerupsCatalog,
  getPowerup,
  getPowerupCatalog,
  getPowerupTab,
  type PowerupId,
  POWERUP_TAB_KEYS,
} from '../../../src/powerups';
import { useDeveloperMode, useUnverifiedTokens } from '../../../src/contexts/DeveloperModeContext';
import { useTaskChrome } from '../../../src/contexts/TaskChromeContext';
import { useDeviceCapabilities } from '../../../src/seed-vault/useDeviceCapabilities';
import { BitcoinColumn } from '../../../src/screens/home/BitcoinColumn';
import { TOP_FADE_SCROLL_RANGE, stylesFor } from '../../../src/screens/home/home-styles';
import { useHomeBitcoinMarket } from '../../../src/screens/home/useHomeBitcoinMarket';
import { useSemantic, useThemedStyles } from '../../../src/theme/useThemedStyles';
import {
  FLOAT_DELAY_MS,
  floatEntering,
  sinkExiting,
  useCoverFloat,
} from '../../../src/utils/sink-and-float';
import { useTabChrome } from '../../../hooks/useTabChrome';

/** The in-page sub-tabs — the shell's key, kept under its old local name. */
type SubTabKey = HomeSubTabKey;

/** The catalogue's ceiling is measured against the window, once. */
const { height: WINDOW_HEIGHT } = Dimensions.get('window');

/** The "no account" state fills the content region, like every other state. */
const powerupBodyStyles = StyleSheet.create({
  noAccount: { flex: 1, justifyContent: 'center', paddingHorizontal: s(spacing.screenGutter) },
  surface: { flex: 1, gap: vs(spacing.screenGutter) },
  // How to use the Powerup, left-aligned under the sub-tabs in the header's
  // own subtitle voice; the surface starts under it (`docs/POWERUPS-UI.md` §1.1).
  // Bold: the one line that says what the tab is for (owner, 2026-10-09).
  usage: {
    fontFamily: fontFamilyNative.bold,
    fontSize: s(fontSize.subtitle),
    lineHeight: s(fontSize.subtitle) * lineHeight.snug,
    paddingHorizontal: s(spacing.headerPadding),
  },
});

/**
 * The active Powerup's surface, resolved through the aliased entry so Home
 * never names a Powerup itself. Nothing when the id owns no surface — a build
 * with Powerups off, or a stored tab whose Powerup is gone.
 *
 * The account is Home's business, not each Powerup's: with no account on the
 * active network the surface is that state, and a Powerup is mounted only
 * with an address already resolved (`docs/POWERUPS-UI.md` §1.1).
 */
function PowerupTabBody({
  tabKey,
  onNavigateHome,
  sheetHeight,
}: {
  tabKey: HomeSubTabKey;
  onNavigateHome: () => void;
  sheetHeight?: number;
}) {
  const { t } = useTranslation();
  const semantic = useSemantic();
  const [{ ready, activeAccount, activeBlockchainAccount, networkId }] = useAccountsContext();
  const body = getPowerupTab(tabKey);
  const usageKey = getPowerup(tabKey as PowerupId)?.usageKey;
  if (!body) return null;
  if (!ready || !activeAccount || !activeBlockchainAccount) {
    return (
      <View style={powerupBodyStyles.noAccount}>
        <StateBlock
          tone="empty"
          testID="home-powerup-no-account"
          title={t('powerups.no_account')}
        />
      </View>
    );
  }
  return (
    <View style={powerupBodyStyles.surface}>
      {usageKey && (
        <Text
          testID={`home-powerup-usage-${tabKey}`}
          style={[powerupBodyStyles.usage, { color: semantic.text.secondary }]}
        >
          {t(usageKey)}
        </Text>
      )}
      {React.createElement(body, {
        publicKey: activeBlockchainAccount.getReceiveAddress(),
        networkId: networkId ?? null,
        onNavigateHome,
        sheetHeight,
      })}
    </View>
  );
}

export default function HomeScreen() {
  const { t } = useTranslation();
  const phraseBackup = usePhraseBackup();
  const router = useRouter();
  const styles = useThemedStyles(stylesFor);
  const semantic = useSemantic();
  const { floatingBottomOffset } = useTabChrome();
  // A task that takes the screen owns it: the home content leaves with the
  // same verb the chrome does, so the flow finds empty water behind it.
  const { isTaskEngaged, surfaceKey, isCovered } = useTaskChrome();
  const isReduceMotionEnabled = useReducedMotion();
  // Held hidden under the lock and floated in place when it goes: see
  // `useCoverFloat` for why Home is not remounted for the unlock.
  const coverFloatStyle = useCoverFloat(isCovered, isReduceMotionEnabled);
  const fabCoverFloatStyle = useCoverFloat(isCovered, isReduceMotionEnabled);

  // Top fade gradient opacity - animated based on scroll position
  // `useMemo`, not a ref read during render: the hooks lint (v7) forbids
  // `.current` in the render body, and a memo with no deps is the same
  // one-instance guarantee.
  const topFadeOpacity = useMemo(() => new Animated.Value(0), []);

  // Bitcoin chart period — the fetch itself is `useCoinMarketData` below.
  const [bitcoinChartPeriod, setBitcoinChartPeriod] = useState<PriceChartPeriod>('1M');

  // ReceiveSheet visibility
  const [receiveSheetVisible, setReceiveSheetVisible] = useState(false);

  // The sheet where the sub-tabs are arranged
  const [orderSheetVisible, setOrderSheetVisible] = useState(false);

  // The height the Powerups catalogue rises to: the top of the Portfolio /
  // NFTs row in window coordinates (owner, 2026-09-11), so the sheet stands
  // exactly on that row and the balance and the Send / Receive / Activity
  // buttons stay visible above it. `catalogVisible` itself is
  // `useHomePowerupsCatalog`'s state, set up further down with the rest of
  // the Powerups slice.
  const [subTabsTop, setSubTabsTop] = useState(0);
  const subTabsRef = useRef<ViewInstance>(null);
  const handleSubTabsLayout = useCallback(() => {
    subTabsRef.current?.measureInWindow((_x, y) => setSubTabsTop(y));
  }, []);
  const catalogHeight = subTabsTop > 0 ? Math.max(WINDOW_HEIGHT - subTabsTop, 0) : undefined;

  // What this device has installed. Nothing is installed out of the box, so
  // Home starts with Portfolio and NFTs and gains a tab only when the user
  // adds one from the catalogue.
  const {
    installed,
    install,
    uninstall,
    hydrated: powerupsHydrated,
    saveFailed: powerupsSaveFailed,
  } = useInstalledPowerups();

  // Get account state and actions from shared context
  const [accountState, accountActions] = useAccountsContext();
  const { ready, activeAccount, activeBlockchainAccount, networkId, pathIndex, switchingNetwork } =
    accountState;

  useEffect(() => {
    if (!accountState.locked) return;

    setReceiveSheetVisible(false);
    handleCatalogClose();
    // Token detail is a route (spec 019) — it sits above the tab shell that
    // mounts the lock overlay, so it closes itself.
    // `handleCatalogClose` is declared later in this component
    // (`useHomePowerupsCatalog`); it is a stable useCallback with an empty
    // dep array, same as `setReceiveSheetVisible` above, so omitting it here
    // is safe and avoids a temporal-dead-zone read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountState.locked]);

  // Unverified tokens — its own setting now (spec 026 D4). Developer Networks
  // decides what the carousel OFFERS; this decides what the lists SHOW.
  const showUnverifiedTokens = useUnverifiedTokens();
  // The header's long-form address is the one thing still keyed on the
  // developer flag — it reads the hoisted context like every other consumer.
  const developerNetworks = useDeveloperMode();

  // User config account for available networks
  const userConfigAccount = activeBlockchainAccount
    ? {
        network: {
          environment: (networkId || 'solana-mainnet') as 'solana-mainnet' | 'solana-devnet',
          blockchain: 'solana',
        },
      }
    : {
        network: {
          environment: 'solana-mainnet' as const,
          blockchain: 'solana',
        },
      };

  // The offer: the enabled networks this wallet actually holds an account on.
  // The filtering used to happen here, after the hook had already dropped the
  // non-mainnet half; the hook owns the whole rule now, so the active network
  // stays offered even with the flag off and the session is never stranded on
  // a page the carousel cannot reach (spec 026).
  // Held means a filled slot, not a present key: `getHeldNetworkIds` is the
  // same rule the active selection resolves against, so the carousel cannot
  // offer a page the session is unable to read.
  const networksAccounts = activeAccount?.networksAccounts;
  const heldNetworkIds = useMemo(
    () => (activeAccount ? getHeldNetworkIds(activeAccount) : undefined),
    [activeAccount]
  );
  // The flag comes from the hoisted context, not from the hook's own
  // `useUserConfig` instance. That instance reloads from storage only when the
  // blockchain or environment it is keyed on changes, so a toggle written by
  // the settings screen left this copy stale until the session changed
  // network — which is exactly why the devnet pages only appeared after a
  // chain switch. The override is the documented seam for a caller that
  // already holds a `useUserConfig`.
  const { allNetworks } = useAvailableNetworks({
    activeBlockchainAccount: userConfigAccount,
    developerNetworks,
    heldNetworkIds,
    activeNetworkId: networkId,
  });

  // Get balance data for current network (active)
  const {
    tokens,
    usdTotal,
    nativeAmount,
    changePercent,
    changeAmount,
    pricesUnavailable,
    loading,
    hasData,
    state: balanceState,
    refresh,
    error: balanceError,
    hiddenBalance,
    toggleHidden,
  } = useBalance({
    account: activeBlockchainAccount,
    networkId: (networkId ?? undefined) as NetworkId | undefined,
    skip: !ready || !activeBlockchainAccount,
    // BE filters unknown-only-tagged SPL entries by default; the setting opts
    // back in.
    includeSpam: showUnverifiedTokens,
  });

  // What the wallet has staked (spec 038): the Staking section under the
  // tokens, and its USD in the total. A failed read adds nothing.
  const staking = useHomeStaking({
    publicKey: activeBlockchainAccount?.getReceiveAddress(),
    networkId: networkId ?? undefined,
    tokens,
    usdTotal,
  });
  const totalNote = useTotalNote(staking.unpriced, pricesUnavailable);

  // Warm the chains the user is not looking at, so the first swipe of the
  // session lands on a number instead of a skeleton. One request per inactive
  // chain per app load — see the hook for why it is not per switch.
  usePrefetchBalances({
    account: activeAccount,
    networkIds: allNetworks.map((network) => network.id as NetworkId),
    activeNetworkId: (networkId ?? undefined) as NetworkId | undefined,
    pathIndex,
    includeSpam: showUnverifiedTokens,
  });

  // RQ handles refetch-on-focus via QueryClient defaults (refetchOnWindowFocus).
  // A receive only shows once something asks again; the chain's report of
  // activity on the account is that cue.
  useAccountActivity(ready ? activeBlockchainAccount : null, activeAccount?.id);

  // Clear switching network flag once new data has loaded
  useEffect(() => {
    if (!loading && switchingNetwork) {
      accountActions.clearSwitchingNetwork();
    }
  }, [loading, switchingNetwork, accountActions]);

  const address = activeBlockchainAccount?.getReceiveAddress() ?? '';

  // The installed Powerups, as Home surfaces — the registry and the copy come
  // through the shared registry (aliased out with the build flag off), so a
  // build with Powerups off passes an empty list and the shell never hears
  // of them (`useHomePowerupTabs`, shared with the extension's HomePage).
  // The backend's kill switch for the network the account stands on (spec
  // 029 §5.2): fail closed, so until the catalogue answers no Powerup is
  // offered, and a switched-off one keeps its tab only to show why.
  // A Powerup that needs more than a network (SKR: Seed Vault) is left out
  // on a device without it (spec 040). A watch-only account holds no key, so
  // it sees its assets and NFTs and no Powerup: no tab, no catalogue entry.
  const {
    allowlist: networkAllowlist,
    unverified: availabilityUnverified,
    retry: retryAvailability,
  } = useNetworkPowerups(networkId ?? null);
  const deviceCapabilities = useDeviceCapabilities();
  const watchOnly = isWatchOnlyAccount(activeAccount);
  const powerupAllowlist = useMemo(
    () =>
      watchOnly
        ? EMPTY_POWERUP_ALLOWLIST
        : allowlistForDevice(networkAllowlist, POWERUPS, deviceCapabilities),
    [watchOnly, networkAllowlist, deviceCapabilities]
  );
  // The check failed with no answer held: an installed Powerup's tab is
  // missing and nothing else says why.
  const powerupsUnverified =
    availabilityUnverified &&
    !watchOnly &&
    hasInstalledPowerupTab(POWERUPS, installed, networkId ?? null);
  const powerupTabs = useHomePowerupTabs({
    installed,
    powerups: POWERUPS,
    allowlist: powerupAllowlist,
  });

  // The shell's state — page index, per-page balances, the network the screen
  // stands on, the offered sub-tabs and which wrapper owns a change — lives once
  // in shared; this screen renders it (`useHomeShell`).
  const {
    activeBlockchainIndex,
    blockchainBalances,
    currentNetworkId,
    currentChain,
    effectiveSubTab,
    setActiveSubTab,
    setSubTabOrder,
    subTabs,
    subTabsSettled,
    taskHasPrior,
    subTabHasPrior,
    chainHasPrior,
    selectBlockchain,
  } = useHomeShell({
    allNetworks,
    networkId,
    activeAccountId: activeAccount?.id,
    networksAccounts,
    balance: {
      usdTotal: staking.totalWithStakes,
      nativeAmount,
      changePercent,
      changeAmount,
      // The skeleton stays until staking answers, so the total does not jump.
      hasData: hasData && !staking.pending,
    },
    isTaskEngaged,
    surfaceKey,
    changeNetwork: accountActions.changeNetwork,
    powerupTabs,
    powerupsHydrated,
    allPowerupKeys: POWERUP_TAB_KEYS,
  });

  // Focus mode (owner, 2026-09-11): on a Powerup's sub-tab the balance block
  // — chain selector, total, Send / Receive / Activity — leaves, and the
  // sub-tab row rises to where the chain selector stood. Portfolio or NFTs
  // bring it all back. A container transform: the row is one element whose
  // position interpolates; the balance sinks out under it.
  // Two beats, not one (owner, on device): the underline reaches the tab
  // first and stops; only then does the header move. So the mode follows the
  // tab one underline-slide later.
  const wantsPowerupMode = powerupTabs.some((tab) => tab.key === effectiveSubTab);
  // Three beats, never overlapping (owner, on device): the underline reaches
  // the tab and stops; the balance sinks while the row holds its place; only
  // then does the row travel. Coming back, the row travels down first and
  // the balance floats into the room it left. `useFocusModePhase` keeps the
  // clock; this screen draws each phase.
  const focusPhase = useFocusModePhase(wantsPowerupMode, isReduceMotionEnabled);
  // The content follows the row, never the tap (owner, 2026-09-16): only the
  // tab that has come to rest — underline slid, or row risen / come down —
  // has its content drawn. Until then the region is empty: the outgoing
  // content sinks at the tap, the incoming one floats into a row that stopped.
  const { isPowerupMode, settledSubTab } = useHomeSubTabContent({
    effectiveSubTab,
    powerupTabs,
    focusPhase,
    isReduceMotionEnabled,
  });
  // The block's height, measured while shown, so its room can be held while
  // it sinks and given back before it floats in.
  const [balanceHeight, setBalanceHeight] = useState<number | null>(null);
  // The row travels exactly as long as the balance's verb, on the verb's
  // travel curve: the sink's length while the balance leaves, the float's
  // while it comes back (owner: same duration, no exceptions).
  const headerLayout = isReduceMotionEnabled
    ? undefined
    : LinearTransition.duration(
        focusPhase === 'gone' || focusPhase === 'sinking' ? SINK_OUT_MS : FLOAT_IN_MS
      ).easing(Easing.bezier(...motionEasing.settle.native));

  // BE drops unknown-only-tagged SPL tokens by default; developer mode opts
  // in via `includeSpam` on `useBalance` above. Trust the BE list as-is.
  const tokenListItems = useMemo(() => tokens.map(mapBalanceToToken), [tokens]);
  // The token list preference (spec 044): which rows show and whether the rest
  // are unfolded. The tab stays mounted under a token's screen, so the state
  // survives the visit.
  const tokenFold = useTokenListFold({
    tokens: tokenListItems,
    address: activeBlockchainAccount?.getReceiveAddress(),
    networkId: currentNetworkId,
  });

  // Bitcoin coin info + chart data via the shared React Query hook (WP4) —
  // same hook web/extension's HomePage and this app's token detail screen use.
  const bitcoin = useHomeBitcoinMarket({
    currentChain,
    currentNetworkId,
    chartPeriod: bitcoinChartPeriod,
    nativeAmount,
    usdTotal,
  });

  // Handle chart period change
  const handleChartPeriodChange = useCallback((period: PriceChartPeriod) => {
    setBitcoinChartPeriod(period);
  }, []);

  // Handlers
  // Send is a flow of four screens now (spec 018), not a sheet: the first of
  // them is a route like Activity's. The watch-only guard stays on the control
  // *and* on the route — `sendDisabled` below hides the door, the send stack's
  // layout locks it.
  const handleSendPress = useCallback(() => {
    router.push('/send');
  }, [router]);

  const handleReceivePress = useCallback(() => {
    setReceiveSheetVisible(true);
  }, []);

  const handleReceiveSheetClose = useCallback(() => {
    setReceiveSheetVisible(false);
  }, []);

  // The header's copy affordance. Silent by design: the row shows its own
  // checkmark, so a toast on top of it would say the same thing twice.
  const handleHeaderCopyAddress = useCallback(async () => {
    if (!activeBlockchainAccount) return;
    await Clipboard.setStringAsync(activeBlockchainAccount.getReceiveAddress());
  }, [activeBlockchainAccount]);

  const handleReceiveSheetCopy = useCallback(async () => {
    if (!activeBlockchainAccount) return false;
    try {
      await Clipboard.setStringAsync(activeBlockchainAccount.getReceiveAddress());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return true;
    } catch (error) {
      console.warn('Failed to copy address:', error);
      return false;
    }
  }, [activeBlockchainAccount]);

  // Activity is a screen of its own (CORE 08) — the pill is a route, not a
  // sheet toggle, and the list owns its own transaction state there.
  const handleActivityPress = useCallback(() => {
    router.push('/activity');
  }, [router]);

  // Token detail is a screen now, not a sheet (spec 019) — the row pushes
  // `/token/[id]` with the mint as `id`; the route resolves the token itself
  // from the same reactive balance list this screen reads.
  const handleTokenPress = useCallback(
    (token: Token) => {
      router.push({ pathname: '/token/[id]', params: { id: token.address } });
    },
    [router]
  );

  const handleBlockchainChange = useCallback(
    (_blockchain: BlockchainId, index: number) => {
      if (!selectBlockchain(index)) return;
      // The incoming chain's list starts at the top, so the offset the fade
      // reads must start over with it — the same reset the sub-tab switch
      // does. Without it a chain switched while scrolled kept a top fade over
      // content that was no longer scrolled.
      topFadeOpacity.setValue(0);
    },
    [selectBlockchain, topFadeOpacity]
  );

  // Handle scroll to show/hide top fade gradient dynamically
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetY = event.nativeEvent.contentOffset.y;
      // Fade in when scrolled down, fade out when at top
      const opacity = Math.min(offsetY / TOP_FADE_SCROLL_RANGE, 1);
      topFadeOpacity.setValue(opacity);
    },
    [topFadeOpacity]
  );

  // The tab is only offered where it means something, so there is nothing to
  // snap: opening NFTs used to drag the balance carousel back to Solana, which
  // moved the chain the user was standing on without being asked (owner ruling
  // 3, spec 026).
  const handleSubTabChange = useCallback(
    (key: string) => {
      // Each sub-tab has its own scroll view, so the offset the fade reads
      // must start over with it.
      topFadeOpacity.setValue(0);
      setActiveSubTab(key as SubTabKey);
    },
    [topFadeOpacity, setActiveSubTab]
  );

  // A Powerup's task ends on Home's own ground: the portfolio the new
  // balances belong to, not the form that is already reset behind the user.
  const returnToPortfolio = useCallback(() => setActiveSubTab('portfolio'), [setActiveSubTab]);

  const handleOrderPress = useCallback(() => setOrderSheetVisible(true), []);
  const handleOrderSheetClose = useCallback(() => setOrderSheetVisible(false), []);

  // The catalogue drawer's own state and entries — shared with the
  // extension's HomePage (`useHomePowerupsCatalog`). Entries are the
  // registry's for the active network plus the developer-only mocks; an
  // installed one keeps its place in its tier and says it is installed
  // there. Only a real Powerup can be installed: the mocks advertise
  // nothing the wallet can open, so the catalogue refuses to give them a tab.
  const {
    catalogVisible,
    handleCatalogToggle,
    handleCatalogClose,
    catalogEntries,
    handleInstall,
    removableTabKeys,
    openCatalogAt,
    catalogFocusId,
  } = useHomePowerupsCatalog({
    powerupTabs,
    installed,
    install,
    networkId: currentNetworkId,
    powerups: POWERUPS,
    getCatalog: getPowerupCatalog,
    allowlist: powerupAllowlist,
    onOpenTab: (id) => setActiveSubTab(id as HomeSubTabKey),
  });
  useEffect(() => {
    if (watchOnly) handleCatalogClose();
  }, [watchOnly, handleCatalogClose]);

  // Staked SOL opens its stake accounts; Staked SKR opens the SKR Powerup's
  // tab, or the catalogue on its detail to install it (spec 039).
  const skrTabOffered = subTabs.some((tab) => tab.key === 'skr');
  const handleStakingPress = useCallback(
    (token: Token) => {
      if (token.address === STAKED_SOL_KEY) router.push('/staking');
      else if (token.address === STAKED_SKR_KEY) {
        if (skrTabOffered) setActiveSubTab('skr');
        else openCatalogAt('skr' satisfies PowerupId);
      }
    },
    [router, setActiveSubTab, skrTabOffered, openCatalogAt]
  );
  const skrOffered = powerupAllowlist.enabled.includes('skr' satisfies PowerupId);
  const stakingBlocks = stakingSectionBlocks(
    {
      tokens: staking.tokens,
      onPress: handleStakingPress,
      canPress: (token) => token.address !== STAKED_SKR_KEY || skrOffered,
      hiddenBalance,
    },
    t
  );

  // Memoize the empty component
  // IMPORTANT: This hook must be called BEFORE any early returns to follow React's Rules of Hooks
  // The list only renders this once the load settled (TokenList shows the
  // skeleton only while `balanceState` is 'loading'), so there is no loading
  // branch here. A failed load with nothing cached is an error state, never
  // "No tokens found" — PRODUCT.md keeps those two answers distinguishable.
  const ListEmptyComponent = useMemo(
    () =>
      balanceState === 'error' ? (
        <StateBlock
          tone="error"
          testID="token-list-error"
          title={t('wallet.tokens_load_error', "Your tokens couldn't be loaded right now.")}
          onRetry={refresh}
          retryLabel={t('actions.retry', 'Retry')}
          retryTestID="token-list-retry-button"
        />
      ) : (
        <StateBlock
          tone="empty"
          title={t('wallet.no_tokens_found', 'No tokens found')}
          body={t(
            'wallet.tokens_empty_subtitle',
            'Your tokens will appear here once you receive some'
          )}
        />
      ),
    [balanceState, refresh, t]
  );

  // Loading state - wait for hook to be ready
  // Note: If we're on this screen, the lock overlay has been
  // dismissed, which means unlock succeeded and accounts should be loaded
  // DESIGN.md §Sheets: the loading state is the `ShimmerRect` pulse rather
  // than a spinner. The screen below (once `ready`) shows this same skeleton
  // while `balanceState === 'loading'` (see the sub-tabs content further
  // down), so a bare mount waiting on the accounts hook gets the identical
  // shape rather than a second, spinner-based idiom for the same wait.
  //
  // The same wait covers a wallet whose blockchain accounts are not in memory
  // yet — the pre-unlock placeholder, whose networks stay empty until the vault
  // is decrypted. It is a wait, not a dead end: which network and slot a wallet
  // can be read on is decided in `packages/shared` (`resolveActiveSlot`), which
  // heals a stored pair the active wallet does not hold. This screen renders
  // the whole chrome — header, carousel, sub-tabs — so a terminal message here
  // would take the only navigation on screen away with it (there is no tab bar)
  // and leave the user with nothing but a reinstall.
  if (!ready || !activeAccount || !activeBlockchainAccount) {
    return (
      <View style={[styles.container, styles.tabGutter]} testID="home-loading">
        <SkeletonRow padding="lg" leadingSize={44} trailingWidth={64} count={5} />
      </View>
    );
  }

  // `address` is defined above, next to the account state it comes from.

  // The block above the content. It is fixed on both sub-tabs — nothing above
  // the sub-tab row scrolls (owner, 2026-09-01).
  const balanceBlock = (
    <View>
      <BalanceHeader
        blockchains={blockchainBalances}
        hiddenBalance={hiddenBalance}
        onToggleVisibility={toggleHidden}
        onBlockchainChange={handleBlockchainChange}
        activeIndex={activeBlockchainIndex}
        onSendPress={handleSendPress}
        onReceivePress={handleReceivePress}
        onActivityPress={handleActivityPress}
        sendDisabled={watchOnly}
        note={totalNote}
      />
    </View>
  );

  const subTabsRow = (
    <PortfolioSubTabs
      tabs={subTabs}
      activeKey={effectiveSubTab}
      onChange={handleSubTabChange}
      onOrderPress={handleOrderPress}
      settled={subTabsSettled}
    />
  );

  // A Powerup the backend switched off keeps its tab; its surface is the
  // reason, never a blank (spec 029 §5.2).
  const activePowerupTab = powerupTabs.find((tab) => tab.key === effectiveSubTab);
  const activePowerupDisabledReason = activePowerupTab?.disabledReason;
  const powerupTabContent = (
    <View style={styles.listContainer} testID={`home-powerup-${effectiveSubTab}`}>
      {activePowerupDisabledReason ? (
        // Home draws this state, not the Powerup, so it takes the tab gutter here.
        <View style={styles.tabGutter}>
          <StateBlock
            tone="empty"
            testID={`home-powerup-disabled-${activePowerupDisabledReason}`}
            title={t(`powerups.disabled.${activePowerupDisabledReason}`, {
              name: activePowerupTab?.label,
            })}
          />
        </View>
      ) : (
        <PowerupTabBody
          tabKey={effectiveSubTab}
          onNavigateHome={returnToPortfolio}
          sheetHeight={catalogHeight}
        />
      )}
    </View>
  );

  // The one mask on this screen: the seam between the fixed row above and the
  // list scrolling under it. It starts on the ramp's own top stop and ends on
  // that same colour at alpha 0, so it clears without smudging on either
  // ground. There is no opaque band any more — nothing scrolls under the
  // header for a band to hide.
  const topFade = (
    <Animated.View
      style={[styles.topFadeGradient, { opacity: topFadeOpacity }]}
      pointerEvents="none"
    >
      <LinearGradient colors={semantic.water.fadeTop} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );

  return (
    <View style={styles.container} testID="home-screen">
      {/* The identity line. It belongs to Home and is mounted here rather than
          in the tab shell: the shell renders under every pushed screen, so a
          header mounted there painted over the title of Settings and Wallets.
          It is the screen's first child in flow — it owns its top padding
          (safe area + `screenTop`) and nothing scrolls behind it. */}
      <WalletHeader
        // Surfaces WITH the content, as its sibling: the header's own
        // chrome-scale float plays at the same moment as `home-content`'s,
        // never nested inside it (owner, 2026-09-02 — the header used to hold
        // still while the screen came back). Prefixed: it shares the parent
        // with `home-content`, and two siblings cannot carry the same key.
        key={`header-${surfaceKey}`}
        accountName={activeAccount?.name || t('wallet.unnamed_account', 'Account')}
        address={activeBlockchainAccount?.getReceiveAddress() || ''}
        onCopyAddress={handleHeaderCopyAddress}
        onSettingsPress={() => router.push('/settings')}
        onWalletPress={() => router.push('/wallets')}
        networkId={currentNetworkId}
        avatarUrl={activeAccount?.avatar}
      />
      {/* The balance, the sub-tabs, the content and the FAB are CONTENT, not
          chrome: when a task engages the shell they leave with the verb at
          full depth (the chrome's half depth is the header row's business, not
          theirs). Conditional render is the mechanism — the same one the
          a review's step changes use — so unmount plays the sink and remount plays
          the float. The wrapper sits inside the screen, which is itself a
          sibling of the mounted ground in `(tabs)/_layout.tsx`: the water
          never travels with it. */}
      {!isTaskEngaged && (
        <Reanimated.View
          // Keyed on the surface count: the content remounts — and floats —
          // when the lock overlay leaves, instead of having floated unseen
          // under it. Mounted while still locked it owes no verb; the float
          // belongs to the surfacing.
          key={surfaceKey}
          testID="home-content"
          style={[styles.content, coverFloatStyle]}
          entering={
            accountState.locked
              ? undefined
              : floatEntering(isReduceMotionEnabled, {
                  delayMs: taskHasPrior ? FLOAT_DELAY_MS : 0,
                })
          }
          exiting={sinkExiting(isReduceMotionEnabled)}
        >
          {/* Fixed on both sub-tabs, and mounted under ONE parent so the row
              is the same instance across a switch: `UnderlineTabs` only slides
              its underline if it is not remounted. */}
          <Reanimated.View layout={headerLayout} style={styles.pinnedHeader}>
            {/* The balance's room. While the block sinks the room stays, at
                the height the block had, so the row under it does not move
                until the block is gone; on the way back the room returns
                empty first, and the block floats into it. */}
            {focusPhase !== 'gone' && (
              <View
                testID="home-balance-room"
                style={
                  focusPhase !== 'shown' && balanceHeight !== null
                    ? { height: balanceHeight }
                    : undefined
                }
                onLayout={
                  focusPhase === 'shown'
                    ? (event) => setBalanceHeight(event.nativeEvent.layout.height)
                    : undefined
                }
              >
                {focusPhase === 'shown' && (
                  <Reanimated.View
                    key="home-balance"
                    testID="home-balance-block"
                    entering={floatEntering(isReduceMotionEnabled)}
                    exiting={sinkExiting(isReduceMotionEnabled)}
                  >
                    {balanceBlock}
                  </Reanimated.View>
                )}
              </View>
            )}
            {/* The row carries its own `layout`: Reanimated animates the frame
                of the view that holds the prop, so a parent's `layout` never
                moves a child. It travels when the room above leaves or
                returns — the sink's length up, the float's down. */}
            <Reanimated.View
              ref={subTabsRef}
              onLayout={handleSubTabsLayout}
              collapsable={false}
              layout={headerLayout}
              style={[styles.pinnedSubTabs, isPowerupMode && styles.pinnedSubTabsRisen]}
            >
              {subTabsRow}
            </Reanimated.View>
          </Reanimated.View>

          {/* The content region plays the verb on a sub-tab change: the
              outgoing list sinks, the incoming one floats — NFTs used to
              appear from nothing (owner, on device). Keyed by sub-tab so the
              change is a remount, the same mechanism the chain change uses; the
              block above it holds still (rule four). */}
          {settledSubTab === effectiveSubTab && (
            <Reanimated.View
              key={settledSubTab}
              testID="home-subtab-content"
              style={styles.chainContent}
              // Rides the header's move: as the block above shrinks, the content
              // follows it up on the same clock instead of jumping.
              layout={headerLayout}
              // No beat before the float: the wait for the row already held it.
              entering={subTabHasPrior ? floatEntering(isReduceMotionEnabled) : undefined}
              exiting={subTabHasPrior ? sinkExiting(isReduceMotionEnabled) : undefined}
            >
              {settledSubTab === 'portfolio' ? (
                <>
                  {/* Partial-load failure: keep whatever data loaded visible;
                  retry is pull-to-refresh on the token list. Only 'ready'
                  carries data, so a total failure is left to the list's own
                  error state rather than told "shown data may be incomplete". */}
                  {/* A wallet created without the phrase check (DEV-208): it
                  stays until the phrase is confirmed. */}
                  {phraseBackup.needsBackup && (
                    <View style={styles.balanceErrorBanner} testID="phrase-reminder">
                      <WarningNotice
                        tone="warning"
                        title={t('phrase_check.reminder_title')}
                        actionPlacement="trailing"
                        action={
                          <TextButton
                            onPress={phraseBackup.openBackup}
                            testID="phrase-reminder-open"
                          >
                            {t('phrase_check.reminder_action')}
                          </TextButton>
                        }
                      >
                        {t('phrase_check.reminder_body')}
                      </WarningNotice>
                    </View>
                  )}

                  {powerupsUnverified && (
                    <View style={styles.balanceErrorBanner} testID="powerups-unverified">
                      <WarningNotice
                        tone="warning"
                        title={t('powerups.unverified')}
                        actionPlacement="trailing"
                        action={
                          <TextButton
                            onPress={retryAvailability}
                            testID="powerups-unverified-retry"
                          >
                            {t('powerups.unverified_retry')}
                          </TextButton>
                        }
                      />
                    </View>
                  )}

                  {balanceError && balanceState === 'ready' && !switchingNetwork && (
                    <View style={styles.balanceErrorBanner} testID="balance-load-error">
                      <WarningNotice
                        tone="warning"
                        title={t(
                          'wallet.partial_load_error',
                          "Some balances couldn't be loaded. Shown data may be incomplete."
                        )}
                      />
                    </View>
                  )}

                  {/* Scrollable Token List or Bitcoin View.
                  Keyed by chain so switching chains replaces the whole container
                  with the sink and the float: the outgoing chain's content
                  sinks 12dp as its light goes, the incoming one floats up into
                  place. The frame above holds still; only the content travels.
                  Under reduce motion both props are undefined and the change
                  stays instant. */}
                  <View style={styles.listContainer}>
                    <Reanimated.View
                      key={currentNetworkId}
                      testID="home-chain-content"
                      style={styles.chainContent}
                      // Only a chain change moves this wrapper. It remounts on a
                      // task hand-back too (it lives inside `home-content`), and
                      // animating there stacked a second sink/float on the one
                      // the screen was already playing.
                      entering={
                        chainHasPrior
                          ? floatEntering(isReduceMotionEnabled, { delayMs: FLOAT_DELAY_MS })
                          : undefined
                      }
                      exiting={chainHasPrior ? sinkExiting(isReduceMotionEnabled) : undefined}
                    >
                      {currentChain === 'bitcoin' ? (
                        // Bitcoin lives inside Portfolio with chart, market data
                        // and about — it has no asset-detail screen of its own.
                        <BitcoinColumn
                          styles={styles}
                          bitcoin={bitcoin}
                          chartPeriod={bitcoinChartPeriod}
                          onChartPeriodChange={handleChartPeriodChange}
                          balanceState={balanceState}
                          hiddenBalance={hiddenBalance}
                          ListEmptyComponent={ListEmptyComponent}
                          bottomOffset={floatingBottomOffset}
                          onScroll={handleScroll}
                        />
                      ) : (
                        // Normal token list for Solana/Ethereum
                        <TokenList
                          tokens={tokenFold.tokens}
                          loading={balanceState === 'loading'}
                          onTokenPress={handleTokenPress}
                          hiddenBalance={hiddenBalance}
                          ListEmptyComponent={ListEmptyComponent}
                          // The price provider's credit closes the list (its
                          // terms: once per screen that shows its prices).
                          ListFooterComponent={
                            <>
                              {tokenFold.foldedCount > 0 && balanceState !== 'loading' && (
                                <TokenListFoldRow
                                  foldedCount={tokenFold.foldedCount}
                                  expanded={tokenFold.expanded}
                                  onToggle={tokenFold.toggle}
                                />
                              )}
                              {stakingBlocks.length > 0 && (
                                <View style={styles.stakingSection}>
                                  <BlockList testID="staking-section" blocks={stakingBlocks} />
                                </View>
                              )}
                              <DataAttribution networkId={currentNetworkId} />
                            </>
                          }
                          onRefresh={refresh}
                          onScroll={handleScroll}
                          scrollEventThrottle={16}
                          contentContainerStyle={[
                            styles.listContent,
                            styles.tabGutter,
                            { paddingBottom: floatingBottomOffset },
                          ]}
                          blockchain={currentChain}
                        />
                      )}
                    </Reanimated.View>
                    {/* Top fade gradient - shows only when scrolled, fades in dynamically */}
                    {topFade}
                  </View>
                </>
              ) : settledSubTab === 'nfts' ? (
                // NFTs: the grid owns the only scroll view in the content region,
                // and everything above it is the same fixed block Portfolio shows.
                <View style={styles.listContainer}>
                  <NftsTab
                    contentContainerStyle={styles.tabGutter}
                    onScroll={handleScroll}
                    scrollEventThrottle={16}
                  />
                  {topFade}
                </View>
              ) : (
                // An installed Powerup's own surface. The confirmation is core's
                // and covers the whole app when the user signs (spec 027 §2).
                powerupTabContent
              )}
            </Reanimated.View>
          )}
        </Reanimated.View>
      )}

      {/* The `+`. It floats over the content and opens the catalogue; while
          the catalogue is up the plus turns into the close mark. It leaves
          with the content when a task takes the screen. */}
      {POWERUPS_ENABLED && !isTaskEngaged && !watchOnly && (
        // Floats in with the content after the lock; a layer of its own, so
        // the float does not overwrite the button's leap transform.
        <Reanimated.View
          pointerEvents="box-none"
          style={[StyleSheet.absoluteFill, fabCoverFloatStyle]}
        >
          <PowerupsFab
            open={catalogVisible}
            onPress={handleCatalogToggle}
            bottomOffset={floatingBottomOffset}
          />
        </Reanimated.View>
      )}

      {/* The catalogue: a drawer of Home, stopping just below the Send /
          Receive / Activity row so the balance stays in view above it. */}
      {PowerupsCatalog && (
        <PowerupsCatalog
          visible={catalogVisible}
          onClose={handleCatalogClose}
          entries={catalogEntries}
          onInstall={handleInstall}
          onUninstall={uninstall}
          saveFailed={powerupsSaveFailed}
          focusId={catalogFocusId}
          height={catalogHeight}
        />
      )}

      {/* The sub-tab arrangement. It applies live: the row above re-flows as
          rows are dropped, and there is nothing to save. Portfolio and NFTs
          are the wallet itself; a Powerup's tab carries a `−` that uninstalls
          it. */}
      <HomeTabOrderSheet
        visible={orderSheetVisible}
        onClose={handleOrderSheetClose}
        tabs={subTabs}
        onOrderChange={setSubTabOrder}
        removableKeys={removableTabKeys}
        onRemove={uninstall}
      />

      {/* Receive Sheet */}
      <ReceiveSheet
        visible={receiveSheetVisible}
        onClose={handleReceiveSheetClose}
        address={address}
        // networkId is the single chain source for sheet props — `address`
        // already derives from it.
        blockchain={currentChain}
        // Off mainnet the sheet names the environment under the code: a
        // deposit to a devnet address is not money (spec 026 D6).
        networkLabel={getNetworkLabel(currentNetworkId) ?? undefined}
        onCopy={handleReceiveSheetCopy}
      />
    </View>
  );
}
