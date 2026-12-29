import React from 'react';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react-native';
import { Alert, AppState } from 'react-native';

const mockAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const mockAddEventListener = jest.fn();

// Mutable so a test can put the screen into its throttled state.
const mockThrottle = { failedAttempts: 0, remainingMs: 0, remainingSeconds: 0, refresh: jest.fn() };

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock('@salmon/assets', () => ({
  Logo: 1,
}));

// The action row is the shared PrimaryButton / SecondaryButton now, which
// pulls Reanimated for its press motion. Jest has no native Worklets, so stand
// the module up with the handful of primitives those buttons touch.
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: {
      View,
      createAnimatedComponent: (Component: unknown) => Component,
    },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useReducedMotion: () => false,
    withTiming: (toValue: unknown) => toValue,
    Easing: { bezier: () => () => 0 },
  };
});

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

// OnboardingLayout's float region reads the focus signal; the lock renders
// outside any navigator and never passes `float`.
jest.mock('expo-router', () => ({ useFocusEffect: () => {} }));

jest.mock('@salmon/shared', () =>
  require('../../../test-utils/sharedWith').sharedWith({
    // Real tokens rather than a hand-listed subset — see test-utils/themeTokens.
    // The lock screen and the shared buttons under it read a wide slice of the
    // theme, and listing that slice by hand meant every new token read broke
    // this file with "cannot read properties of undefined".
    ...jest.requireActual('../../../test-utils/themeTokens'),
    // The real wait-exit hook: the passage into the unlock wait composes it,
    // and a stub here would let this file pass while the hold contract drifted.
    ...jest.requireActual('../../../../../packages/shared/src/hooks/useWaitExit'),
    resolveMotionMs: (ms: number) => ms,
    useUnlockThrottle: () => mockThrottle,
    ms: (value: number) => value,
    s: (value: number) => value,
    vs: (value: number) => value,
  })
);

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// Captured so the tests can drive the wait's contract: `visible` says whether
// the wave is up, and invoking `onExited` stands in for the wave leaving the
// screen (the real component's watchdog guarantees it fires).
const mockLoadingScreenProps: { visible?: boolean; onExited?: () => void } = {};
jest.mock('../LoadingScreen', () => ({
  LoadingScreen: (props: { visible: boolean; onExited?: () => void }) => {
    mockLoadingScreenProps.visible = props.visible;
    mockLoadingScreenProps.onExited = props.onExited;
    return null;
  },
}));

// The water column's two layers lean on react-native-svg and the full
// Reanimated runtime. What this file must prove is that the lock *mounts*
// them — the drawing has its own tests.
jest.mock('../DepthBackground', () => {
  const { View } = jest.requireActual('react-native');
  return { DepthBackground: () => <View testID="depth-background" /> };
});
jest.mock('../ScalesBackground', () => {
  const { View } = jest.requireActual('react-native');
  return {
    ScalesBackground: ({ variant }: { variant?: string }) => (
      <View testID="scales-background" accessibilityLabel={variant} />
    ),
  };
});

// The reset confirmations are the kit's sheet (DESIGN.md: ConfirmSheet over
// OS alerts). The stand-in plays the real sheet's order: confirm runs, then
// the sheet closes, then it reports having left.
jest.mock('../ConfirmSheet', () => ({
  ConfirmSheet: (props: {
    visible: boolean;
    title: string;
    confirmText?: string;
    onConfirm: () => Promise<void> | void;
    onClose: () => void;
    onClosed?: () => void;
  }) => {
    if (!props.visible) return null;
    const { Pressable: P, Text: T, View: V } = jest.requireActual('react-native');
    return (
      <V testID="lock-reset-sheet">
        <T>{props.title}</T>
        <P
          testID="sheet-confirm"
          onPress={async () => {
            await props.onConfirm();
            props.onClose();
            props.onClosed?.();
          }}
        >
          <T>{props.confirmText}</T>
        </P>
        <P
          testID="sheet-cancel"
          onPress={() => {
            props.onClose();
            props.onClosed?.();
          }}
        />
      </V>
    );
  },
}));

import { LockContent } from './LockContent';

// The unlock holds until the wait reports it is drawing; the stubbed wait
// never reports, so each attempt proceeds when the component's own watchdog
// fires, after the wait's entrance.
const { FLOAT_DELAY_MS, FLOAT_IN_MS } = jest.requireActual(
  '../../../../../packages/shared/src/motion/sink-float'
);
const WAIT_WATCHDOG_MS = FLOAT_DELAY_MS + FLOAT_IN_MS;

describe('LockContent', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: 'active',
      writable: true,
    });
    mockThrottle.failedAttempts = 0;
    mockThrottle.remainingMs = 0;
    mockThrottle.remainingSeconds = 0;
    mockAddEventListener.mockReturnValue({ remove: jest.fn() });
    AppState.addEventListener = mockAddEventListener as any;
    mockLoadingScreenProps.visible = undefined;
    mockLoadingScreenProps.onExited = undefined;
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  it('shows password fallback when biometric is unavailable', async () => {
    const refresh = jest.fn().mockResolvedValue(undefined);

    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(true)}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={{
          available: false,
          armed: false,
          kind: null,
          unlock: jest.fn(),
          refresh,
        }}
      />
    );

    await act(async () => {});

    await waitFor(() => {
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(screen.getByPlaceholderText('lock.enter_password')).toBeTruthy();
    });
  });

  // A dApp can open the lock screen; it must not be a path to wiping the wallet.
  it('offers no reset when the caller does not allow it', async () => {
    render(
      <LockContent
        locked
        allowReset={false}
        onUnlock={jest.fn().mockResolvedValue(true)}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={{
          available: false,
          armed: false,
          kind: null,
          unlock: jest.fn(),
          refresh: jest.fn(),
        }}
      />
    );
    await act(async () => {});
    expect(screen.queryByTestId('lock-forgot-password-button')).toBeNull();
  });

  /** An armed device, with the unlock result the test wants to exercise. */
  const armedBiometric = (unlock: jest.Mock) =>
    ({
      available: true,
      armed: true,
      kind: 'facial',
      unlock,
      refresh: jest.fn().mockResolvedValue(undefined),
    }) as const;

  it('auto-prompts biometrics, and unlocks with the password it recovers', async () => {
    const unlock = jest.fn().mockResolvedValue({ status: 'ok', password: 'correct-horse' });
    const onUnlock = jest.fn().mockResolvedValue(true);

    render(
      <LockContent
        locked
        onUnlock={onUnlock}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={armedBiometric(unlock)}
      />
    );

    await act(async () => {
      jest.advanceTimersByTime(400);
    });

    await waitFor(() => {
      expect(unlock).toHaveBeenCalledTimes(1);
    });

    // The recovered password goes through the same door a typed one does —
    // there is no second unlock path carrying a pre-derived key any more.
    await act(async () => {
      jest.advanceTimersByTime(WAIT_WATCHDOG_MS);
    });
    await waitFor(() => {
      expect(onUnlock).toHaveBeenCalledWith('correct-horse');
    });
  });

  // The dApp's lock and the app's lock share one process, and the OS takes one
  // biometric prompt per process: the app's lock, behind, must not take it.
  it('holds the prompt while the dApp lock is up, and asks when the app returns', async () => {
    const unlock = jest.fn().mockResolvedValue({ status: 'cancelled' });
    const props = {
      locked: true,
      onUnlock: jest.fn().mockResolvedValue(true),
      onRemoveAllAccounts: jest.fn().mockResolvedValue(undefined),
      biometric: armedBiometric(unlock),
    };
    const { rerender } = render(<LockContent {...props} autoPrompt={false} />);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(unlock).not.toHaveBeenCalled();

    // The dApp lock closes; AppState still reads 'active' from it.
    rerender(<LockContent {...props} autoPrompt />);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(unlock).not.toHaveBeenCalled();

    const onChange = mockAddEventListener.mock.calls.at(-1)?.[1] as (s: string) => void;
    await act(async () => {
      onChange('active');
      jest.advanceTimersByTime(400);
    });
    expect(unlock).toHaveBeenCalledTimes(1);
  });

  it('cancels a prompt the dApp lock arrives in time to own', async () => {
    const unlock = jest.fn().mockResolvedValue({ status: 'cancelled' });
    const props = {
      locked: true,
      onUnlock: jest.fn().mockResolvedValue(true),
      onRemoveAllAccounts: jest.fn().mockResolvedValue(undefined),
      biometric: armedBiometric(unlock),
    };
    const { rerender } = render(<LockContent {...props} />);
    await act(async () => {
      jest.advanceTimersByTime(WAIT_WATCHDOG_MS);
    });
    rerender(<LockContent {...props} autoPrompt={false} />);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(unlock).not.toHaveBeenCalled();
  });

  it('says nothing when the user dismisses the prompt', async () => {
    const unlock = jest.fn().mockResolvedValue({ status: 'cancelled' });

    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(true)}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={armedBiometric(unlock)}
      />
    );

    await act(async () => {
      jest.advanceTimersByTime(400);
    });

    await waitFor(() => {
      expect(screen.getByTestId('lock-password-input')).toBeTruthy();
    });
    // Declining is not an error. The band stays empty.
    expect(screen.queryByTestId('lock-error')).toBeNull();
    expect(screen.queryByTestId('lock-notice')).toBeNull();
  });

  it('explains itself when the OS has destroyed the enrolment', async () => {
    const unlock = jest.fn().mockResolvedValue({ status: 'invalidated' });

    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(true)}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={armedBiometric(unlock)}
      />
    );

    await act(async () => {
      jest.advanceTimersByTime(400);
    });

    // The DEV-34 report, answered: the password field arrives *with* the
    // reason it arrived, and with where to turn Face ID back on.
    const assist = within(screen.getByTestId('onboarding-slot-assist'));
    await waitFor(() => {
      expect(assist.getByText('lock.biometric_invalidated')).toBeTruthy();
    });
    expect(screen.getByTestId('lock-password-input')).toBeTruthy();
  });

  it('falls back quietly when biometrics cannot answer right now', async () => {
    const unlock = jest.fn().mockResolvedValue({ status: 'unavailable' });

    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(true)}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={armedBiometric(unlock)}
      />
    );

    await act(async () => {
      jest.advanceTimersByTime(400);
    });

    await waitFor(() => {
      expect(screen.getByTestId('lock-password-input')).toBeTruthy();
    });
    expect(screen.queryByTestId('lock-notice')).toBeNull();
    expect(screen.queryByTestId('lock-error')).toBeNull();
  });

  it('does not offer the biometric button when nothing is armed', async () => {
    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(true)}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={{
          available: true,
          armed: false,
          kind: 'facial',
          unlock: jest.fn(),
          refresh: jest.fn().mockResolvedValue(undefined),
        }}
      />
    );

    await act(async () => {});
    await waitFor(() => {
      expect(screen.getByTestId('lock-password-input')).toBeTruthy();
    });

    // The old screen kept offering "Use Face ID" against a key that could only
    // ever fail, because the row it read came from a preference string rather
    // than from the keychain.
    expect(screen.queryByTestId('lock-biometric-button')).toBeNull();
  });

  it('runs wallet reset after confirmation flow', async () => {
    const onRemoveAllAccounts = jest.fn().mockResolvedValue(undefined);

    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(true)}
        onRemoveAllAccounts={onRemoveAllAccounts}
        biometric={{
          available: false,
          armed: false,
          kind: null,
          unlock: jest.fn(),
          refresh: jest.fn().mockResolvedValue(undefined),
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('lock.forgot_password')).toBeTruthy();
    });

    fireEvent.press(screen.getByText('lock.forgot_password'));

    // Two sheets, one at a time: the warning, then the last word.
    expect(screen.getByText('lock.reset_wallet_title')).toBeTruthy();
    expect(mockAlert).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByTestId('sheet-confirm')));
    expect(screen.queryByText('lock.reset_wallet_title')).toBeNull();
    expect(screen.getByText('lock.confirm_title')).toBeTruthy();
    expect(onRemoveAllAccounts).not.toHaveBeenCalled();

    await act(async () => fireEvent.press(screen.getByTestId('sheet-confirm')));
    expect(onRemoveAllAccounts).toHaveBeenCalledTimes(1);
  });

  it('erases nothing when the warning is dismissed', async () => {
    const onRemoveAllAccounts = jest.fn().mockResolvedValue(undefined);

    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(true)}
        onRemoveAllAccounts={onRemoveAllAccounts}
        biometric={{
          available: false,
          armed: false,
          kind: null,
          unlock: jest.fn(),
          refresh: jest.fn().mockResolvedValue(undefined),
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('lock.forgot_password')).toBeTruthy();
    });
    fireEvent.press(screen.getByText('lock.forgot_password'));
    fireEvent.press(screen.getByTestId('sheet-cancel'));

    expect(screen.queryByTestId('lock-reset-sheet')).toBeNull();
    expect(onRemoveAllAccounts).not.toHaveBeenCalled();
  });

  it('says why the password field stopped accepting attempts', async () => {
    mockThrottle.failedAttempts = 4;
    mockThrottle.remainingMs = 5000;
    mockThrottle.remainingSeconds = 5;

    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(false)}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={{
          available: false,
          armed: false,
          kind: null,
          unlock: jest.fn(),
          refresh: jest.fn().mockResolvedValue(undefined),
        }}
      />
    );

    await act(async () => {});

    // Label, not just a dead control.
    await waitFor(() => {
      expect(screen.getByTestId('lock-throttle-notice')).toBeTruthy();
    });
    expect(screen.getByTestId('lock-password-input').props.editable).toBe(false);

    // The notice lands in the assist band — the slot spec 013 FR-005 reserves
    // for exactly this — and the button stays put, disabled, so nothing moves.
    const assist = within(screen.getByTestId('onboarding-slot-assist'));
    expect(assist.getByText('lock.throttled_body')).toBeTruthy();
    const unlockButton = screen.getByTestId('lock-unlock-button');
    expect(unlockButton.props.accessibilityState.disabled).toBe(true);
  });

  it('mounts the water column behind the lock, and keeps its feedback in the bands', async () => {
    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(false)}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={{
          available: false,
          armed: false,
          kind: null,
          unlock: jest.fn(),
          refresh: jest.fn().mockResolvedValue(undefined),
        }}
      />
    );

    await act(async () => {});
    await waitFor(() => {
      expect(screen.getByTestId('lock-password-input')).toBeTruthy();
    });

    // The lock carries the water (DESIGN.md): both layers, mounted outside
    // the layout — the ground never travels when the form sinks into the wait.
    expect(screen.getByTestId('depth-background')).toBeTruthy();
    expect(screen.getByTestId('scales-background')).toBeTruthy();

    // The forgot affordance sits in `body`, against the field it escapes from.
    const body = within(screen.getByTestId('onboarding-slot-body'));
    expect(body.getByTestId('lock-forgot-password-button')).toBeTruthy();

    // The wrong-password error lands in `assist`, not against the input. The
    // form gives way to the wait while the attempt runs (its subtree
    // unmounts), so the attempt has to finish — the wait watchdog — before the
    // bands are back to be queried.
    fireEvent.changeText(screen.getByTestId('lock-password-input'), 'nope');
    await act(async () => {
      fireEvent.press(screen.getByTestId('lock-unlock-button'));
    });
    await act(async () => {
      jest.advanceTimersByTime(WAIT_WATCHDOG_MS);
    });
    const assist = within(screen.getByTestId('onboarding-slot-assist'));
    await waitFor(() => {
      expect(assist.getByText('lock.wrong_password')).toBeTruthy();
    });
  });

  it('shows the unlock wait and releases the gate only after the wave exits', async () => {
    let resolveUnlock: (value: boolean) => void = () => {};
    const onUnlock = jest.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveUnlock = resolve;
        })
    );
    const onUnlockExited = jest.fn();

    render(
      <LockContent
        locked
        onUnlock={onUnlock}
        onUnlockExited={onUnlockExited}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={{
          available: false,
          armed: false,
          kind: null,
          unlock: jest.fn(),
          refresh: jest.fn().mockResolvedValue(undefined),
        }}
      />
    );

    await act(async () => {});
    await waitFor(() => {
      expect(screen.getByTestId('lock-password-input')).toBeTruthy();
    });

    fireEvent.changeText(screen.getByTestId('lock-password-input'), 'correct-horse');
    await act(async () => {
      fireEvent.press(screen.getByTestId('lock-unlock-button'));
    });

    // The wait is up before the work: the screen yields one beat so the wave
    // can render before the derivation blocks the JS thread.
    expect(mockLoadingScreenProps.visible).toBe(true);
    expect(onUnlock).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(WAIT_WATCHDOG_MS);
    });
    expect(onUnlock).toHaveBeenCalledWith('correct-horse');

    await act(async () => {
      resolveUnlock(true);
    });

    // Success starts the wave's exit but parks the gate release...
    expect(mockLoadingScreenProps.visible).toBe(false);
    expect(onUnlockExited).not.toHaveBeenCalled();

    // ...and what the departing wave uncovers is the water column alone. The
    // form sank to make room for the wait; it does not come back up to ride
    // the gate.
    expect(screen.queryByTestId('lock-screen')).toBeNull();
    expect(screen.queryByTestId('lock-password-input')).toBeNull();
    expect(screen.queryByTestId('lock-unlock-button')).toBeNull();
    expect(screen.getByTestId('depth-background')).toBeTruthy();
    expect(screen.getByTestId('scales-background')).toBeTruthy();

    // ...which fires exactly once when the wave reports it has left.
    await act(async () => {
      mockLoadingScreenProps.onExited?.();
    });
    expect(onUnlockExited).toHaveBeenCalledTimes(1);
    await act(async () => {
      mockLoadingScreenProps.onExited?.();
    });
    expect(onUnlockExited).toHaveBeenCalledTimes(1);
  });

  it('returns a failed unlock to the input instead of stranding it on the wave', async () => {
    const onUnlockExited = jest.fn();

    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(false)}
        onUnlockExited={onUnlockExited}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={{
          available: false,
          armed: false,
          kind: null,
          unlock: jest.fn(),
          refresh: jest.fn().mockResolvedValue(undefined),
        }}
      />
    );

    await act(async () => {});
    await waitFor(() => {
      expect(screen.getByTestId('lock-password-input')).toBeTruthy();
    });

    fireEvent.changeText(screen.getByTestId('lock-password-input'), 'wrong');
    await act(async () => {
      fireEvent.press(screen.getByTestId('lock-unlock-button'));
    });
    await act(async () => {
      jest.advanceTimersByTime(WAIT_WATCHDOG_MS);
    });

    // The wave is dismissed, the error lands in the assist band, and the
    // parked release never fires — the gate stays locked on the input.
    expect(mockLoadingScreenProps.visible).toBe(false);
    const assist = within(screen.getByTestId('onboarding-slot-assist'));
    await waitFor(() => {
      expect(assist.getByText('lock.wrong_password')).toBeTruthy();
    });
    // Nothing submerges on a failure: the form is there when the wave leaves,
    // which is the whole point of returning to it.
    expect(screen.getByTestId('lock-password-input')).toBeTruthy();
    expect(screen.getByTestId('lock-unlock-button')).toBeTruthy();
    await act(async () => {
      mockLoadingScreenProps.onExited?.();
    });
    expect(onUnlockExited).not.toHaveBeenCalled();
    expect(screen.getByTestId('lock-password-input')).toBeTruthy();
  });

  it('brings the form back on the next lock', async () => {
    const props = {
      onUnlock: jest.fn().mockResolvedValue(true),
      onUnlockExited: jest.fn(),
      onRemoveAllAccounts: jest.fn().mockResolvedValue(undefined),
      biometric: {
        available: false,
        armed: false,
        kind: null,
        unlock: jest.fn(),
        refresh: jest.fn().mockResolvedValue(undefined),
      },
    } as const;

    const { rerender } = render(<LockContent locked {...props} />);

    await act(async () => {});
    await waitFor(() => {
      expect(screen.getByTestId('lock-password-input')).toBeTruthy();
    });

    fireEvent.changeText(screen.getByTestId('lock-password-input'), 'correct-horse');
    await act(async () => {
      fireEvent.press(screen.getByTestId('lock-unlock-button'));
    });
    await act(async () => {
      jest.advanceTimersByTime(WAIT_WATCHDOG_MS);
    });
    expect(screen.queryByTestId('lock-password-input')).toBeNull();

    // The gate opens, then the wallet locks again — a fresh lock session gets
    // the whole form back, empty.
    rerender(<LockContent locked={false} {...props} />);
    await act(async () => {});
    expect(screen.queryByTestId('lock-password-input')).toBeNull();

    rerender(<LockContent locked {...props} />);
    await act(async () => {});
    await waitFor(() => {
      expect(screen.getByTestId('lock-password-input')).toBeTruthy();
    });
    expect(screen.getByTestId('lock-password-input').props.value).toBe('');
    expect(screen.getByTestId('lock-unlock-button')).toBeTruthy();
  });

  // Regression guard for the e2e test-label contract (Maestro `id` selectors).
  // These ids are referenced by apps/mobile/.maestro flows — renaming them
  // is a breaking change to the smoke suite.
  it('exposes stable test ids and accessibility state for e2e selection', async () => {
    render(
      <LockContent
        locked
        onUnlock={jest.fn().mockResolvedValue(true)}
        onRemoveAllAccounts={jest.fn().mockResolvedValue(undefined)}
        biometric={{
          available: false,
          armed: false,
          kind: null,
          unlock: jest.fn(),
          refresh: jest.fn().mockResolvedValue(undefined),
        }}
      />
    );

    await act(async () => {});

    await waitFor(() => {
      expect(screen.getByTestId('lock-password-input')).toBeTruthy();
    });

    const unlockButton = screen.getByTestId('lock-unlock-button');
    expect(unlockButton).toBeTruthy();
    expect(screen.getByTestId('lock-forgot-password-button')).toBeTruthy();

    // Unlock is disabled while the password is empty (a11y state, not just style).
    expect(unlockButton.props.accessibilityState.disabled).toBe(true);
    expect(unlockButton.props.accessibilityRole).toBe('button');
  });
});
