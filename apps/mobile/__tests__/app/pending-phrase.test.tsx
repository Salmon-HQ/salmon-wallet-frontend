/**
 * The phrase on its way to the password step: create and recover leave it in
 * the stash on Continue, and take it out whenever they gain focus, so a setup
 * abandoned on the way back keeps none. The stash is the real in-memory one.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { getStashItem, initStash, setStashItem, STASH_KEYS } from '@salmon/shared';

// The public BIP-39 test vector: no real phrase belongs in a test.
const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

const mockPush = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: (...args: unknown[]) => mockPush(...args) },
  // Focus happens once here, on mount.
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

jest.mock('expo-clipboard', () => ({
  getStringAsync: async () =>
    'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about',
}));

jest.mock('../../hooks/useSecretClipboard', () => ({
  secretClipboard: { copy: async () => undefined },
}));

jest.mock('../../hooks/useSecretScreen', () => ({ useSecretScreen: () => undefined }));

jest.mock('../../src/icons', () => ({
  KeyIcon: () => null,
  SparkleIcon: () => null,
}));

jest.mock('../../src/components', () => {
  const React = require('react');
  const { Text, TouchableOpacity, View } = require('react-native');
  const Passthrough = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(View, null, children);
  const Button = ({
    onPress,
    onCopy,
    testID,
    children,
  }: {
    onPress?: () => void;
    onCopy?: () => void;
    testID?: string;
    children?: React.ReactNode;
  }) =>
    React.createElement(
      TouchableOpacity,
      { onPress: onPress ?? onCopy, testID },
      React.createElement(Text, null, children)
    );
  return {
    OnboardingTitle: Passthrough,
    OnboardingDescription: Passthrough,
    OnboardingLayout: (props: Record<string, React.ReactNode>) =>
      React.createElement(View, null, props.body, props.secondary, props.action),
    ReservedSlot: Passthrough,
    ScreenHeader: () => null,
    SeedPhraseEntry: () => null,
    SeedWordGrid: ({ words }: { words: string[] }) =>
      React.createElement(Text, { testID: 'shown-phrase' }, words.join(' ')),
    WarningNotice: () => null,
    HoldToCopyButton: Button,
    PrimaryButton: Button,
    SecondaryButton: Button,
  };
});

import CreateWalletScreen from '../../app/(auth)/create';
import RecoverWalletScreen from '../../app/(auth)/recover';

const pending = () => getStashItem<string>(STASH_KEYS.PENDING_MNEMONIC);

beforeEach(() => {
  initStash('mobile');
});

describe('create', () => {
  it('shows one twelve-word phrase, the same across renders', () => {
    const { rerender } = render(<CreateWalletScreen />);
    const shown = screen.getByTestId('shown-phrase').props.children as string;

    rerender(<CreateWalletScreen />);

    expect(shown.split(' ')).toHaveLength(12);
    expect(screen.getByTestId('shown-phrase').props.children).toBe(shown);
  });

  it('shows a new phrase on each arrival', () => {
    const first = render(<CreateWalletScreen />);
    const shown = screen.getByTestId('shown-phrase').props.children as string;
    first.unmount();

    render(<CreateWalletScreen />);

    expect(screen.getByTestId('shown-phrase').props.children).not.toBe(shown);
  });

  it('takes the phrase out of the stash when it gains focus', async () => {
    await setStashItem(STASH_KEYS.PENDING_MNEMONIC, PHRASE);

    render(<CreateWalletScreen />);

    await waitFor(async () => expect(await pending()).toBeUndefined());
  });

  it('leaves the phrase it shows in the stash on Continue, then asks for the networks', async () => {
    render(<CreateWalletScreen />);
    const shown = screen.getByTestId('shown-phrase').props.children as string;

    fireEvent.press(screen.getByTestId('create-backed-up-button'));

    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    expect(await pending()).toBe(shown);
  });
});

describe('recover', () => {
  it('takes the phrase out of the stash when it gains focus', async () => {
    await setStashItem(STASH_KEYS.PENDING_MNEMONIC, PHRASE);

    render(<RecoverWalletScreen />);

    await waitFor(async () => expect(await pending()).toBeUndefined());
  });

  it('leaves the entered phrase in the stash on Next, then asks for the networks', async () => {
    render(<RecoverWalletScreen />);

    fireEvent.press(screen.getByTestId('recover-paste-button'));
    await waitFor(() => expect(screen.getByTestId('recover-next-button')).toBeTruthy());
    expect(await pending()).toBeUndefined();
    fireEvent.press(screen.getByTestId('recover-next-button'));

    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    expect(await pending()).toBe(PHRASE);
  });

  it('leaves nothing in the stash for an incomplete phrase', async () => {
    render(<RecoverWalletScreen />);

    fireEvent.press(screen.getByTestId('recover-next-button'));

    await Promise.resolve();
    expect(mockPush).not.toHaveBeenCalled();
    expect(await pending()).toBeUndefined();
  });
});
