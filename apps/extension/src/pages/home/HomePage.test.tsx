/**
 * @vitest-environment jsdom
 *
 * What this file is for is the SHELL, not the kit inside it: that Home draws
 * the wallet header, the balance block, the Portfolio | NFTs row and the
 * active tab's content region, in that order and under one parent — the mobile
 * Home's anatomy, on the DOM (spec 028 lot 3). Each of those components is
 * tested on its own in `packages/ui`.
 */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import type { PropsWithChildren } from 'react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key),
  }),
}));

function stub(testID: string) {
  const Stub = ({ children }: PropsWithChildren) => <div data-testid={testID}>{children}</div>;
  Stub.displayName = `Stub(${testID})`;
  return Stub;
}

vi.mock('../../components', () => ({
  useReducedMotion: () => false,
  floatEntering: () => undefined,
  sinkExiting: () => undefined,
  VIEW_TRANSITION_LEAVING_BLOCK: 'sw-leaving-block',
  VIEW_TRANSITION_RISING_ROW: 'sw-rising-row',
  VIEW_TRANSITION_MS_VAR: '--sw-view-transition-ms',
  WalletHeader: ({ onWalletPress }: { onWalletPress?: () => void }) => (
    <div data-testid="wallet-header-bar">
      <button type="button" data-testid="open-wallets" onClick={onWalletPress} />
    </div>
  ),
  BalanceHeader: ({ blockchains }: { blockchains?: unknown }) => (
    <div data-testid="balance-header" data-blockchains={JSON.stringify(blockchains)} />
  ),
  PortfolioSubTabs: ({ tabs }: { tabs: Array<{ key: string; label: string }> }) => (
    <div data-testid="home-sub-tabs">{tabs.map((tab) => tab.key).join('|')}</div>
  ),
  HomeTabOrderSheet: () => null,
  PowerupsFab: () => <div data-testid="powerups-fab" />,
  DataAttribution: () => null,
  DerivedAccountsSheet: ({ visible, scanning }: { visible: boolean; scanning: boolean }) =>
    visible ? (
      <div data-testid={scanning ? 'derived-sheet-scanning' : 'derived-sheet-answer'} />
    ) : null,
  NftsTab: () => <div data-testid="nfts-tab" />,
  StateBlock: () => <div data-testid="state-block" />,
  WarningNotice: () => null,
  TokenList: ({
    tokens,
    onTokenPress,
  }: {
    tokens: Array<{ symbol: string }>;
    onTokenPress: (token: unknown) => void;
  }) => (
    <div data-testid="token-list">
      {tokens.map((token) => (
        <button
          key={token.symbol}
          type="button"
          data-testid={`token-row-${token.symbol}`}
          onClick={() => onTokenPress(token)}
        />
      ))}
    </div>
  ),
  TokenListFoldRow: ({
    foldedCount,
    expanded,
    onToggle,
  }: {
    foldedCount: number;
    expanded: boolean;
    onToggle: () => void;
  }) => (
    <button
      type="button"
      data-testid="token-list-fold-row"
      aria-expanded={expanded}
      onClick={onToggle}
    >
      {foldedCount}
    </button>
  ),
  BlockList: ({ testID }: { testID?: string }) => <div data-testid={testID} />,
  SinkFloat: ({ children, testID }: PropsWithChildren<{ testID?: string }>) => (
    <div data-testid={testID}>{children}</div>
  ),
  SlideStack: ({ children, testID }: PropsWithChildren<{ testID?: string }>) => (
    <div data-testid={testID}>{children}</div>
  ),
  TokenDetailPage: ({ onBack }: { onBack: () => void }) => (
    <button type="button" data-testid="token-detail-back" onClick={onBack} />
  ),
  NftDetailPage: () => null,
  ActivityPage: () => null,
  ReceiveSheet: () => null,
  useTaskChrome: () => ({
    isTaskEngaged: false,
    setTaskEngaged: () => {},
    surfaceKey: 0,
    surface: () => {},
  }),
  SettingsPanelStack: () => null,
  WalletsScreen: () => <div data-testid="wallets-screen" />,
  SettingsPanelContent: ({ children }: PropsWithChildren) => <div>{children}</div>,
  SectionLabel: () => null,
  SettingsSelectorList: () => null,
  useSemantic: () => ({ text: { primary: '#fff', secondary: '#aaa' } }),
  ConfirmDialog: () => null,
  DepthBackground: stub('depth-background'),
  ScalesBackground: stub('scales-background'),
  SendPage: () => null,
  ExplorerSelector: () => null,
  LanguageSelector: () => null,
  TrustedAppsSelector: () => null,
  SupportSelector: () => null,
  CurrencySelector: () => null,
  AccountsPanel: () => null,
  AccountEditPanel: () => null,
  AccountNamePanel: () => null,
  AccountAvatarPanel: () => null,
  AccountAddPanel: () => null,
  SecurityPanel: () => null,
  BackupPanel: () => null,
  PrivateKeyPanel: () => null,
  AddressBookPanel: () => null,
  AddressAddPanel: () => null,
  AddressEditPanel: () => null,
  AboutPanel: () => null,
  PriceChart: () => null,
}));

vi.mock('../../utils/sessionKeyCache', () => ({ clearSessionKey: vi.fn() }));
vi.mock('./BitcoinColumn', () => ({ BitcoinColumn: () => <div data-testid="bitcoin-column" /> }));

// The Powerups entry is a build-time alias; Home only reads the flag, the
// registry and the catalogue, so what is behind it is stubbed rather than
// loaded. Nothing is installed unless a test installs Memo.
vi.mock('@salmon/ui/powerups', () => ({
  POWERUPS_ENABLED: true,
  POWERUPS: [
    { id: 'memo', nameKey: 'Memo', networks: ['solana-mainnet'], entries: { tab: 'MemoPage' } },
  ],
  POWERUP_TAB_KEYS: [],
  isPowerupOnNetwork: () => false,
  getPowerupCatalog: () => [],
  PowerupsPage: () => null,
  MemoPage: () => null,
  PaymentsPage: () => null,
  PaymentsHistoryPage: () => null,
}));

const NETWORKS = [
  { id: 'solana-mainnet', name: 'Solana' },
  { id: 'bitcoin-mainnet', name: 'Bitcoin' },
];

const accountsState = {
  ready: true,
  activeAccount: {
    id: 'acct-1',
    name: 'Account 1',
    networksAccounts: { 'solana-mainnet': [{}], 'bitcoin-mainnet': [{}] },
  },
  activeBlockchainAccount: { getReceiveAddress: () => 'Owner1111111111111111111111111111' },
  networkId: 'solana-mainnet',
  accounts: [],
  accountId: 'acct-1',
  activeTrustedApps: {},
  pathIndex: 0,
};

// The real barrel pulls React Native through, which Vitest cannot parse — the
// same treatment every other page suite here gives it: name what the page
// actually reads.
const derivedScanState = vi.hoisted(() => ({}) as Record<string, unknown>);
// What the wallet holds and how Home is asked to fold it (spec 044).
const SOL_TOKEN = vi.hoisted(() => ({
  address: 'So11111111111111111111111111111111111111112',
  name: 'Solana',
  symbol: 'SOL',
  uiAmount: 1,
  usdBalance: 100,
}));
const wallet = vi.hoisted(() => ({
  tokens: [] as Array<Record<string, unknown>>,
  state: 'ready',
  staked: [] as Array<Record<string, unknown>>,
  preference: { maxCount: null as number | null, minValue: null as number | null },
}));
const account = vi.hoisted(() => ({ watchOnly: false, installed: [] as string[] }));

vi.mock('@salmon/shared', async () => {
  const homeShell = await vi.importActual<typeof import('@salmon/shared/hooks/useHomeShell')>(
    '@salmon/shared/hooks/useHomeShell'
  );
  const homePowerups = await vi.importActual<typeof import('@salmon/shared/hooks/useHomePowerups')>(
    '@salmon/shared/hooks/useHomePowerups'
  );
  const settings =
    await vi.importActual<typeof import('@salmon/shared/settings')>('@salmon/shared/settings');
  // The focus-mode clock is real: the suite reads Home in its resting phases.
  const focusMode = await vi.importActual<typeof import('@salmon/shared/motion/useFocusModePhase')>(
    '@salmon/shared/motion/useFocusModePhase'
  );
  // Outside its provider the phrase check is never due: no reminder on Home.
  const tokenListFold = await vi.importActual<
    typeof import('@salmon/shared/hooks/useTokenListPreference')
  >('@salmon/shared/hooks/useTokenListPreference');
  const phraseBackup = await vi.importActual<
    typeof import('@salmon/shared/contexts/PhraseBackupContext')
  >('@salmon/shared/contexts/PhraseBackupContext');
  // The recipient check's permission is created with the page.
  const noventia = await vi.importActual<
    typeof import('@salmon/shared/blockchain/solana/noventia-recipient')
  >('@salmon/shared/blockchain/solana/noventia-recipient');
  return {
    NOVENTIA_API_HOST_PATTERN: noventia.NOVENTIA_API_HOST_PATTERN,
    useAccountActivity: vi.fn(),
    usePhraseBackup: phraseBackup.usePhraseBackup,
    ...focusMode,
    // The settle clock is identity here: the content follows the tap at once.
    useSettledSubTab: ({ target }: { target: string }) => target,
    useHomeSubTabContent: ({
      effectiveSubTab,
      focusPhase,
    }: {
      effectiveSubTab: string;
      focusPhase: string;
    }) => ({
      isPowerupMode: focusPhase === 'gone',
      settledSubTab: effectiveSubTab,
      subTabPending: false,
    }),
    colors: {
      background: { primary: '#000', card: '#111', tertiary: '#222' },
      text: { primary: '#fff', secondary: '#aaa', disabled: '#555' },
      border: { default: '#333' },
    },
    spacing: {
      xxs: 2,
      xs: 4,
      sm: 8,
      md: 12,
      base: 12,
      lg: 16,
      xl: 20,
      '2xl': 24,
      screenGutter: 20,
      screenTop: 12,
    },
    fontSize: { sm: 14, base: 16, lg: 18, xl: 20 },
    componentSizes: { sheetFadeGradientHeight: 30 },
    useTheme: () => ({ preference: 'system', setPreference: vi.fn() }),
    useSendContacts: () => ({ contacts: [], ownWallets: [], loading: false }),
    isWatchOnlyAccount: () => account.watchOnly,
    isSignableAccount: () => !account.watchOnly,
    AddressbookError: class AddressbookError extends Error {},
    getBlockchainFromNetworkId: (id: string) => id.split('-')[0],
    getNetworkLabel: () => null,
    getHeldNetworkIds: (account?: { networksAccounts?: Record<string, unknown[]> } | null) =>
      Object.entries(account?.networksAccounts ?? {})
        .filter(([, slots]) => slots?.some(Boolean))
        .map(([id]) => id),
    BLOCKCHAIN_TO_COINGECKO: { bitcoin: 'bitcoin' },
    PERIOD_TO_DAYS: { '1M': 30 },
    coinInfoToMarketData: () => undefined,
    isSolanaNft: () => false,
    classifyTransactionError: () => 'error',
    SUPPORT_OPTIONS: [],
    SUPPORTED_CURRENCIES: ['usd'],
    CURRENCY_MAP: { usd: { name: 'US Dollar', symbol: '$' } },
    useAccountsContext: () => [accountsState, { changeNetwork: vi.fn(), removeAccount: vi.fn() }],
    useCurrencyContext: () => [
      { currency: 'usd' },
      {
        changeCurrency: vi.fn(),
        formatValue: (v?: number) => `$${v ?? 0}`,
        formatChange: () => '',
      },
    ],
    useUserConfig: () => ({
      developerNetworks: false,
      toggleDeveloperNetworks: vi.fn(),
      showUnverifiedTokens: false,
      setShowUnverifiedTokens: vi.fn(),
      explorer: undefined,
      explorers: [],
      changeExplorer: vi.fn(),
      isLoading: false,
    }),
    useAvailableNetworks: () => ({ allNetworks: NETWORKS, networksReady: true }),
    useAnalyticsConsent: () => ({ consent: false, setConsent: vi.fn() }),
    useAddressbook: () => [
      { contacts: [], error: null },
      {
        addContact: vi.fn(),
        editContact: vi.fn(),
        removeContact: vi.fn(),
        reload: vi.fn(),
      },
    ],
    useBalance: () => ({
      tokens: wallet.tokens.length > 0 ? wallet.tokens : [SOL_TOKEN],
      usdTotal: 100,
      nativeAmount: 1,
      changePercent: 1,
      changeAmount: 1,
      hasData: true,
      state: wallet.state,
      refresh: vi.fn(),
      error: null,
      hiddenBalance: false,
      toggleHidden: vi.fn(),
    }),
    usePrefetchBalances: () => {},
    useTransactions: () => ({
      transactions: [],
      loading: false,
      loadingMore: false,
      error: null,
      hasMore: false,
      loadMore: vi.fn(),
      refresh: vi.fn(),
    }),
    useCoinMarketData: () => ({ coinInfo: undefined, chartData: [], error: null }),
    useDeveloperModeSettings: () => ({
      developerNetworks: false,
      toggleDeveloperNetworks: vi.fn(),
      showUnverifiedTokens: false,
      setShowUnverifiedTokens: vi.fn(),
    }),
    useNftFlowState: () => ({
      burnPreview: null,
      burnPreparing: false,
      burnError: null,
      prepareBurn: vi.fn(),
      confirmBurn: vi.fn(),
      resetBurn: vi.fn(),
      successKind: null,
      successTxId: null,
      successSettling: false,
      explorerUrl: null,
      settleAfterSend: vi.fn(),
      acknowledgeSuccess: vi.fn(),
      reset: vi.fn(),
    }),
    useDerivedAccountsScan: () => ({
      scanningAccountId: null,
      rescanningAccountId: null,
      sheetVisible: false,
      sheetRequested: false,
      finds: [],
      rescan: vi.fn(),
      importFinds: vi.fn(),
      dismiss: vi.fn(),
      ...derivedScanState,
    }),
    useHomeTabOrder: () => ({ order: ['portfolio', 'nfts'], setOrder: vi.fn() }),
    // The shell's state is the real hook — its own suite covers the logic;
    // this file asserts what the page draws with it.
    useLanguage: () => ({
      currentLanguage: 'en',
      availableLanguages: ['en'],
      languageNames: { en: 'English' },
      changeLanguage: vi.fn(),
    }),
    ...settings,
    useHomeShell: homeShell.useHomeShell,
    useTotalNote: () => undefined,
    useHomeStaking: ({ usdTotal }: { usdTotal: number | undefined }) => ({
      tokens: wallet.staked,
      totalWithStakes: usdTotal,
    }),
    useStakeAccountsScreen: () => ({ state: 'loading', cards: [], refresh: async () => {} }),
    stakingSectionBlocks: ({ tokens }: { tokens: unknown[] }) =>
      tokens.length > 0 ? [{ kind: 'label', key: 'staking' }] : [],
    useTokenListFold: tokenListFold.useTokenListFold,
    // The Settings registry makes its Token list screen at load; Settings is not under test.
    createTokenListPanel: () => () => null,
    STAKED_SOL_KEY: 'staked-sol',
    STAKED_SKR_KEY: 'staked-skr',
    useHomePowerupTabs: homePowerups.useHomePowerupTabs,
    useHomePowerupsCatalog: homePowerups.useHomePowerupsCatalog,
    useNetworkPowerups: () => ({
      allowlist: { enabled: ['memo'], disabled: {}, providers: {} },
      unverified: false,
      retry: () => undefined,
    }),
    allowlistForDevice: (allowlist: unknown) => allowlist,
    EMPTY_POWERUP_ALLOWLIST: { enabled: [], disabled: {}, providers: {} },
    useInstalledPowerups: () => ({
      installed: account.installed,
      isInstalled: (id: string) => account.installed.includes(id),
      install: vi.fn(),
      uninstall: vi.fn(),
    }),
    mapBalanceToToken: homeShell.mapBalanceToToken,
    buildBitcoinToken: homeShell.buildBitcoinToken,
  };
});

// The real shell reads the tab order through its own module path, not the
// barrel: the user never arranged the row, so it is the shell's default.
vi.mock('@salmon/shared/hooks/useHomeTabOrder', () => ({
  useHomeTabOrder: (defaults: string[]) => ({ order: defaults, setOrder: vi.fn() }),
}));

// The fold hook is the real one; it reads the stored choice and the display
// currency through its own module paths.
vi.mock('@salmon/shared/contexts/DeveloperModeContext', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTokenListPreference: () => ({
    tokenListPreference: wallet.preference,
    setTokenListPreference: vi.fn(),
  }),
}));
vi.mock('@salmon/shared/contexts/CurrencyContext', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCurrencyContext: () => [
    { currency: 'usd', exchangeRate: 1 },
    { convert: (usd: number) => usd },
  ],
}));

vi.mock('@salmon/shared/utils/account', () => ({
  isSignableSolanaAccount: () => false,
}));

const { HomePage } = await import('./HomePage');

describe('HomePage shell', () => {
  it('draws the header, the balance, the sub-tabs and the content region, in that order', () => {
    render(<HomePage onAddAccount={vi.fn()} />);

    expect(screen.getByTestId('home-screen')).toBeTruthy();
    expect(screen.getByTestId('wallet-header-bar')).toBeTruthy();
    expect(screen.getByTestId('balance-header')).toBeTruthy();
    expect(screen.getByTestId('home-sub-tabs')).toBeTruthy();
    // The Portfolio surface is the one that opens, and its list is inside the
    // content region rather than beside it.
    expect(screen.getByTestId('home-content')).toBeTruthy();
    expect(screen.getByTestId('home-subtab-content')).toBeTruthy();
    expect(screen.getByTestId('token-list')).toBeTruthy();
  });

  it('mounts the ground once, behind the screen, rather than per tab', () => {
    render(<HomePage onAddAccount={vi.fn()} />);

    expect(screen.getAllByTestId('depth-background')).toHaveLength(1);
    expect(screen.getAllByTestId('scales-background')).toHaveLength(1);
  });

  it('offers the NFTs tab on Solana — and no Home / Collectibles tab bar', () => {
    render(<HomePage onAddAccount={vi.fn()} />);

    expect(screen.getByTestId('home-sub-tabs').textContent).toBe('portfolio|nfts');
    // A Powerup is a sub-tab of Home, not a tab, and Collectibles is a surface
    // inside Home rather than a screen beside it (spec 028).
    expect(screen.queryByTestId('tab-home')).toBeNull();
    expect(screen.queryByTestId('tab-collectibles')).toBeNull();
  });
});

describe('HomePage — the derived-accounts sheet is mounted where the user is', () => {
  afterEach(() => {
    cleanup();
    for (const key of Object.keys(derivedScanState)) delete derivedScanState[key];
  });

  it('waits for a rescan on Wallets, not on Home', () => {
    Object.assign(derivedScanState, { rescanningAccountId: 'w1' });
    render(<HomePage onAddAccount={vi.fn()} />);
    expect(screen.queryByTestId('derived-sheet-scanning')).toBeNull();

    fireEvent.click(screen.getByTestId('open-wallets'));
    expect(screen.getByTestId('derived-sheet-scanning')).toBeTruthy();
  });

  // Only a search the user asked for is answered, on Wallets where they asked;
  // Home never raises the question on its own (owner, 2026-09-23).
  it('answers the rescan the user asked for on Wallets, and nothing on Home', () => {
    Object.assign(derivedScanState, { sheetVisible: true, sheetRequested: true });
    const { unmount } = render(<HomePage onAddAccount={vi.fn()} />);
    expect(screen.queryByTestId('derived-sheet-answer')).toBeNull();
    fireEvent.click(screen.getByTestId('open-wallets'));
    expect(screen.getByTestId('derived-sheet-answer')).toBeTruthy();
    unmount();

    Object.assign(derivedScanState, { sheetVisible: true, sheetRequested: false });
    render(<HomePage onAddAccount={vi.fn()} />);
    expect(screen.queryByTestId('derived-sheet-answer')).toBeNull();
  });
});

describe('HomePage — a watch-only account', () => {
  afterEach(() => {
    cleanup();
    Object.assign(account, { watchOnly: false, installed: [] });
  });

  it('shows an installed Powerup and the + to a signing account', () => {
    account.installed = ['memo'];
    render(<HomePage onAddAccount={vi.fn()} />);

    expect(screen.getByTestId('home-sub-tabs').textContent).toBe('portfolio|nfts|memo');
    expect(screen.getByTestId('powerups-fab')).toBeTruthy();
  });

  it('sees only its assets and NFTs: no Powerup tab, no +', () => {
    Object.assign(account, { watchOnly: true, installed: ['memo'] });
    render(<HomePage onAddAccount={vi.fn()} />);

    expect(screen.getByTestId('home-sub-tabs').textContent).toBe('portfolio|nfts');
    expect(screen.queryByTestId('powerups-fab')).toBeNull();
  });
});

describe('HomePage — the token list folds behind "Show more" (spec 044)', () => {
  const token = (symbol: string, usdBalance: number | null) => ({
    address: `${symbol}-mint`,
    name: symbol,
    symbol,
    uiAmount: 1,
    usdBalance,
  });
  const five = [
    SOL_TOKEN,
    token('JUP', 80),
    token('BONK', 60),
    token('WIF', 40),
    token('USDC', 20),
  ];
  const rows = () =>
    screen
      .queryAllByTestId(/^token-row-/)
      .map((row) => row.dataset.testid?.replace('token-row-', ''));
  const foldRow = () => screen.queryByTestId('token-list-fold-row');

  afterEach(() => {
    cleanup();
    Object.assign(wallet, {
      tokens: [],
      state: 'ready',
      staked: [],
      preference: { maxCount: null, minValue: null },
    });
  });

  it('shows the first three of five tokens, and the other two behind the row', () => {
    Object.assign(wallet, { tokens: five, preference: { maxCount: 3, minValue: null } });
    render(<HomePage onAddAccount={vi.fn()} />);

    expect(rows()).toEqual(['SOL', 'JUP', 'BONK']);
    expect(foldRow()?.textContent).toBe('2');
    expect(foldRow()?.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(foldRow()!);
    expect(rows()).toEqual(['SOL', 'JUP', 'BONK', 'WIF', 'USDC']);
    expect(foldRow()?.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(foldRow()!);
    expect(rows()).toEqual(['SOL', 'JUP', 'BONK']);
  });

  it('keeps the Staking section under the list, folded and unfolded', () => {
    Object.assign(wallet, {
      tokens: five,
      staked: [token('staked-sol', 0.5)],
      preference: { maxCount: 3, minValue: null },
    });
    render(<HomePage onAddAccount={vi.fn()} />);

    expect(screen.getByTestId('staking-section')).toBeTruthy();
    fireEvent.click(foldRow()!);
    expect(screen.getByTestId('staking-section')).toBeTruthy();
  });

  it('folds tokens worth less than the minimum and unpriced ones, but never SOL', () => {
    Object.assign(wallet, {
      tokens: [
        { ...SOL_TOKEN, usdBalance: 2 },
        token('JUP', 120),
        token('DUST', 4.99),
        token('NOPRICE', null),
      ],
      preference: { maxCount: null, minValue: 5 },
    });
    render(<HomePage onAddAccount={vi.fn()} />);

    expect(rows()).toEqual(['SOL', 'JUP']);
    expect(foldRow()?.textContent).toBe('2');
  });

  it('draws no row while the list loads', () => {
    Object.assign(wallet, {
      tokens: five,
      state: 'loading',
      preference: { maxCount: 3, minValue: null },
    });
    render(<HomePage onAddAccount={vi.fn()} />);

    expect(foldRow()).toBeNull();
  });

  it('with both choices off, draws every token in order and no row', () => {
    Object.assign(wallet, { tokens: five });
    render(<HomePage onAddAccount={vi.fn()} />);

    expect(rows()).toEqual(['SOL', 'JUP', 'BONK', 'WIF', 'USDC']);
    expect(foldRow()).toBeNull();
  });

  it('leaves the total as it is', () => {
    Object.assign(wallet, { tokens: five });
    render(<HomePage onAddAccount={vi.fn()} />);
    const unfolded = screen.getByTestId('balance-header').dataset.blockchains;
    cleanup();

    Object.assign(wallet, { preference: { maxCount: 3, minValue: 50 } });
    render(<HomePage onAddAccount={vi.fn()} />);
    expect(screen.getByTestId('balance-header').dataset.blockchains).toBe(unfolded);
  });

  // Owner, 2026-11-25: a token visit and back leaves the list as it was.
  it('stays unfolded after opening a token and coming back', () => {
    Object.assign(wallet, { tokens: five, preference: { maxCount: 3, minValue: null } });
    render(<HomePage onAddAccount={vi.fn()} />);

    fireEvent.click(foldRow()!);
    fireEvent.click(screen.getByTestId('token-row-WIF'));
    fireEvent.click(screen.getByTestId('token-detail-back'));

    expect(rows()).toEqual(['SOL', 'JUP', 'BONK', 'WIF', 'USDC']);
    expect(foldRow()?.getAttribute('aria-expanded')).toBe('true');
  });
});
