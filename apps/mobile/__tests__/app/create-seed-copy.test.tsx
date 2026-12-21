/**
 * Creating a wallet: the optional copy of the new phrase goes through the
 * clipboard Salmon clears, and the copy button says when it is cleared.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

// The public BIP-39 test vector: no real phrase belongs in a test.
const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const mockSecretCopy = jest.fn(async (_text: string) => undefined);

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const mockPush = jest.fn();
const mockRemoveStashItem = jest.fn();

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: (...args: unknown[]) => mockPush(...args) },
  // Focus happens once here, on mount.
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

jest.mock('../../hooks/useSecretClipboard', () => ({
  secretClipboard: { copy: (text: string) => mockSecretCopy(text) },
}));

jest.mock('@salmon/shared', () =>
  require('../../test-utils/sharedWith').sharedWith({
    ...jest.requireActual('../../test-utils/themeTokens'),
    generateValidationPositions: () => [1, 2, 3],
    validateMnemonicWords: () => ({ isValid: false, results: [] }),
    useSecretCopied: jest.requireActual('@salmon/shared/src/hooks/useSecretCopied').useSecretCopied,
  })
);

// The stash the pending phrase hook writes.
jest.mock('../../../../packages/shared/src/storage/stash', () => ({
  ...jest.requireActual('../../../../packages/shared/src/storage/stash'),
  setStashItem: jest.fn(),
  removeStashItem: (key: string) => mockRemoveStashItem(key),
}));
jest.mock('../../../../packages/shared/src/storage/types', () => {
  const actual = jest.requireActual('../../../../packages/shared/src/storage/types');
  return { ...actual, STASH_KEYS: { ...actual.STASH_KEYS, PENDING_MNEMONIC: 'pending-mnemonic' } };
});

// Where the phrase hook takes its generator from.
jest.mock('../../../../packages/shared/src/crypto/mnemonic', () => ({
  ...jest.requireActual('../../../../packages/shared/src/crypto/mnemonic'),
  generateMnemonic: () => PHRASE,
}));

jest.mock('../../src/icons', () => ({
  CheckCircleIcon: () => null,
  SparkleIcon: () => null,
  iconSize: { md: 20 },
}));

jest.mock('../../src/components', () => {
  const React = require('react');
  const { Text, TouchableOpacity, View } = require('react-native');
  const Passthrough = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(Text, null, children);
  return {
    OnboardingTitle: Passthrough,
    OnboardingDescription: Passthrough,
    OnboardingLayout: (props: Record<string, React.ReactNode>) =>
      React.createElement(View, null, props.title, props.body, props.secondary, props.action),
    ScreenHeader: () => null,
    SeedWordGrid: () => null,
    SeedWordInput: () => null,
    Toggle: () => null,
    PrimaryButton: ({
      onPress,
      testID,
      children,
    }: {
      onPress: () => void;
      testID?: string;
      children: string;
    }) =>
      React.createElement(
        TouchableOpacity,
        { onPress, testID },
        React.createElement(Text, null, children)
      ),
    TextButton: Passthrough,
    HoldToCopyButton: ({
      onCopy,
      testID,
      children,
    }: {
      onCopy: () => void;
      testID?: string;
      children: string;
    }) =>
      React.createElement(
        TouchableOpacity,
        { onPress: onCopy, testID },
        React.createElement(Text, null, children)
      ),
    WarningNotice: ({ title }: { title: string }) => React.createElement(Text, null, title),
  };
});

import CreateWalletScreen from '../../app/(auth)/create';

describe('the create flow seed-phrase copy', () => {
  it('copies through the clearing clipboard and the button says when it is cleared', async () => {
    render(<CreateWalletScreen />);
    expect(screen.getByText('wallet.create.hold_to_copy')).toBeTruthy();

    fireEvent.press(screen.getByTestId('create-copy-seed-button'));

    await waitFor(() => expect(screen.getByText('wallet.create.copied_clears')).toBeTruthy());
    expect(mockSecretCopy).toHaveBeenCalledWith(PHRASE);
  });
});

describe('the create flow hand-off', () => {
  it('takes the phrase out of the stash whenever the screen gains focus', () => {
    mockRemoveStashItem.mockClear();
    render(<CreateWalletScreen />);

    expect(mockRemoveStashItem).toHaveBeenCalledWith('pending-mnemonic');
  });

  it('asks for the networks next, carrying the create flow', async () => {
    render(<CreateWalletScreen />);

    fireEvent.press(screen.getByTestId('create-backed-up-button'));

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/(auth)/networks',
        params: { type: 'create' },
      })
    );
  });
});
