import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  useAccountActivity,
  useAccountsContext,
  isWatchOnlyAccount,
  useAvailableNetworks,
  useBalance,
  useTransactions,
  useDerivedAccountsScan,
  useHomeShell,
  useHomePowerupTabs,
  useHomePowerupsCatalog,
  useInstalledPowerups,
  mapBalanceToToken,
  STAKED_SKR_KEY,
  STAKED_SOL_KEY,
  useStakeAccountsScreen,
  useHomeStaking,
  useTotalNote,
  useTokenListFold,
  type HomeSubTabKey,
  getNetworkLabel,
  getHeldNetworkIds,
  spacing,
  type SettingsPanelEntry,
  type BlockchainId,
  type NetworkId,
  type PriceChartPeriod,
  type Token,
  type SendToken,
  usePrefetchBalances,
  useDeveloperModeSettings,
  useSendContacts,
  FLOAT_IN_MS,
  SINK_OUT_MS,
  motionMs,
  useFocusModePhase,
  type FocusModePhase,
  hasInstalledPowerupTab,
  useNetworkPowerups,
  allowlistForDevice,
  EMPTY_POWERUP_ALLOWLIST,
  type DeviceCapability,
  useHomeSubTabContent,
  isSignableAccount,
} from '@salmon/shared';
import {
  WalletHeader,
  BalanceHeader,
  PortfolioSubTabs,
  HomeTabOrderSheet,
  DerivedAccountsSheet,
  NftsTab,
  SinkFloat,
  SlideStack,
  TokenDetailPage,
  NftDetailPage,
  ActivityPage,
  StakeAccountsPage,
  ReceiveSheet,
  useTaskChrome,
  WalletsScreen,
  DepthBackground,
  ScalesBackground,
  SendPage,
  PowerupsFab,
  useReducedMotion,
  floatEntering,
  sinkExiting,
  VIEW_TRANSITION_MS_VAR,
  StateBlock,
} from '../../components';

import { SettingsPage } from '../settings';
import {
  POWERUPS,
  POWERUP_TAB_KEYS,
  POWERUPS_ENABLED,
  PowerupsPage,
  getPowerupCatalog,
} from '@salmon/ui/powerups';
import type { PowerupId } from '@salmon/shared/powerups';

import { PlaceholderPage } from './PlaceholderPage';
import { renderPowerupBody, renderPowerupScreen } from './powerup-bodies';
import { PortfolioColumn } from './PortfolioColumn';
import {
  TOP_FADE_SCROLL_RANGE,
  bottomFadeStyle,
  containerStyle,
  contentRegionStyle,
  fillColumnStyle,
  pinnedHeaderStyle,
  tabGutterStyle,
  risenSubTabsStyle,
  subTabsStyle,
  balanceBlockStyle,
  screenStyle,
  topSeamFadeStyle,
} from './home-styles';
import { createRecipientCheckAccess } from '../../lib/recipient-check-access';
import { PAGE_DEPTH, type PageView } from './pages';
import { useHomeMarketData } from './useHomeMarketData';
import { useHomeNftFlow } from './useHomeNftFlow';

/** The two in-page sub-tabs — the shell's key, kept under its old local name. */
type SubTabKey = HomeSubTabKey;

interface HomePageProps {
  onAddAccount: () => void;
}

/**
 * Home page component displayed when wallet is unlocked.
 * Shows account info and provides access to main wallet features.
 */
/** The extension runs on no phone: it has no device capability to offer. */
const NO_DEVICE_CAPABILITIES: readonly DeviceCapability[] = [];

export function HomePage({ onAddAccount: _onAddAccount }: HomePageProps) {
  const { t } = useTranslation();
  const [state, actions] = useAccountsContext();
  const { ready, activeAccount, activeBlockchainAccount, networkId } = state;
  // The browser permission Noventia's recipient check asks for on the review.
  const recipientCheckAccess = useMemo(() => createRecipientCheckAccess(), []);

  // The two "show me more" flags come from the provider the side panel root
  // mounts (the same one mobile's `(app)` stack mounts), so every screen
  // reads one value and an older wallet gets its mirror addresses derived.
  const { developerNetworks, showUnverifiedTokens } = useDeveloperModeSettings();

  // The offer: the enabled networks this wallet actually holds an account on.
  // The filtering used to happen here, after the hook had already dropped the
  // non-mainnet half; the hook owns the whole rule now, so the active network
  // stays offered even with the flag off and the session is never stranded on
  // a page the balance block cannot reach (spec 026).
  // Held means a filled slot, not a present key: `getHeldNetworkIds` is the
  // same rule the active selection resolves against, so the balance block
  // cannot offer a page the session is unable to read.
  const heldNetworkIds = useMemo(
    () => (activeAccount ? getHeldNetworkIds(activeAccount) : undefined),
    [activeAccount]
  );
  const { allNetworks, networksReady } = useAvailableNetworks({
    activeBlockchainAccount: {
      network: {
        environment: (networkId || 'solana-mainnet') as 'solana-mainnet' | 'solana-devnet',
        blockchain: 'solana',
      },
    },
    // The flag comes from the provider, not from this hook's own instance,
    // which reloads only when the network it is keyed on changes and would
    // otherwise stay stale after a settings toggle.
    developerNetworks,
    heldNetworkIds,
    activeNetworkId: networkId,
  });

  // The sheet where the sub-tabs are arranged.
  const [orderSheetVisible, setOrderSheetVisible] = useState(false);

  // True from the moment a send is signed until its outcome has been
  // acknowledged. Before signing this stays false — backing out of a review
  // costs nothing and must stay easy.
  const [flowLocked, setFlowLocked] = useState(false);

  // A task that takes the screen owns it: the Home content leaves with the
  // same verb the chrome does, and comes back on the surfacing count so the
  // float plays when the water clears rather than under the overlay.
  const { isTaskEngaged, surfaceKey } = useTaskChrome();

  // The derived-account scan's question, asked over Home and nowhere else: the
  // scan belongs to the unlocked session, so its answer is taken on the first
  // screen the session lands on.
  const derivedAccounts = useDerivedAccountsScan();

  // Current page view state for navigation
  const [currentPage, setCurrentPage] = useState<PageView>('home');

  // Sheet visibility state
  const [receiveSheetVisible, setReceiveSheetVisible] = useState(false);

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

  // Which panels Settings opens onto (Wallets opens it already deep), and the
  // screen leaving Settings returns to — the page that pushed it.
  const [settingsInitialPanels, setSettingsInitialPanels] = useState<
    SettingsPanelEntry[] | undefined
  >(undefined);
  const [settingsReturnTo, setSettingsReturnTo] = useState<PageView>('home');

  /** Push Settings from the page the user is on, optionally onto a panel. */
  const openSettings = useCallback(
    (panels?: SettingsPanelEntry[]) => {
      setSettingsInitialPanels(panels);
      setSettingsReturnTo(currentPage);
      setCurrentPage('settings');
    },
    [currentPage]
  );

  const handleSettingsClose = useCallback(() => {
    setCurrentPage(settingsReturnTo);
    setSettingsInitialPanels(undefined);
  }, [settingsReturnTo]);

  // Token detail page state
  const [selectedToken, setSelectedToken] = useState<Token | null>(null);
  const [selectedTokenChartPeriod, setSelectedTokenChartPeriod] = useState<PriceChartPeriod>('1M');

  // A watch-only wallet holds no key, so every flow that spends is closed to
  // it. The refusal is enforced in shared; this only keeps the UI honest.
  const isWatchOnly = isWatchOnlyAccount(activeAccount);

  // The NFT flow: the open collectible, its burn review, the one a Send was
  // opened for, and the account that signs for it.
  const {
    selectedNft,
    sendNft,
    burnReviewOpen,
    collectibleSolanaAccount,
    nftFlow,
    handleNftDetailPress,
    handleNftDetailBack,
    handleNftSendPress,
    handleNftBurnPress,
    handleNftBurnBack,
    handleNftBurnSuccessContinue,
    clearSendNft,
    settleAfterSend: settleAfterNftSend,
  } = useHomeNftFlow({ activeAccount, networkId, navigate: setCurrentPage });

  // Bitcoin-specific state
  const [bitcoinChartPeriod, setBitcoinChartPeriod] = useState<PriceChartPeriod>('1M');

  // Fetch balance data for current network
  const {
    tokens,
    usdTotal,
    nativeAmount,
    changePercent,
    changeAmount,
    hasData,
    state: balanceState,
    refresh,
    error: balanceError,
    hiddenBalance,
    toggleHidden,
  } = useBalance({
    account: activeBlockchainAccount,
    networkId: networkId as NetworkId | undefined,
    skip: !ready || !activeBlockchainAccount || !networksReady,
    // BE filters unknown-only-tagged SPL tokens by default; opt in via developer mode.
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
  const totalNote = useTotalNote(staking.unpriced);
  const stakeAccountsScreen = useStakeAccountsScreen({
    publicKey: activeBlockchainAccount?.getReceiveAddress(),
    networkId: networkId ?? undefined,
  });

  // Warm the chains the user is not looking at, so the first arrow press of the
  // session lands on a number instead of a skeleton. One request per inactive
  // chain per app load — see the hook for why it is not per switch.
  usePrefetchBalances({
    account: activeAccount,
    networkIds: allNetworks.map((network) => network.id as NetworkId),
    activeNetworkId: networkId as NetworkId | undefined,
    pathIndex: state.pathIndex,
    includeSpam: showUnverifiedTokens,
  });

  // RQ handles refetch-on-focus via QueryClient defaults (refetchOnWindowFocus).
  // A receive only shows once something asks again; the chain's report of
  // activity on the account is that cue.
  useAccountActivity(ready ? activeBlockchainAccount : null, activeAccount?.id);
  // dApp approval settlement is fired in App.tsx.

  // Fetch transaction history (only when on activity page)
  const accountAddress = activeBlockchainAccount?.getReceiveAddress() || '';
  // Address-book names for the activity rows ("To Alice"), as mobile's Activity.
  const { contacts: activityContacts } = useSendContacts(accountAddress);
  const contactsByAddress = useMemo(
    () => Object.fromEntries(activityContacts.map((contact) => [contact.address, contact.name])),
    [activityContacts]
  );
  const {
    transactions,
    loading: transactionsLoading,
    loadingMore: transactionsLoadingMore,
    error: transactionsError,
    hasMore: transactionsHasMore,
    loadMore: transactionsLoadMore,
    refresh: transactionsRefresh,
  } = useTransactions({
    address: accountAddress,
    networkId: (networkId || 'solana-mainnet') as NetworkId,
    skip: !ready || !activeBlockchainAccount || currentPage !== 'activity',
    account: activeBlockchainAccount,
    includeSpam: showUnverifiedTokens,
  });

  // Navigation handlers
  const handleBack = useCallback(() => {
    setCurrentPage('home');
  }, []);

  // Event handlers
  const handleCopyAddress = useCallback(() => {
    const address = activeBlockchainAccount?.getReceiveAddress();
    if (address) {
      navigator.clipboard.writeText(address);
    }
  }, [activeBlockchainAccount]);

  const handleSettingsPress = useCallback(() => {
    openSettings();
  }, [openSettings]);

  // Wallets is a screen, not a sheet (spec 028 ruling 3): the second tap
  // inside it changes what it is.
  const handleWalletPress = useCallback(() => {
    setCurrentPage('wallets');
  }, []);

  // One add-wallet screen, two entry points. Settings returns to the page
  // that pushed it, so completing lands on the surface the user came from
  // with the new wallet already active.
  const handleAddAccount = useCallback(() => {
    openSettings([{ screen: 'account-add' }]);
  }, [openSettings]);

  // The same rename screen Settings → Accounts → Edit reaches.
  const handleRenameAccount = useCallback(
    (targetAccountId: string) => {
      openSettings([{ screen: 'account-name', props: { accountId: targetAccountId } }]);
    },
    [openSettings]
  );

  // A token's detail opens Send on that token; Home's control opens it on the
  // chain's own asset. Cleared on the way out so the next Send starts clean.
  const [sendInitialToken, setSendInitialToken] = useState<string | undefined>(undefined);

  const handleSendPress = useCallback(() => {
    setSendInitialToken(undefined);
    setCurrentPage('send');
  }, []);

  const handleTokenSendPress = useCallback(() => {
    if (!selectedToken) return;
    setSendInitialToken(selectedToken.address);
    setCurrentPage('send');
  }, [selectedToken]);

  const handleSendBack = useCallback(() => {
    clearSendNft();
    setSendInitialToken(undefined);
    setCurrentPage('home');
  }, [clearSendNft]);

  const handleSendSuccess = useCallback(() => {
    settleAfterNftSend();
    setCurrentPage('home');
    refresh();
  }, [refresh, settleAfterNftSend]);

  const handleReceivePress = useCallback(() => {
    setReceiveSheetVisible(true);
  }, []);

  const handleOrderPress = useCallback(() => setOrderSheetVisible(true), []);
  const handleOrderSheetClose = useCallback(() => setOrderSheetVisible(false), []);

  const handleActivityPress = useCallback(() => {
    setCurrentPage('activity');
  }, []);

  const handleActivityBack = useCallback(() => {
    setCurrentPage('home');
  }, []);

  // A Powerup's pushed screen (Payments' history): which one is up.
  const [powerupScreen, setPowerupScreen] = useState<{ id: HomeSubTabKey; screen: string } | null>(
    null
  );
  const handlePowerupScreenBack = useCallback(() => {
    setCurrentPage('home');
    setPowerupScreen(null);
  }, []);

  const handleTokenPress = useCallback((token: Token) => {
    setSelectedTokenChartPeriod('1M');
    setSelectedToken(token);
    setCurrentPage('tokenDetail');
  }, []);

  const handleTokenDetailBack = useCallback(() => {
    setCurrentPage('home');
    setSelectedToken(null);
  }, []);

  const handleSelectedTokenChartPeriodChange = useCallback((period: PriceChartPeriod) => {
    setSelectedTokenChartPeriod(period);
  }, []);

  // The one mask on this screen, driven straight off the active region's
  // offset — no measurement, no overlay, no scrim (DESIGN.md §Navigation).
  // The opacity is written on the node rather than held in state: a scroll
  // handler that re-rendered Home would re-render the list it is masking.
  const seamFadeRef = useRef<HTMLDivElement>(null);

  const resetSeamFade = useCallback(() => {
    if (seamFadeRef.current) seamFadeRef.current.style.opacity = '0';
  }, []);

  const handleContentScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop } = event.currentTarget;
    if (seamFadeRef.current) {
      seamFadeRef.current.style.opacity = String(Math.min(scrollTop / TOP_FADE_SCROLL_RANGE, 1));
    }
  }, []);

  // The installed Powerups, as Home surfaces — the registry and the copy
  // come through the shared registry (aliased out with the build flag off),
  // so a build with Powerups off passes an empty list
  // (`useHomePowerupTabs`, shared with mobile's HomeScreen).
  // The backend's kill switch for the network the account stands on (spec
  // 029 §5.2): fail closed, so until the catalogue answers no Powerup is
  // offered, and a switched-off one keeps its tab only to show why.
  // A Powerup that needs more than a network (SKR: Seed Vault, a Solana
  // Mobile phone) is never offered here (spec 040). A watch-only account
  // holds no key, so it sees its assets and NFTs and no Powerup: no tab, no
  // catalogue entry.
  const {
    allowlist: networkAllowlist,
    unverified: availabilityUnverified,
    retry: retryAvailability,
  } = useNetworkPowerups(state.networkId ?? null);
  const powerupAllowlist = useMemo(
    () =>
      isWatchOnly
        ? EMPTY_POWERUP_ALLOWLIST
        : allowlistForDevice(networkAllowlist, POWERUPS, NO_DEVICE_CAPABILITIES),
    [isWatchOnly, networkAllowlist]
  );
  // The check failed with no answer held: an installed Powerup's tab is
  // missing and nothing else says why.
  const powerupsUnverified =
    availabilityUnverified &&
    !isWatchOnly &&
    hasInstalledPowerupTab(POWERUPS, installed, state.networkId ?? null);
  const powerupTabs = useHomePowerupTabs({
    installed,
    powerups: POWERUPS,
    allowlist: powerupAllowlist,
  });

  // The shell's state — page index, per-page balances, the network the screen
  // stands on, the offered sub-tabs and which wrapper owns a change — lives once
  // in shared; this page renders it (`useHomeShell`).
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
    subTabHasPrior,
    chainHasPrior,
    selectBlockchain,
  } = useHomeShell({
    allNetworks,
    networkId,
    activeAccountId: activeAccount?.id,
    networksAccounts: activeAccount?.networksAccounts,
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
    changeNetwork: actions.changeNetwork,
    powerupTabs,
    powerupsHydrated,
    allPowerupKeys: POWERUP_TAB_KEYS,
  });

  // A page change on the balance block. The incoming chain's list starts at
  // the top, so the offset the seam fade reads must start over with it.
  const handleBlockchainChange = useCallback(
    (_blockchain: BlockchainId, index: number) => {
      if (selectBlockchain(index)) resetSeamFade();
    },
    [selectBlockchain, resetSeamFade]
  );

  // Each sub-tab has its own scroller, so the offset the seam fade reads must
  // start over with it.
  const handleSubTabChange = useCallback(
    (key: string) => {
      resetSeamFade();
      setActiveSubTab(key as SubTabKey);
    },
    [resetSeamFade, setActiveSubTab]
  );

  // Focus mode, in two beats (owner, on device): the underline reaches the
  // tab first and stops; one underline-slide later the header moves. The DOM
  // plays that second beat as a same-document view transition — the row's
  // position interpolates, the balance cross-fades out — with `flushSync` so
  // the DOM is already in its new layout when the snapshot is taken. No API,
  // or reduce motion: a cut, which is the fallback the API itself prescribes.
  const isReduceMotionEnabled = useReducedMotion();

  // The catalogue is a page of the stack here, so the FAB that opens it
  // unmounts the moment the push happens — it never sees `open` go true.
  // This local flag plays the plus→cross turn on press, before the push, so
  // the button that opens the catalogue still announces it; the FAB remounts
  // at rest when the page comes back, so it never gets stuck as a cross.
  const [fabPressed, setFabPressed] = useState(false);
  const openPowerups = useCallback(() => {
    if (isReduceMotionEnabled) {
      setCurrentPage('powerups');
      return;
    }
    setFabPressed(true);
    setTimeout(() => setCurrentPage('powerups'), motionMs.drift);
  }, [isReduceMotionEnabled]);
  // The FAB remounts as soon as `home` is back — this drops it back to
  // `false` a beat later, so the fresh mount (still reading `true`) plays the
  // unwind instead of arriving already flat.
  useEffect(() => {
    if (currentPage === 'home') setFabPressed(false);
  }, [currentPage]);

  const wantsPowerupMode = powerupTabs.some((tab) => tab.key === effectiveSubTab);
  // The two moves of the row — up once the block is gone, down before it
  // returns — are same-document view transitions: the row's position
  // interpolates, with `flushSync` so the DOM is already in its new layout
  // when the snapshot is taken. No API, or reduce motion: a cut, which is the
  // fallback the API itself prescribes. The sink and the float of the block
  // are the kit's own verbs on the element, played in place.
  const commitFocusPhase = useCallback(
    (next: FocusModePhase, apply: () => void) => {
      const moves = next === 'gone' || next === 'returning';
      const { startViewTransition } = document as Document & {
        startViewTransition?: (update: () => void) => unknown;
      };
      if (!moves || isReduceMotionEnabled || typeof startViewTransition !== 'function') {
        apply();
        return;
      }
      // The row travels exactly as long as the balance's verb: the sink's
      // length going up, the float's coming down.
      document.documentElement.style.setProperty(
        VIEW_TRANSITION_MS_VAR,
        `${next === 'gone' ? SINK_OUT_MS : FLOAT_IN_MS}ms`
      );
      startViewTransition.call(document, () => flushSync(apply));
    },
    [isReduceMotionEnabled]
  );
  const focusPhase = useFocusModePhase(wantsPowerupMode, isReduceMotionEnabled, {
    commit: commitFocusPhase,
  });
  // The content follows the row, never the tap (owner, 2026-09-16): only the
  // tab that has come to rest has its content drawn; see the mobile twin.
  const { isPowerupMode, settledSubTab, subTabPending } = useHomeSubTabContent({
    effectiveSubTab,
    powerupTabs,
    focusPhase,
    isReduceMotionEnabled,
  });

  // The block's room: its height, read while shown, holds while it sinks and
  // comes back empty before it floats in. The block itself plays the verbs.
  const balanceRef = useRef<HTMLDivElement>(null);
  const [balanceHeight, setBalanceHeight] = useState<number | null>(null);
  const previousPhase = useRef<FocusModePhase>(focusPhase);
  useEffect(() => {
    const was = previousPhase.current;
    previousPhase.current = focusPhase;
    const element = balanceRef.current;
    if (focusPhase === 'sinking' && element) {
      setBalanceHeight(element.getBoundingClientRect().height);
      sinkExiting(element, isReduceMotionEnabled);
    }
    if (focusPhase === 'shown' && was === 'returning') {
      floatEntering(element, isReduceMotionEnabled);
    }
  }, [focusPhase, isReduceMotionEnabled]);

  // BE handles spam/unknown filtering via `includeSpam` above; the rows are
  // mobile's mapping, from shared.
  const formattedTokens = useMemo(() => tokens.map(mapBalanceToToken), [tokens]);
  // The token list preference (spec 044): which rows show and whether the rest
  // are unfolded. Home stays mounted under a token's page, so the state
  // survives the visit.
  const tokenFold = useTokenListFold({
    tokens: formattedTokens,
    address: activeBlockchainAccount?.getReceiveAddress(),
    networkId: currentNetworkId,
  });

  // Bitcoin's row inside Portfolio and the selected token's detail page.
  const { bitcoin, selectedToken: selectedTokenMarket } = useHomeMarketData({
    currentChain,
    nativeAmount,
    usdTotal,
    bitcoinChartPeriod,
    selectedToken,
    selectedTokenChartPeriod,
    tokenDetailOpen: currentPage === 'tokenDetail',
    networkId: networkId ?? undefined,
  });

  const accountName = activeAccount?.name || t('home.unnamed_account', 'Account');

  // Every screen over Home enters from the right and leaves to the right
  // (owner, 2026-09-02) — mobile's stack does it natively; here `SlideStack`
  // reads the page change as a push (depth 1 over Home's 0) or a pop. The
  // catalogue is one of them here (owner, 2026-09-11: on the DOM it is a page,
  // not the sheet mobile draws); an installed Powerup is a sub-tab of Home.
  // Its entries are shared with mobile's HomeScreen (`useHomePowerupsCatalog`):
  // the registry's for the active network plus the developer-only mocks; an
  // installed one keeps its place in its tier and says it is installed there.
  // Only a real Powerup can be installed: the mocks advertise nothing the
  // wallet can open, so the catalogue refuses to give them a tab.
  const {
    catalogEntries,
    handleInstall,
    removableTabKeys,
    openCatalogAt,
    catalogFocusId,
    handleCatalogClose,
  } = useHomePowerupsCatalog({
    powerupTabs,
    installed,
    install,
    networkId: currentNetworkId,
    powerups: POWERUPS,
    getCatalog: getPowerupCatalog,
    allowlist: powerupAllowlist,
    onOpenTab: (id) => {
      setCurrentPage('home');
      setActiveSubTab(id as HomeSubTabKey);
    },
  });
  // Opened on one Powerup (Assets' Staked SKR): the catalogue is a page here.
  useEffect(() => {
    if (catalogFocusId) setCurrentPage('powerups');
  }, [catalogFocusId]);

  // Staked SOL opens its stake accounts; Staked SKR opens the SKR Powerup's
  // tab, or the catalogue on its detail to install it (spec 039).
  const skrTabOffered = subTabs.some((tab) => tab.key === 'skr');
  const handleStakingPress = useCallback(
    (token: Token) => {
      if (token.address === STAKED_SOL_KEY) setCurrentPage('staking');
      else if (token.address === STAKED_SKR_KEY) {
        if (skrTabOffered) setActiveSubTab('skr');
        else openCatalogAt('skr' satisfies PowerupId);
      }
    },
    [setActiveSubTab, skrTabOffered, openCatalogAt]
  );

  const skrOffered = powerupAllowlist.enabled.includes('skr' satisfies PowerupId);
  const canStakingPress = useCallback(
    (token: Token) => token.address !== STAKED_SKR_KEY || skrOffered,
    [skrOffered]
  );

  const activePowerupTab = powerupTabs.find((tab) => tab.key === effectiveSubTab);
  const activePowerupDisabledReason = activePowerupTab?.disabledReason;

  const renderPage = (): React.ReactElement => {
    switch (currentPage) {
      case 'tokenDetail':
        if (selectedToken) {
          return (
            <TokenDetailPage
              token={selectedToken}
              blockchain={currentChain}
              networkId={currentNetworkId}
              chartData={selectedTokenMarket.chartData}
              chartPeriod={selectedTokenChartPeriod}
              onChartPeriodChange={handleSelectedTokenChartPeriodChange}
              coinInfo={selectedTokenMarket.coinInfo}
              marketData={selectedTokenMarket.marketData}
              chartLoading={
                selectedTokenMarket.chartLoading && selectedTokenMarket.chartData.length === 0
              }
              chartPending={selectedTokenMarket.chartPending}
              infoLoading={selectedTokenMarket.infoLoading && !selectedTokenMarket.coinInfo}
              chartError={!!selectedTokenMarket.error && selectedTokenMarket.chartData.length === 0}
              onBack={handleTokenDetailBack}
              onSendPress={
                activeBlockchainAccount && isSignableAccount(activeBlockchainAccount)
                  ? handleTokenSendPress
                  : undefined
              }
            />
          );
        }
        return (
          <PlaceholderPage
            title={t('token.detail.title', 'Token Information')}
            onBack={handleBack}
          />
        );
      case 'nftDetail':
        if (selectedNft) {
          return (
            <NftDetailPage
              nft={selectedNft}
              onBack={handleNftDetailBack}
              onSendPress={handleNftSendPress}
              onBurnPress={handleNftBurnPress}
              actionsUnavailable={isWatchOnly}
              burnStep={
                nftFlow.successKind === 'burn' ? 'success' : burnReviewOpen ? 'review' : 'idle'
              }
              burnPreview={nftFlow.burnPreview}
              burnPreparing={nftFlow.burnPreparing}
              burnSettling={nftFlow.successSettling}
              burning={nftFlow.burning}
              burnError={nftFlow.burnError}
              onBurnBack={handleNftBurnBack}
              onBurnConfirm={() => void nftFlow.confirmBurn()}
              burnSuccessExplorerUrl={nftFlow.explorerUrl}
              onBurnSuccessContinue={handleNftBurnSuccessContinue}
            />
          );
        }
        return <PlaceholderPage title={t('nft.detail.title', 'NFT Detail')} onBack={handleBack} />;
      case 'send': {
        // A collectible is signed by the account that owns it.
        const sendAccount = sendNft ? collectibleSolanaAccount : activeBlockchainAccount;
        if (!sendAccount) {
          return <PlaceholderPage title={t('token.action.send', 'Send')} onBack={handleSendBack} />;
        }
        return (
          <SendPage
            tokens={formattedTokens as SendToken[]}
            blockchain={currentChain}
            networkId={networkId as NetworkId | null}
            account={sendAccount}
            nft={sendNft}
            initialTokenAddress={sendInitialToken}
            onBack={handleSendBack}
            onSuccess={handleSendSuccess}
            loading={balanceState === 'loading'}
            onFlowLockChange={setFlowLocked}
            recipientCheckAccess={recipientCheckAccess}
          />
        );
      }
      case 'powerups':
        // The catalogue is a page of the stack on the DOM (owner, 2026-09-11):
        // a side panel's sheet neither animates well nor fits the detail.
        return PowerupsPage ? (
          <PowerupsPage
            entries={catalogEntries}
            onInstall={handleInstall}
            onUninstall={uninstall}
            saveFailed={powerupsSaveFailed}
            focusId={catalogFocusId}
            onBack={() => {
              handleCatalogClose();
              handleBack();
            }}
          />
        ) : (
          <></>
        );
      case 'wallets':
        // Wallets is a page of its own in the stack, not a layer over Home,
        // so the rescans it asks for are waited on and answered here — the
        // same sheet, mounted where the user is (mobile does the same).
        return (
          <>
            <WalletsScreen
              onBack={handleBack}
              onRename={handleRenameAccount}
              onAddWallet={handleAddAccount}
              onRescan={(id) => void derivedAccounts.rescan(id)}
              scanningAccountId={derivedAccounts.scanningAccountId}
              showUnverifiedTokens={showUnverifiedTokens}
            />
            <DerivedAccountsSheet
              visible={
                derivedAccounts.rescanningAccountId !== null ||
                (derivedAccounts.sheetVisible && derivedAccounts.sheetRequested)
              }
              scanning={derivedAccounts.rescanningAccountId !== null}
              finds={derivedAccounts.finds}
              onImport={(indexes: number[]) => void derivedAccounts.importFinds(indexes)}
              onDismiss={() => void derivedAccounts.dismiss()}
            />
          </>
        );
      case 'settings':
        return <SettingsPage onClose={handleSettingsClose} initialPanels={settingsInitialPanels} />;
      case 'powerupScreen': {
        const page =
          powerupScreen && activeBlockchainAccount
            ? renderPowerupScreen(powerupScreen.id, powerupScreen.screen, {
                publicKey: activeBlockchainAccount.getReceiveAddress(),
                networkId: networkId ?? null,
                onBack: handlePowerupScreenBack,
              })
            : null;
        // Nothing to show (the off build, an unknown name): an empty page
        // rather than a hole in the stack; back still returns home.
        return page ?? <></>;
      }
      case 'staking':
        return (
          <StakeAccountsPage
            onBack={handleBack}
            state={stakeAccountsScreen.state}
            cards={stakeAccountsScreen.cards}
            onRetry={() => void stakeAccountsScreen.refresh()}
          />
        );
      case 'activity':
        return (
          <ActivityPage
            onBack={handleActivityBack}
            transactions={transactions}
            loading={transactionsLoading}
            loadingMore={transactionsLoadingMore}
            hasMore={transactionsHasMore}
            onLoadMore={transactionsLoadMore}
            hiddenBalance={hiddenBalance}
            error={transactionsError}
            onRetry={transactionsRefresh}
            networkId={networkId}
            contacts={contactsByAddress}
          />
        );
      default:
        return <PlaceholderPage title={t('general.page', 'Page')} onBack={handleBack} />;
    }
  };

  const home = (
    <div data-testid="home-screen" style={containerStyle}>
      {/* The ground, mounted once behind every screen: a depth ramp darkening
          toward the abyss, the scales over it, and the bottom fade that ends
          on the ramp's own floor. */}
      <DepthBackground style={{ zIndex: 0 }} />
      <ScalesBackground variant="deepField" style={{ zIndex: 0 }} />
      <div style={bottomFadeStyle} />

      <div style={screenStyle}>
        {/* The identity line. It is the screen's first child in flow — it owns
            its top padding and nothing scrolls behind it. Settings and the
            wallet switcher can change the account or the network, which remounts
            the flow, so both are withheld while a signed transaction is still
            being reported. */}
        <div style={{ paddingTop: spacing.panelTop + spacing.screenTop }}>
          <WalletHeader
            // Surfaces WITH the content, as its sibling: the header's own
            // chrome-scale float plays at the same moment as the screen's,
            // never nested inside it.
            key={surfaceKey}
            accountName={accountName}
            address={accountAddress}
            networkId={currentNetworkId}
            onCopyAddress={handleCopyAddress}
            onSettingsPress={flowLocked ? undefined : handleSettingsPress}
            onWalletPress={flowLocked ? undefined : handleWalletPress}
            avatarUrl={activeAccount?.avatar}
          />
        </div>

        {/* The balance, the sub-tabs and the content are CONTENT, not chrome:
            when a task engages the shell they leave with the verb at full depth
            (the chrome's half depth is the header row's business). A keyed
            `SinkFloat` is the mechanism, so a task hand-back and a surfacing
            both play sink → beat → float on this one wrapper. */}
        {!isTaskEngaged && (
          <SinkFloat
            key={surfaceKey}
            transitionKey={`${surfaceKey}`}
            testID="home-content"
            style={fillColumnStyle}
          >
            {/* Fixed on both sub-tabs, and mounted under ONE parent so the row
                is the same instance across a switch: `UnderlineTabs` only
                slides its underline if it is not remounted. */}
            <div style={pinnedHeaderStyle}>
              {/* Focus mode (owner, 2026-09-11): on a Powerup's sub-tab the
                  balance block leaves and the sub-tab row rises to where the
                  chain selector stood; Portfolio or NFTs bring it back. */}
              {focusPhase !== 'gone' && (
                <div
                  data-testid="home-balance-room"
                  style={
                    focusPhase !== 'shown' && balanceHeight !== null
                      ? { ...balanceBlockStyle, height: balanceHeight, overflow: 'hidden' }
                      : balanceBlockStyle
                  }
                >
                  {focusPhase !== 'returning' && (
                    <div ref={balanceRef} data-testid="home-balance-block">
                      <BalanceHeader
                        testID="balance-header"
                        blockchains={blockchainBalances}
                        hiddenBalance={hiddenBalance}
                        onToggleVisibility={toggleHidden}
                        onBlockchainChange={handleBlockchainChange}
                        activeIndex={activeBlockchainIndex}
                        onSendPress={handleSendPress}
                        onReceivePress={handleReceivePress}
                        onActivityPress={handleActivityPress}
                        sendDisabled={isWatchOnly}
                        note={totalNote}
                      />
                    </div>
                  )}
                </div>
              )}
              <div style={isPowerupMode ? risenSubTabsStyle : subTabsStyle}>
                <PortfolioSubTabs
                  testID="home-sub-tabs"
                  tabs={subTabs}
                  activeKey={effectiveSubTab}
                  onChange={handleSubTabChange}
                  onOrderPress={handleOrderPress}
                  settled={subTabsSettled}
                />
              </div>
            </div>

            {/* The content region plays the verb on a sub-tab change: the
                outgoing list sinks, the incoming one floats. Keyed by sub-tab,
                the same mechanism the chain change uses; the block above it holds
                still (rule four). */}
            <div style={contentRegionStyle}>
              <SinkFloat
                // While the row moves the region is empty under a key of its
                // own, so the outgoing content sinks at the tap; the settled
                // key then floats the new content with no beat — the wait for
                // the row already held it.
                transitionKey={
                  !subTabHasPrior
                    ? 'home-subtab-content'
                    : subTabPending
                      ? `${settledSubTab}->${effectiveSubTab}`
                      : settledSubTab
                }
                holdMs={subTabPending ? undefined : 0}
                testID="home-subtab-content"
                style={fillColumnStyle}
              >
                {subTabPending ? null : settledSubTab === 'portfolio' ? (
                  // Keyed by chain so switching chains replaces the whole column
                  // with the sink and the float: the outgoing chain's content
                  // sinks as its light goes, the incoming one floats up into
                  // place. The frame above holds still; only the content travels.
                  <SinkFloat
                    transitionKey={chainHasPrior ? currentNetworkId : 'home-chain-content'}
                    testID="home-chain-content"
                    style={fillColumnStyle}
                  >
                    <PortfolioColumn
                      currentChain={currentChain}
                      currentNetworkId={currentNetworkId}
                      balanceState={balanceState}
                      balanceError={balanceError}
                      hiddenBalance={hiddenBalance}
                      tokens={formattedTokens}
                      tokenFold={tokenFold}
                      onTokenPress={handleTokenPress}
                      stakingTokens={staking.tokens}
                      onStakingPress={handleStakingPress}
                      canStakingPress={canStakingPress}
                      onRetry={refresh}
                      onRetryPowerups={powerupsUnverified ? retryAvailability : undefined}
                      bitcoin={bitcoin}
                      bitcoinChartPeriod={bitcoinChartPeriod}
                      onBitcoinChartPeriodChange={setBitcoinChartPeriod}
                      onScroll={handleContentScroll}
                    />
                  </SinkFloat>
                ) : settledSubTab === 'nfts' ? (
                  // NFTs: the grid owns the only scroller in the content
                  // region, and everything above it is the same fixed block
                  // Portfolio shows.
                  <NftsTab
                    onNftPress={handleNftDetailPress}
                    includeSpam={showUnverifiedTokens}
                    onScroll={handleContentScroll}
                    contentStyle={{
                      paddingLeft: spacing.screenGutter,
                      paddingRight: spacing.screenGutter,
                      paddingBottom: spacing['2xl'],
                    }}
                  />
                ) : activePowerupDisabledReason ? (
                  // A Powerup the backend switched off keeps its tab; its
                  // surface is the reason, never a blank (spec 029 §5.2).
                  <StateBlock
                    tone="empty"
                    testID={`home-powerup-disabled-${activePowerupDisabledReason}`}
                    style={tabGutterStyle}
                    title={t(`powerups.disabled.${activePowerupDisabledReason}`, {
                      name: activePowerupTab?.label,
                    })}
                  />
                ) : !activeBlockchainAccount ? (
                  // The account is Home's business, not each Powerup's: with
                  // none on this network the surface is that state, and a
                  // Powerup is mounted only with an address already resolved
                  // (`docs/POWERUPS-UI.md` §1.1).
                  <StateBlock
                    tone="empty"
                    testID="home-powerup-no-account"
                    title={t('powerups.no_account')}
                    style={tabGutterStyle}
                  />
                ) : (
                  // Which surface this id draws is `powerup-bodies.tsx`'s, the
                  // DOM's counterpart to mobile's `getPowerupTab` — Home
                  // decides whether a Powerup is mounted, not which.
                  renderPowerupBody(effectiveSubTab, {
                    publicKey: activeBlockchainAccount.getReceiveAddress(),
                    networkId: networkId ?? null,
                    onNavigateHome: () => setActiveSubTab('portfolio'),
                    onPay: handleSendPress,
                    onOpenScreen: (screen) => {
                      setPowerupScreen({ id: effectiveSubTab, screen });
                      setCurrentPage('powerupScreen');
                    },
                  })
                )}
              </SinkFloat>

              {/* The seam between the fixed row above and whatever scrolls
                  under it, faded in off that region's own offset. */}
              <div ref={seamFadeRef} style={topSeamFadeStyle} />
            </div>
          </SinkFloat>
        )}

        {/* The `+`. It floats over the content and opens the catalogue page,
            turning into the close mark on press so the turn plays before the
            push takes the FAB off screen. It leaves with the content when a
            task takes the screen. */}
        {POWERUPS_ENABLED && !isTaskEngaged && !flowLocked && !isWatchOnly && (
          <PowerupsFab open={fabPressed} onPress={openPowerups} />
        )}
      </div>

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
        onClose={() => setReceiveSheetVisible(false)}
        address={accountAddress}
        blockchain={currentChain}
        // Off mainnet the sheet names the environment under the code: a deposit
        // to a devnet address is not money (spec 026 D6).
        networkLabel={getNetworkLabel(currentNetworkId) ?? undefined}
      />
    </div>
  );

  return (
    <SlideStack
      screenKey={currentPage}
      depth={PAGE_DEPTH[currentPage]}
      style={{ height: '100dvh' }}
      testID="home-stack"
    >
      {currentPage === 'home' ? home : renderPage()}
    </SlideStack>
  );
}
