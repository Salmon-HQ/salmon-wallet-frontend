import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { focusManager, trackEvent } from '@salmon/shared';
import RootLayout from '../app/_layout';

// Registered once, when the layout module loads — captured before any test
// clears the mocks.
const registerFocus = (focusManager.setEventListener as jest.Mock).mock.calls[0]?.[0];

const mockLockAccounts = jest.fn();
const mockUseAccountsContext = jest.fn();
const mockUseAppSwitcherProtection = jest.fn();

jest.mock('../hooks/useSecretScreen', () => ({
  useAppSwitcherProtection: () => mockUseAppSwitcherProtection(),
}));

const mockUseSecretClipboardResume = jest.fn();
jest.mock('../hooks/useSecretClipboard', () => ({
  useSecretClipboardResume: () => mockUseSecretClipboardResume(),
}));

jest.mock('react-native-reanimated', () => ({}));

// The root `GestureHandlerRootView` reaches the native module at import time
// (`_RNGestureHandlerModule.default.install`), which does not exist under
// Jest. Same targeted stand-in `BottomSheetContainer` and `BalanceHeader`
// already use — the root view is real app wiring and must stay in `_layout`.
jest.mock('react-native-gesture-handler', () => {
  const { View: RNView } = jest.requireActual('react-native');
  return { GestureHandlerRootView: RNView };
});

jest.mock('expo-font', () => ({
  useFonts: jest.fn(() => [true, null]),
}));

jest.mock('expo-router', () => {
  const React = require('react');
  const MockStack = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  const MockScreen = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  MockStack.Screen = MockScreen;

  return {
    Stack: MockStack,
    router: { replace: jest.fn() },
    useSegments: jest.fn(() => ['(app)', '(tabs)']),
    useGlobalSearchParams: jest.fn(() => ({})),
    useRootNavigationState: jest.fn(() => ({ key: 'root' })),
    ErrorBoundary: () => null,
    DarkTheme: jest.requireActual('expo-router/build/react-navigation/native/theming/DarkTheme')
      .DarkTheme,
    DefaultTheme: jest.requireActual(
      'expo-router/build/react-navigation/native/theming/DefaultTheme'
    ).DefaultTheme,
    ThemeProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  };
});

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(),
  hideAsync: jest.fn(),
}));

jest.mock('../src/i18n', () => ({
  I18nProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

jest.mock('@expo/vector-icons/FontAwesome', () => ({
  __esModule: true,
  default: {
    font: {},
  },
}));

// The fonts' index is not resolvable under this Jest config, so the faces the
// layout loads come from a virtual mock here. Adding a weight to the layout's
// fonts without adding it below leaves that face undefined.
jest.mock(
  '@salmon/assets/src/fonts',
  () => ({
    Fonts: {
      DMSans: {
        Regular: 'DMSansRegular',
        Medium: 'DMSansMedium',
        SemiBold: 'DMSansSemiBold',
        Bold: 'DMSansBold',
      },
      GeistMono: { Regular: 'GeistMonoRegular' },
    },
  }),
  { virtual: true }
);

const mockUseStoreUpdateGate = jest.fn(() => ({ checking: false, required: false }));
jest.mock('../src/updates/useStoreUpdateGate', () => ({
  STORE_URLS: { ios: 'https://apps.example/ios', android: 'https://play.example/android' },
  useStoreUpdateGate: () => mockUseStoreUpdateGate(),
}));

jest.mock('../src/components/UpdateRequiredScreen', () => {
  const React = require('react');
  const { Pressable } = require('react-native');
  return {
    UpdateRequiredScreen: ({ onOpenStore }: { onOpenStore: () => void }) => (
      <Pressable testID="update-required" onPress={onOpenStore} />
    ),
  };
});

jest.mock('../src/components/WalletInitErrorScreen', () => {
  const React = require('react');
  const { Pressable } = require('react-native');
  return {
    WalletInitErrorScreen: ({ onRetry }: { onRetry: () => void }) => (
      <Pressable testID="wallet-init-error" onPress={onRetry} />
    ),
  };
});

jest.mock('@salmon/shared', () => {
  // Declared inside the factory: `jest.mock` is hoisted above every
  // module-scope const, so a reference to one from out here is undefined by
  // the time the mocked module is first required.
  const MOCK_SEMANTIC = {
    text: { primary: '#EDF1F7', secondary: '#A7B1C4', tertiary: '#8B96AD' },
    status: { success: '#33D6A6', danger: '#FF6B85', warning: '#FFB020' },
    surface: { crest: '#1B2233' },
    border: { raised: '#6F7B95', default: '#58637B' },
    depth: { abyss: '#000' },
    accent: { ink: '#FF5C45' },
  };

  return require('../test-utils/sharedWith').sharedWith({
    PhraseBackupProvider: ({ children }: { children: React.ReactNode }) => children,
    // The phrase check (DEV-208) is never due here.
    usePhraseBackup: () => ({
      needsBackup: false,
      requireBackup: async () => true,
      openBackup: () => {},
    }),
    focusManager: { setEventListener: jest.fn() },
    setApiPlatform: jest.fn(),
    setMerchantFetch: jest.fn(),
    initAnalytics: jest.fn(),
    getAnalytics: () => null,
    trackEvent: jest.fn(),
    colors: {
      background: { primary: '#000' },
    },
    AccountsProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    CurrencyProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    useAccountsContext: () => mockUseAccountsContext(),
    useInactivityTimeout: jest.fn(),
    createQueryClient: () => ({}),
    QueryClientProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    PendingTransactionsProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    usePendingActivity: () => ({ items: [], dismiss: jest.fn() }),
    semantic: MOCK_SEMANTIC,
    // The root layout derives the navigator's palette and the status bar style
    // from the mode, so the mock has to carry the theme layer as well as the
    // tokens. Dark, which is what this file has always rendered.
    createSemantic: () => MOCK_SEMANTIC,
    ThemeProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    useTheme: () => ({ mode: 'dark', semantic: MOCK_SEMANTIC }),
    borderRadius: { lg: 16 },
    fontSize: { xs: 10, sm: 12 },
    fontWeight: { semibold: '600' },
    spacing: { xs: 4, sm: 8, md: 12 },
  });
});

describe('RootLayout mobile lock lifecycle', () => {
  let listeners: Record<string, Array<(...args: any[]) => void>>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseStoreUpdateGate.mockReturnValue({ checking: false, required: false });
    listeners = {};
    mockUseAccountsContext.mockReturnValue([
      {
        ready: true,
        locked: false,
        requiredLock: true,
        accounts: [{ id: 'account-1' }],
      },
      {
        lockAccounts: mockLockAccounts,
      },
    ]);
  });

  it('loads the five faces under the names the theme reads, each with its file', () => {
    render(<RootLayout />);

    const { useFonts } = jest.requireMock('expo-font');
    expect(useFonts).toHaveBeenCalledWith(
      expect.objectContaining({
        DMSansRegular: 'DMSansRegular',
        DMSansMedium: 'DMSansMedium',
        DMSansSemiBold: 'DMSansSemiBold',
        DMSansBold: 'DMSansBold',
        GeistMonoRegular: 'GeistMonoRegular',
      })
    );
  });

  it('only subscribes to app state changes, not Android blur events from in-app modals', async () => {
    const addEventListenerSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((eventType: any, listener: any) => {
        listeners[eventType] ??= [];
        listeners[eventType].push(listener);
        return { remove: jest.fn() } as any;
      });

    render(<RootLayout />);

    await waitFor(() => {
      expect(addEventListenerSpy).toHaveBeenCalledWith('change', expect.any(Function));
    });

    expect(addEventListenerSpy).not.toHaveBeenCalledWith('blur', expect.any(Function));
  });

  it('does not lock on Android blur events triggered by in-app overlays like bottom sheets', async () => {
    jest.spyOn(AppState, 'addEventListener').mockImplementation((eventType: any, listener: any) => {
      listeners[eventType] ??= [];
      listeners[eventType].push(listener);
      return { remove: jest.fn() } as any;
    });

    mockLockAccounts.mockResolvedValue(undefined);

    render(<RootLayout />);

    await waitFor(() => {
      expect(listeners.change).toHaveLength(1);
    });

    expect(listeners.blur).toBeUndefined();
    await Promise.resolve();

    expect(mockLockAccounts).not.toHaveBeenCalled();
  });

  it('locks on repeated active to background cycles', async () => {
    jest.spyOn(AppState, 'addEventListener').mockImplementation((eventType: any, listener: any) => {
      listeners[eventType] ??= [];
      listeners[eventType].push(listener);
      return { remove: jest.fn() } as any;
    });

    mockLockAccounts.mockResolvedValue(undefined);

    render(<RootLayout />);

    await waitFor(() => {
      expect(listeners.change).toHaveLength(1);
    });

    listeners.change[0]('active');
    listeners.change[0]('background');
    await waitFor(() => {
      expect(mockLockAccounts).toHaveBeenCalledTimes(1);
    });

    listeners.change[0]('active');
    listeners.change[0]('background');
    await waitFor(() => {
      expect(mockLockAccounts).toHaveBeenCalledTimes(2);
    });
  });

  // Spec 042: an app open is the return after the leave the lock rule saw, so
  // opens and locks agree; an iOS overlay is neither.
  it('counts one app open per return the lock rule saw as a leave', async () => {
    jest.spyOn(AppState, 'addEventListener').mockImplementation((eventType: any, listener: any) => {
      listeners[eventType] ??= [];
      listeners[eventType].push(listener);
      return { remove: jest.fn() } as any;
    });
    mockLockAccounts.mockResolvedValue(undefined);
    const { startAnalytics } = require('../src/analytics/app-analytics');
    startAnalytics('1.5.0');
    render(<RootLayout />);
    await waitFor(() => expect(listeners.change).toHaveLength(2));
    const emit = (state: string) => listeners.change.forEach((listener) => listener(state));
    const opens = () =>
      (trackEvent as jest.Mock).mock.calls.filter(([name]) => name === 'app_opened').length;
    emit('active');
    (trackEvent as jest.Mock).mockClear();

    emit('inactive');
    emit('active');
    expect(opens()).toBe(0);

    emit('background');
    emit('active');
    await waitFor(() => expect(mockLockAccounts).toHaveBeenCalledTimes(1));
    expect(opens()).toBe(1);
  });

  it('does not lock on iOS-style inactive transitions alone', async () => {
    jest.spyOn(AppState, 'addEventListener').mockImplementation((eventType: any, listener: any) => {
      listeners[eventType] ??= [];
      listeners[eventType].push(listener);
      return { remove: jest.fn() } as any;
    });

    render(<RootLayout />);

    await waitFor(() => {
      expect(listeners.change).toHaveLength(1);
    });

    listeners.change[0]('inactive');
    await Promise.resolve();

    expect(mockLockAccounts).not.toHaveBeenCalled();
  });

  it('keeps the user on onboarding auth screens after an unlock instead of yanking to home', async () => {
    // Regression: a mid-onboarding inactivity lock used to skip the
    // analytics-consent screen (and everything after it) on unlock because
    // the screen was missing from the post-creation allowlist.
    const { router, useSegments } = require('expo-router');
    (useSegments as jest.Mock).mockReturnValue(['(auth)', 'analytics-consent']);

    render(<RootLayout />);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(router.replace).not.toHaveBeenCalledWith('/(app)/(tabs)');
  });

  // The other half of "Face ID doesn't work" (DEV-41): a returning user's
  // wallet is locked on a cold start, and metadata has already populated
  // `accounts`. The redirect used to require `!locked`, so it never fired —
  // the user landed on the onboarding welcome screen, which offers to create a
  // wallet, and the lock overlay that raises the biometric prompt never
  // mounted. `(app)` covers itself with the overlay while locked, so routing
  // there IS showing the lock screen.
  it('routes a locked returning user into the app, where the lock screen lives', async () => {
    const { router, useSegments } = require('expo-router');
    (useSegments as jest.Mock).mockReturnValue(['(auth)']);
    mockUseAccountsContext.mockReturnValue([
      {
        ready: true,
        locked: true,
        requiredLock: true,
        accounts: [{ id: 'account-1' }],
      },
      { lockAccounts: mockLockAccounts },
    ]);

    render(<RootLayout />);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(router.replace).toHaveBeenCalledWith('/(app)/(tabs)');
  });

  it('still lets the creation flow finish before routing into the app', async () => {
    const { router, useSegments } = require('expo-router');
    (useSegments as jest.Mock).mockReturnValue(['(auth)', 'biometric-setup']);
    mockUseAccountsContext.mockReturnValue([
      {
        ready: true,
        locked: false,
        requiredLock: true,
        accounts: [{ id: 'account-1' }],
      },
      { lockAccounts: mockLockAccounts },
    ]);

    render(<RootLayout />);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(router.replace).not.toHaveBeenCalledWith('/(app)/(tabs)');
  });

  describe('a wallet stored without a password', () => {
    const PROTECT = { pathname: '/(auth)/password', params: { type: 'protect' } };

    it.each([
      ['a cleartext vault, opened in the app', ['(app)', '(tabs)'], [{ id: 'account-1' }]],
      ['an unprotected v2 record, on the welcome screen', ['(auth)'], []],
    ])('sends %s to the password screen', async (_label, segments, accounts) => {
      const { router, useSegments } = require('expo-router');
      (useSegments as jest.Mock).mockReturnValue(segments);
      mockUseAccountsContext.mockReturnValue([
        {
          ready: true,
          locked: false,
          requiredLock: false,
          accounts,
          unprotectedAddresses: ['AddressOne111'],
        },
        { lockAccounts: mockLockAccounts },
      ]);

      render(<RootLayout />);

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(router.replace).toHaveBeenCalledWith(PROTECT);
      expect(router.replace).not.toHaveBeenCalledWith('/(auth)');
      expect(router.replace).not.toHaveBeenCalledWith('/(app)/(tabs)');
    });

    it('leaves it on the password screen once there', async () => {
      const { router, useSegments, useGlobalSearchParams } = require('expo-router');
      (useSegments as jest.Mock).mockReturnValue(['(auth)', 'password']);
      (useGlobalSearchParams as jest.Mock).mockReturnValue({ type: 'protect' });
      mockUseAccountsContext.mockReturnValue([
        {
          ready: true,
          locked: false,
          requiredLock: false,
          accounts: [{ id: 'account-1' }],
          unprotectedAddresses: ['AddressOne111'],
        },
        { lockAccounts: mockLockAccounts },
      ]);

      render(<RootLayout />);

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(router.replace).not.toHaveBeenCalled();
    });

    // The same screen in its create or recover mode would set a password on a
    // new wallet, over the seeds waiting for theirs.
    it('moves it from the password screen in another mode to the protect mode', async () => {
      const { router, useSegments, useGlobalSearchParams } = require('expo-router');
      (useSegments as jest.Mock).mockReturnValue(['(auth)', 'password']);
      (useGlobalSearchParams as jest.Mock).mockReturnValue({ type: 'create' });
      mockUseAccountsContext.mockReturnValue([
        {
          ready: true,
          locked: false,
          requiredLock: false,
          accounts: [],
          unprotectedAddresses: ['AddressOne111'],
        },
        { lockAccounts: mockLockAccounts },
      ]);

      render(<RootLayout />);

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(router.replace).toHaveBeenCalledWith(PROTECT);
    });

    it('does not lock it when the app goes to the background', async () => {
      jest
        .spyOn(AppState, 'addEventListener')
        .mockImplementation((eventType: any, listener: any) => {
          listeners[eventType] ??= [];
          listeners[eventType].push(listener);
          return { remove: jest.fn() } as any;
        });
      const { useSegments, useGlobalSearchParams } = require('expo-router');
      (useSegments as jest.Mock).mockReturnValue(['(auth)', 'password']);
      (useGlobalSearchParams as jest.Mock).mockReturnValue({ type: 'protect' });
      mockUseAccountsContext.mockReturnValue([
        {
          ready: true,
          locked: false,
          requiredLock: true,
          accounts: [{ id: 'account-1' }],
          unprotectedAddresses: ['AddressOne111'],
        },
        { lockAccounts: mockLockAccounts },
      ]);

      render(<RootLayout />);
      await waitFor(() => {
        expect(listeners.change).toHaveLength(1);
      });
      listeners.change[0]('active');
      listeners.change[0]('background');
      await Promise.resolve();

      expect(mockLockAccounts).not.toHaveBeenCalled();
    });
  });

  it('blocks with the init-error screen when init failed and no accounts loaded', async () => {
    const { router } = jest.requireMock('expo-router');
    mockUseAccountsContext.mockReturnValue([
      {
        ready: true,
        locked: false,
        requiredLock: false,
        error: 'init failed',
        accounts: [],
      },
      { lockAccounts: mockLockAccounts, retryInit: jest.fn() },
    ]);

    const { getByTestId } = render(<RootLayout />);

    expect(getByTestId('wallet-init-error')).toBeTruthy();
    // While gated, never redirect into onboarding.
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('blocks with the update screen when the store minimum is newer than this build', async () => {
    const { router } = jest.requireMock('expo-router');
    const { Linking } = jest.requireActual('react-native');
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    mockUseStoreUpdateGate.mockReturnValue({ checking: false, required: true });

    const { getByTestId, queryByTestId } = render(<RootLayout />);

    expect(getByTestId('update-required')).toBeTruthy();
    // The gate precedes the init-failed screen and every route.
    expect(queryByTestId('wallet-init-error')).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();

    fireEvent.press(getByTestId('update-required'));
    expect(openURL).toHaveBeenCalledWith('https://apps.example/ios');
    openURL.mockRestore();
  });

  it('holds the splash while the store minimum is still being read', async () => {
    mockUseStoreUpdateGate.mockReturnValue({ checking: true, required: false });

    const { toJSON } = render(<RootLayout />);

    expect(toJSON()).toBeNull();
  });

  it('does not block when accounts loaded despite a secondary error', async () => {
    mockUseAccountsContext.mockReturnValue([
      {
        ready: true,
        locked: false,
        requiredLock: false,
        error: 'secondary failure',
        accounts: [{ id: 'account-1' }],
      },
      { lockAccounts: mockLockAccounts, retryInit: jest.fn() },
    ]);

    const { queryByTestId } = render(<RootLayout />);

    expect(queryByTestId('wallet-init-error')).toBeNull();
  });

  it('locks when iOS eventually reaches background after becoming inactive', async () => {
    jest.spyOn(AppState, 'addEventListener').mockImplementation((eventType: any, listener: any) => {
      listeners[eventType] ??= [];
      listeners[eventType].push(listener);
      return { remove: jest.fn() } as any;
    });

    mockLockAccounts.mockResolvedValue(undefined);

    render(<RootLayout />);

    await waitFor(() => {
      expect(listeners.change).toHaveLength(1);
    });

    listeners.change[0]('inactive');
    await Promise.resolve();
    listeners.change[0]('background');
    await Promise.resolve();

    expect(mockLockAccounts).toHaveBeenCalledTimes(1);
  });
});

describe('RootLayout privacy hooks', () => {
  // Balances and the address were in the iOS app-switcher snapshot: the blur
  // covers the whole app from the root, before the first screen is ready.
  it('turns on the app-wide app-switcher blur from the root', () => {
    mockUseStoreUpdateGate.mockReturnValue({ checking: true, required: false });
    mockUseAccountsContext.mockReturnValue([{ ready: false, accounts: [] }, {}]);

    render(<RootLayout />);

    expect(mockUseAppSwitcherProtection).toHaveBeenCalled();
  });

  it('clears a secret left on the clipboard from the root, on launch and on return', () => {
    mockUseStoreUpdateGate.mockReturnValue({ checking: true, required: false });
    mockUseAccountsContext.mockReturnValue([{ ready: false, accounts: [] }, {}]);

    render(<RootLayout />);

    expect(mockUseSecretClipboardResume).toHaveBeenCalled();
  });
});

describe('RootLayout query focus', () => {
  // React Native has no window focus: without this, reopening the app never
  // refetched and showed whatever was cached.
  it('tells React Query the app is focused when it comes to the foreground', () => {
    let appStateListener: ((state: string) => void) | undefined;
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type: any, listener: any) => {
      appStateListener = listener;
      return { remove } as any;
    });
    const handleFocus = jest.fn();

    const unsubscribe = registerFocus(handleFocus);
    appStateListener?.('active');
    appStateListener?.('background');
    unsubscribe();

    expect(handleFocus.mock.calls).toEqual([[true], [false]]);
    expect(remove).toHaveBeenCalled();
  });
});
