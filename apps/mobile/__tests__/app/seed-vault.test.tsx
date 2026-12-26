/**
 * The Seed Vault onboarding screen: when Seed Vault cannot list the accounts,
 * the screen says why, in the words of the reason Seed Vault gave. The native
 * bridge is the only stand-in; the access hook is the real one.
 */
import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { SeedVaultError } from '@salmon/shared';

const mockAvailable = jest.fn(async () => true);
const mockListAuthorizedSeeds = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));

jest.mock('@salmon/shared', () =>
  require('../../test-utils/sharedWith').sharedWith({
    useAccountsContext: () => [{ accounts: [] }],
  })
);

jest.mock('../../src/seed-vault/bridge', () => ({
  isSeedVaultAvailable: () => mockAvailable(),
  requestSeedVaultPermission: async () => 'granted',
  listAuthorizedSeeds: () => mockListAuthorizedSeeds(),
  authorizeSeed: jest.fn(),
  createSeed: jest.fn(),
  importSeed: jest.fn(),
  listSeedVaultAccounts: jest.fn(async () => []),
}));

jest.mock('../../src/icons', () => ({ VaultIcon: () => null }));

jest.mock('../../src/theme/useThemedStyles', () => ({
  useSemantic: () => ({ text: { primary: '#000' }, accent: { ink: '#000' } }),
}));

jest.mock('../../src/components', () => {
  const React = require('react');
  const { Text, TouchableOpacity, View } = require('react-native');
  const Passthrough = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(View, null, children);
  const Button = ({
    onPress,
    testID,
    children,
  }: {
    onPress?: () => void;
    testID?: string;
    children?: React.ReactNode;
  }) =>
    React.createElement(
      TouchableOpacity,
      { onPress, testID },
      React.createElement(Text, null, children)
    );
  return {
    DerivedAccountCard: () => null,
    OnboardingTitle: Passthrough,
    OnboardingDescription: Passthrough,
    OnboardingLayout: (props: Record<string, React.ReactNode>) =>
      React.createElement(View, null, props.body, props.secondary, props.action),
    PrimaryButton: Button,
    ReservedSlot: Passthrough,
    ScreenHeader: () => null,
    SecondaryButton: Button,
    Spinner: () => React.createElement(Text, null, 'loading'),
    WarningNotice: ({ title }: { title: string }) =>
      React.createElement(Text, { testID: 'seed-vault-failure' }, title),
  };
});

import SeedVaultScreen from '../../app/(auth)/seed-vault';

const failureShown = () => screen.getByTestId('seed-vault-failure').props.children;

describe('the Seed Vault screen when Seed Vault fails', () => {
  it.each(['cancelled', 'revoked', 'unavailable', 'no-seeds', 'blocked', 'failed'] as const)(
    'says why for %s',
    async (reason) => {
      mockListAuthorizedSeeds.mockRejectedValue(new SeedVaultError(reason));

      render(<SeedVaultScreen />);

      await waitFor(() => expect(failureShown()).toBe(`wallet.seedVault.errors.${reason}`));
    }
  );

  it('says it failed for an error that is not from Seed Vault', async () => {
    mockListAuthorizedSeeds.mockRejectedValue(new Error('bridge gone'));

    render(<SeedVaultScreen />);

    await waitFor(() => expect(failureShown()).toBe('wallet.seedVault.errors.failed'));
  });

  it('says Seed Vault is unavailable on a device without it', async () => {
    mockAvailable.mockResolvedValueOnce(false);

    render(<SeedVaultScreen />);

    await waitFor(() => expect(failureShown()).toBe('wallet.seedVault.errors.unavailable'));
  });

  it('shows no failure when Seed Vault lists the accounts', async () => {
    mockListAuthorizedSeeds.mockResolvedValue(['token-1']);

    render(<SeedVaultScreen />);

    // Reads on mount, so the idle state is never drawn first.
    expect(screen.getByText('loading')).toBeTruthy();
    await waitFor(() => expect(mockListAuthorizedSeeds).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByText('loading')).toBeNull();
    expect(screen.queryByTestId('seed-vault-failure')).toBeNull();
  });
});
