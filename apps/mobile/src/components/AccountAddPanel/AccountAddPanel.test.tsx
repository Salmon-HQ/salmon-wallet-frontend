import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react-native';

const mockAddAccount = jest.fn();
const mockResetSalmon = jest.fn();
const mockScanDerivedAccounts = jest.fn();
const mockCreateAccount = jest.fn();
const mockImportAccountFromPrivateKey = jest.fn();
const mockImportWatchOnlyAccount = jest.fn();
const SHEET_PASSWORD = 'correct-horse';
const mockCheckPassword = jest.fn();
const mockIsVaultKeyCached = jest.fn();
const mockValidatePrivateKey = jest.fn();
const mockValidateWatchOnly = jest.fn();
const mockPrivateKeyImport: {
  value: string;
  setValue: jest.Mock;
  error: string | null;
  address: string | null;
  privateKey: string | null;
  validating: boolean;
  hasInput: boolean;
  validate: jest.Mock;
  reset: jest.Mock;
  networkId: string;
} = {
  value: '',
  setValue: jest.fn(),
  error: null,
  address: null,
  privateKey: null,
  validating: false,
  hasInput: false,
  validate: mockValidatePrivateKey,
  reset: jest.fn(),
  networkId: 'solana-mainnet',
};
const mockWatchOnlyImport: {
  value: string;
  setValue: jest.Mock;
  error: string | null;
  address: string | null;
  hasInput: boolean;
  validate: jest.Mock;
  reset: jest.Mock;
  networkId: string;
} = {
  value: '',
  setValue: jest.fn(),
  error: null,
  address: null,
  hasInput: false,
  validate: mockValidateWatchOnly,
  reset: jest.fn(),
  networkId: 'solana-mainnet',
};

jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn().mockResolvedValue('') }));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => {
      if (key === 'settings.account_add.default_name') {
        return `Account ${options?.number}`;
      }
      return key;
    },
  }),
}));

// Flipped per test; the mock factory below closes over it.
let mockActiveAccount: { secret: { kind: string; mnemonic?: string; address?: string } } = {
  secret: { kind: 'mnemonic', mnemonic: 'owner mnemonic' },
};

// The flow is the real shared `useAccountAddFlow`, reached through the
// barrel. The modules it reaches for are stubbed at their own paths, so one
// stub serves both the panel (via the barrel) and the hook (via its relative
// imports) — a stub on the barrel alone would leave the hook talking to the
// real modules.
jest.mock('@salmon/shared/src/contexts/AccountsContext', () => ({
  ...jest.requireActual('@salmon/shared/src/contexts/AccountsContext'),
  useAccountsContext: () => [
    {
      accounts: [{ id: 'a1' }, { id: 'a2' }],
      activeAccount: mockActiveAccount,
    },
    { addAccount: mockAddAccount, checkPassword: mockCheckPassword },
  ],
}));
jest.mock('@salmon/shared/src/factories/scan-networks', () => ({
  ...jest.requireActual('@salmon/shared/src/factories/scan-networks'),
  getScanNetworks: jest.fn().mockResolvedValue(['solana-mainnet']),
  getScanNetworksWithMirrors: jest.fn().mockResolvedValue(['solana-mainnet', 'solana-devnet']),
}));
jest.mock('@salmon/shared/src/factories/derived-accounts', () => ({
  ...jest.requireActual('@salmon/shared/src/factories/derived-accounts'),
  scanDerivedAccounts: (...args: unknown[]) => mockScanDerivedAccounts(...args),
}));
jest.mock('@salmon/shared/src/crypto/mnemonic', () => ({
  ...jest.requireActual('@salmon/shared/src/crypto/mnemonic'),
  validateMnemonic: (value: string) => value === 'valid seed phrase',
  normalizeMnemonic: (value: string) => value.trim().replace(/\s+/g, ' '),
}));
jest.mock('@salmon/shared/src/factories/account-factory', () => ({
  ...jest.requireActual('@salmon/shared/src/factories/account-factory'),
  createAccount: (...args: unknown[]) => mockCreateAccount(...args),
  importAccountFromPrivateKey: (...args: unknown[]) => mockImportAccountFromPrivateKey(...args),
  importWatchOnlyAccount: (...args: unknown[]) => mockImportWatchOnlyAccount(...args),
}));
jest.mock('@salmon/shared/src/crypto/encrypt-mnemonics', () => ({
  ...jest.requireActual('@salmon/shared/src/crypto/encrypt-mnemonics'),
  isVaultKeyCached: () => mockIsVaultKeyCached(),
  EncryptionMaterialMissingError: class EncryptionMaterialMissingError extends Error {
    constructor(message?: string) {
      super(message ?? 'Cannot re-encrypt vault');
      this.name = 'EncryptionMaterialMissingError';
      Object.setPrototypeOf(this, EncryptionMaterialMissingError.prototype);
    }
  },
}));
jest.mock('@salmon/shared/src/analytics/client', () => ({
  ...jest.requireActual('@salmon/shared/src/analytics/client'),
  trackEvent: jest.fn(),
}));
// Stubbed rather than requireActual'd: the real hooks reach @solana/kit,
// whose ESM build Jest cannot parse here. Their own behaviour (parsing,
// duplicate rejection) is covered in packages/shared.
jest.mock('@salmon/shared/src/hooks/useImportPrivateKey', () => ({
  ...jest.requireActual('@salmon/shared/src/hooks/useImportPrivateKey'),
  useImportPrivateKey: () => mockPrivateKeyImport,
}));
jest.mock('@salmon/shared/src/hooks/useImportWatchOnly', () => ({
  ...jest.requireActual('@salmon/shared/src/hooks/useImportWatchOnly'),
  useImportWatchOnly: () => mockWatchOnlyImport,
}));

// The real signer pulls in @solana/kit's ESM build, which Jest does not parse;
// the flow only asks whether an error came from Seed Vault.
jest.mock('@salmon/shared/src/blockchain/solana/seed-vault-signer', () => ({
  ...jest.requireActual('@salmon/shared/src/blockchain/solana/seed-vault-signer'),
  isSeedVaultError: (error: unknown) => error instanceof Error && error.name === 'SeedVaultError',
}));

jest.mock('@salmon/shared', () =>
  require('../../../test-utils/sharedWith').sharedWith({
    // The real design tokens: hand-listing the subset a screen happens to read
    // breaks this test whenever the panel starts reading one more (see
    // test-utils/themeTokens).
    ...jest.requireActual('../../../test-utils/themeTokens'),
    ...jest.requireMock('@salmon/shared/src/contexts/AccountsContext'),
    ...jest.requireMock('@salmon/shared/src/factories/derived-accounts'),
    ...jest.requireMock('@salmon/shared/src/factories/scan-networks'),
    ...jest.requireMock('@salmon/shared/src/crypto/mnemonic'),
    ...jest.requireMock('@salmon/shared/src/factories/account-factory'),
    ...jest.requireMock('@salmon/shared/src/crypto/encrypt-mnemonics'),
    ...jest.requireMock('@salmon/shared/src/analytics/client'),
    ...jest.requireMock('@salmon/shared/src/hooks/useImportPrivateKey'),
    ...jest.requireMock('@salmon/shared/src/hooks/useImportWatchOnly'),
    ...jest.requireActual('@salmon/shared/src/utils/account-secret'),
    ...jest.requireActual('@salmon/shared/src/utils/account-add-panel-copy'),
    useAccountAddFlow: jest.requireActual('@salmon/shared/src/hooks/useAccountAddFlow')
      .useAccountAddFlow,
    SHORT_PHRASE: 12,
    getShortAddress: (address: string) => `${address.slice(0, 4)}...${address.slice(-4)}`,
    NETWORK_DISPLAY: { 'solana-mainnet': { blockchain: 'solana' } },
  })
);

// No worklets runtime in Jest: the kit's animated blocks (IconBubble, the
// pressable Card under every method row) need plain-JS stand-ins.
jest.mock('react-native-reanimated', () => {
  const ReactActual = require('react');
  const { View: RNView } = require('react-native');
  return {
    __esModule: true,
    default: {
      View: RNView,
      createAnimatedComponent: (Component: React.ComponentType<Record<string, unknown>>) =>
        ReactActual.forwardRef((props: Record<string, unknown>, ref: unknown) =>
          ReactActual.createElement(Component, { ...props, ref })
        ),
    },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useReducedMotion: () => false,
    withTiming: (target: unknown) => target,
  };
});

jest.mock('../../../hooks/usePressMotion', () => ({
  usePressMotion: () => ({
    pressStyle: {},
    scale: { value: 1 },
    pressHandlers: { onPressIn: () => {}, onPressOut: () => {} },
    specular: { x: { value: 0 }, y: { value: 0 }, opacity: { value: 0 } },
  }),
}));

jest.mock('../PressSpecular', () => ({
  PressSpecular: () => null,
  SPECULAR_OPACITY: 0.12,
}));

jest.mock('../SettingsScreenLayout', () => ({
  SettingsScreenLayout: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

jest.mock('../PrimaryButton', () => {
  const Button = ({
    children,
    onPress,
    disabled,
    testID,
  }: {
    children?: React.ReactNode;
    onPress?: () => void;
    disabled?: boolean;
    testID?: string;
  }) => {
    const React = require('react');
    const { TouchableOpacity, Text } = require('react-native');
    return React.createElement(
      TouchableOpacity,
      { onPress, disabled, testID },
      React.createElement(Text, null, children)
    );
  };
  return { PrimaryButton: Button };
});
jest.mock('../SecondaryButton', () => ({
  SecondaryButton: jest.requireMock('../PrimaryButton').PrimaryButton,
}));

// The failure notice renders through ConfirmSheet; the stub shows its title
// and message as plain text only while visible, like the real sheet does. A
// sheet with buttons (the refusal and the reset after it) is the shared stand-in.
jest.mock('../ConfirmSheet', () => ({
  ConfirmSheet: (props: {
    visible: boolean;
    title: string;
    message: string;
    acknowledgeOnly?: boolean;
    requirePassword?: boolean;
    validatePassword?: (password: string) => Promise<boolean>;
    onConfirm?: (password?: string) => Promise<void>;
  }) => {
    const {
      visible,
      title,
      message,
      acknowledgeOnly,
      requirePassword,
      validatePassword,
      onConfirm,
    } = props;
    const React = require('react');
    if (!acknowledgeOnly && !requirePassword) {
      const { ConfirmSheetStandIn } = jest.requireActual('../../../test-utils/confirmSheetStandIn');
      return React.createElement(ConfirmSheetStandIn, props);
    }
    if (!visible) return null;
    const { Text, View, TouchableOpacity } = require('react-native');
    const testID = requirePassword ? 'confirm-sheet-password' : 'confirm-sheet-acknowledge';
    return React.createElement(
      View,
      { testID },
      React.createElement(Text, null, title),
      React.createElement(Text, null, message),
      // Stands in for the sheet's own gate: it verifies the password before
      // handing it to onConfirm, exactly as the real component does.
      React.createElement(
        TouchableOpacity,
        {
          testID: 'confirm-sheet-submit',
          onPress: async () => {
            if (requirePassword && validatePassword) {
              if (!(await validatePassword(SHEET_PASSWORD))) return;
            }
            await onConfirm?.(requirePassword ? SHEET_PASSWORD : undefined);
          },
        },
        React.createElement(Text, null, 'submit')
      )
    );
  },
}));

jest.mock('../DerivedAccountCard', () => ({
  DerivedAccountCard: ({ address, onToggle }: { address: string; onToggle?: () => void }) => {
    const React = require('react');
    const { TouchableOpacity, Text } = require('react-native');
    return React.createElement(
      TouchableOpacity,
      { onPress: onToggle },
      React.createElement(Text, null, address)
    );
  },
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

// The passage hook pulls Reanimated and the motion vocabulary, neither of
// which this file's narrow `@salmon/shared` mock carries. Its composition has
// its own unit test (`src/utils/useWaitPassage.test.ts`); here it only has to
// hand back the exit-report callback the panel parks `onComplete` behind.
jest.mock('../../utils/useWaitPassage', () => ({
  useWaitPassage: (showWait: boolean) => ({
    held: showWait,
    onExited: jest.fn(),
    exiting: undefined,
    entering: undefined,
  }),
}));

jest.mock('../../../hooks/useSecretScreen', () => ({
  useSecretScreen: jest.fn(),
}));

// The seed is entered through the shared grid, not a free-text field. The stub
// exposes one input that splits its text into the grid's words array — the
// panel only consumes the joined result.
jest.mock('../SeedPhraseEntry', () => ({
  SeedPhraseEntry: ({
    testID,
    onChange,
  }: {
    testID?: string;
    onChange: (words: string[]) => void;
  }) => {
    const React = require('react');
    const { TextInput } = require('react-native');
    return React.createElement(TextInput, {
      testID: `${testID}-entry`,
      onChangeText: (text: string) => onChange(text.split(' ')),
    });
  },
}));

import { finishClosing } from '../../../test-utils/confirmSheetStandIn';
import { AccountAddPanel } from './AccountAddPanel';

/**
 * The save failed: the wait is going down, and what follows it may show only
 * once the wait reports it has left (iOS presents one modal at a time, and the
 * full-screen wait is one).
 */
async function failedSaveLeavesWait(stillHidden: string) {
  await waitFor(() => expect(mockAddAccount).toHaveBeenCalled());
  await act(async () => {});
  expect(mockLoadingScreenProps.visible).toBe(false);
  expect(screen.queryByText(stillHidden)).toBeNull();
  await act(async () => {
    mockLoadingScreenProps.onExited?.();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockScanDerivedAccounts.mockResolvedValue({
    accounts: [
      {
        networkId: 'solana-mainnet',
        networkName: 'Solana',
        address: 'Derived11111111111111111111111111111',
        path: "m/44'/501'/0'/0'",
        balanceFormatted: '0 SOL',
        balance: 0,
        tokenCount: 0,
        index: 4,
      },
    ],
    failedNetworks: [],
  });
  mockCreateAccount.mockResolvedValue({ account: { id: 'account-1' } });
  mockImportAccountFromPrivateKey.mockResolvedValue({ account: { id: 'imported-1' } });
  mockAddAccount.mockResolvedValue(undefined);
  mockPrivateKeyImport.value = '';
  mockPrivateKeyImport.error = null;
  mockPrivateKeyImport.address = null;
  mockPrivateKeyImport.privateKey = null;
  mockPrivateKeyImport.hasInput = false;
  mockValidatePrivateKey.mockResolvedValue(true);
  mockCheckPassword.mockResolvedValue(true);
  mockIsVaultKeyCached.mockResolvedValue(true);
});

describe('AccountAddPanel', () => {
  it('keeps the user on the key step when the key does not validate', async () => {
    mockPrivateKeyImport.hasInput = true;
    mockValidatePrivateKey.mockResolvedValue(false);

    render(
      <AccountAddPanel onComplete={jest.fn()} onBack={jest.fn()} onResetSalmon={mockResetSalmon} />
    );

    fireEvent.press(screen.getByText('settings.account_add.import_private_key'));
    fireEvent.press(screen.getByText('actions.continue'));

    await waitFor(() => {
      expect(mockValidatePrivateKey).toHaveBeenCalled();
    });
    // No name step: an unusable key must not reach the point of being stored.
    expect(screen.queryByTestId('account-add-name-input')).toBeNull();
  });

  it('imports a wallet from a private key without going through createAccount', async () => {
    mockPrivateKeyImport.hasInput = true;

    render(
      <AccountAddPanel onComplete={jest.fn()} onBack={jest.fn()} onResetSalmon={mockResetSalmon} />
    );

    fireEvent.press(screen.getByText('settings.account_add.import_private_key'));
    // The field is masked by default — PasswordInput owns the reveal toggle.
    expect(screen.getByTestId('account-add-private-key-input')).toBeTruthy();

    mockPrivateKeyImport.privateKey = 'base58-secret-key';
    fireEvent.press(screen.getByText('actions.continue'));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Account 3')).toBeTruthy();
    });

    fireEvent.press(screen.getByText('settings.account_add.confirm'));

    await waitFor(() => {
      expect(mockImportAccountFromPrivateKey).toHaveBeenCalledWith({
        name: 'Account 3',
        privateKey: 'base58-secret-key',
        networkId: 'solana-mainnet',
        id: expect.any(String),
        avatar: expect.any(String),
      });
    });

    // A private key derives nothing, so the mnemonic fan-out must stay out of it.
    expect(mockCreateAccount).not.toHaveBeenCalled();
    expect(mockAddAccount).toHaveBeenCalledWith({ id: 'imported-1' }, undefined);
    // The key does not linger in component state after the account is stored.
    expect(mockPrivateKeyImport.reset).toHaveBeenCalled();
  });

  it('offers Continue only once the phrase checks out, and says so when a full grid does not', () => {
    render(
      <AccountAddPanel onComplete={jest.fn()} onBack={jest.fn()} onResetSalmon={mockResetSalmon} />
    );

    fireEvent.press(screen.getByText('settings.account_add.import_seed'));

    // The free-text seed field is gone — the grid is the only entry surface.
    expect(screen.queryByTestId('account-add-seed-input')).toBeNull();
    expect(screen.getByTestId('account-add-seed-paste-button')).toBeTruthy();

    // Half a phrase: nothing to say yet, and no Continue to find out with.
    // The stub splits on spaces; the trailing space leaves an empty box, as a
    // half-filled grid does.
    fireEvent.changeText(screen.getByTestId('account-add-seed-entry'), 'bad seed ');
    expect(screen.queryByText('wallet.create.invalidSeed')).toBeNull();
    // The slot keeps the space; the button in it is hidden from touch and
    // from accessibility alike, so no query reaches it.
    expect(screen.queryByTestId('account-add-seed-continue-button')).toBeNull();

    // A full grid that does not check out says so on its own.
    fireEvent.changeText(
      screen.getByTestId('account-add-seed-entry'),
      Array<string>(12).fill('bad').join(' ')
    );
    expect(screen.getByText('wallet.create.invalidSeed')).toBeTruthy();
    expect(screen.queryByTestId('account-add-seed-continue-button')).toBeNull();

    fireEvent.changeText(screen.getByTestId('account-add-seed-entry'), 'valid seed phrase');
    expect(screen.getByTestId('account-add-seed-continue-button')).toBeTruthy();
  });

  it('imports a valid seed phrase and completes account creation', async () => {
    const onComplete = jest.fn();

    render(
      <AccountAddPanel onComplete={onComplete} onBack={jest.fn()} onResetSalmon={mockResetSalmon} />
    );

    fireEvent.press(screen.getByText('settings.account_add.import_seed'));
    fireEvent.changeText(screen.getByTestId('account-add-seed-entry'), '  valid   seed phrase  ');
    fireEvent.press(screen.getByText('actions.continue'));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Account 3')).toBeTruthy();
    });

    fireEvent.press(screen.getByText('settings.account_add.confirm'));

    await waitFor(() => {
      expect(mockCreateAccount).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Account 3',
          mnemonic: 'valid seed phrase',
          startIndex: 0,
        })
      );
    });

    expect(mockAddAccount).toHaveBeenCalledWith({ id: 'account-1' }, undefined);

    // The completion is parked behind the wait's exit: dropping `loading`
    // starts the wave's exit, and only its report hands the panel back.
    expect(mockLoadingScreenProps.visible).toBe(false);
    expect(onComplete).not.toHaveBeenCalled();
    await act(async () => {
      mockLoadingScreenProps.onExited?.();
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
    await act(async () => {
      mockLoadingScreenProps.onExited?.();
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('falls back to the generic creation_error notice when addAccount throws another error', async () => {
    mockAddAccount.mockRejectedValueOnce(new Error('boom'));

    render(
      <AccountAddPanel onComplete={jest.fn()} onBack={jest.fn()} onResetSalmon={mockResetSalmon} />
    );
    fireEvent.press(screen.getByText('settings.account_add.import_seed'));
    fireEvent.changeText(screen.getByTestId('account-add-seed-entry'), 'valid seed phrase');
    fireEvent.press(screen.getByText('actions.continue'));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Account 3')).toBeTruthy();
    });

    fireEvent.press(screen.getByText('settings.account_add.confirm'));
    await failedSaveLeavesWait('settings.account_add.creation_error');

    expect(screen.getByTestId('confirm-sheet-acknowledge')).toBeTruthy();
    expect(screen.getByText('settings.account_add.creation_error')).toBeTruthy();
  });

  it('scans derived accounts and creates from selected derivation index', async () => {
    render(
      <AccountAddPanel onComplete={jest.fn()} onBack={jest.fn()} onResetSalmon={mockResetSalmon} />
    );

    fireEvent.press(screen.getByText('settings.account_add.create_new'));

    await waitFor(() => {
      expect(mockScanDerivedAccounts).toHaveBeenCalledWith('owner mnemonic', ['solana-mainnet']);
    });

    fireEvent.press(screen.getByText('Derived11111111111111111111111111111'));
    fireEvent.press(screen.getByText('actions.continue'));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Account 3')).toBeTruthy();
    });

    fireEvent.press(screen.getByText('settings.account_add.confirm'));

    await waitFor(() => {
      expect(mockCreateAccount).toHaveBeenCalledWith(
        expect.objectContaining({
          mnemonic: 'owner mnemonic',
          startIndex: 4,
        })
      );
    });
  });
});

async function reachConfirmWithPrivateKey() {
  mockPrivateKeyImport.hasInput = true;

  render(
    <AccountAddPanel onComplete={jest.fn()} onBack={jest.fn()} onResetSalmon={mockResetSalmon} />
  );

  fireEvent.press(screen.getByText('settings.account_add.import_private_key'));
  await act(async () => {
    fireEvent.press(screen.getByText('actions.continue'));
  });
  // The hook resolves the key only once it has validated it, mirroring how the
  // real one behaves.
  mockPrivateKeyImport.privateKey = 'base58-secret-key';
  await waitFor(() => expect(screen.getByDisplayValue('Account 3')).toBeTruthy());
  // Awaited: confirm is async now (it probes the vault key first), and a press
  // left in flight lands its effects in whichever test runs next.
  await act(async () => {
    fireEvent.press(screen.getByText('settings.account_add.confirm'));
  });
}

describe('AccountAddPanel expired vault key', () => {
  it('asks for the password on its own screen, before doing any work', async () => {
    // The vault key expires on inactivity. Finding out at the write means
    // showing a wait and then a dead end for something knowable up front.
    mockIsVaultKeyCached.mockResolvedValue(false);

    await reachConfirmWithPrivateKey();

    await waitFor(() => {
      expect(screen.getByTestId('account-add-reauth-password')).toBeTruthy();
    });
    expect(screen.getByText('settings.account_add.reauth_body')).toBeTruthy();
    // Nothing was built or written yet — the question came first.
    expect(mockImportAccountFromPrivateKey).not.toHaveBeenCalled();
    expect(mockAddAccount).not.toHaveBeenCalled();
  });

  it('completes the add with the verified password, keeping what was entered', async () => {
    mockIsVaultKeyCached.mockResolvedValue(false);

    await reachConfirmWithPrivateKey();
    await waitFor(() => expect(screen.getByTestId('account-add-reauth-password')).toBeTruthy());

    fireEvent.changeText(screen.getByTestId('account-add-reauth-password'), SHEET_PASSWORD);
    fireEvent.press(screen.getByText('settings.account_add.reauth_confirm'));

    await waitFor(() => {
      // The private key is still the one the user pasted; nothing was retyped.
      expect(mockImportAccountFromPrivateKey).toHaveBeenCalledWith(
        expect.objectContaining({ privateKey: 'base58-secret-key' })
      );
    });
    expect(mockAddAccount).toHaveBeenCalledWith({ id: 'imported-1' }, SHEET_PASSWORD);
  });

  it('never writes the vault under a password it has not verified', async () => {
    mockIsVaultKeyCached.mockResolvedValue(false);
    // Encrypting under a wrong password would lock the user out of every
    // account they own.
    mockCheckPassword.mockResolvedValue(false);

    await reachConfirmWithPrivateKey();
    await waitFor(() => expect(screen.getByTestId('account-add-reauth-password')).toBeTruthy());

    fireEvent.changeText(screen.getByTestId('account-add-reauth-password'), SHEET_PASSWORD);
    fireEvent.press(screen.getByText('settings.account_add.reauth_confirm'));

    await waitFor(() => expect(mockCheckPassword).toHaveBeenCalledWith(SHEET_PASSWORD));
    expect(mockAddAccount).not.toHaveBeenCalled();
    expect(screen.getByText('errors.invalid_password')).toBeTruthy();
  });
});

describe('AccountAddPanel failure notice', () => {
  it('falls back to the generic heading only when the cause is not one it knows', async () => {
    mockPrivateKeyImport.hasInput = true;
    mockPrivateKeyImport.privateKey = 'base58-secret-key';
    mockAddAccount.mockRejectedValueOnce(new Error('disk on fire'));

    render(
      <AccountAddPanel onComplete={jest.fn()} onBack={jest.fn()} onResetSalmon={mockResetSalmon} />
    );

    fireEvent.press(screen.getByText('settings.account_add.import_private_key'));
    fireEvent.press(screen.getByText('actions.continue'));
    await waitFor(() => expect(screen.getByDisplayValue('Account 3')).toBeTruthy());
    fireEvent.press(screen.getByText('settings.account_add.confirm'));
    await failedSaveLeavesWait('general.error');

    expect(screen.getByText('general.error')).toBeTruthy();
    expect(screen.getByText('settings.account_add.creation_error')).toBeTruthy();
  });

  it('says the wallet is already in the list when the save refuses an imported key as a duplicate', async () => {
    const { DuplicateAccountError } = jest.requireActual(
      '@salmon/shared/src/hooks/useAccountsMutationHelpers'
    );
    mockPrivateKeyImport.hasInput = true;
    mockPrivateKeyImport.privateKey = 'base58-secret-key';
    mockAddAccount.mockRejectedValueOnce(new DuplicateAccountError());

    render(
      <AccountAddPanel onComplete={jest.fn()} onBack={jest.fn()} onResetSalmon={mockResetSalmon} />
    );

    fireEvent.press(screen.getByText('settings.account_add.import_private_key'));
    fireEvent.press(screen.getByText('actions.continue'));
    await waitFor(() => expect(screen.getByDisplayValue('Account 3')).toBeTruthy());
    fireEvent.press(screen.getByText('settings.account_add.confirm'));
    await failedSaveLeavesWait('wallet.import.errors.duplicate');

    expect(screen.getByText('wallet.import.errors.duplicate')).toBeTruthy();
    expect(screen.getByTestId('confirm-sheet-acknowledge')).toBeTruthy();
    expect(screen.getByText('general.error')).toBeTruthy();
    expect(screen.queryByText('settings.account_add.creation_error')).toBeNull();
  });

  it('says the address is already watched when the save refuses a watched address as a duplicate', async () => {
    const { DuplicateAccountError } = jest.requireActual(
      '@salmon/shared/src/hooks/useAccountsMutationHelpers'
    );
    mockWatchOnlyImport.hasInput = true;
    mockWatchOnlyImport.address = 'Watched1111111111111111111111111111';
    mockValidateWatchOnly.mockReturnValue(true);
    mockImportWatchOnlyAccount.mockResolvedValue({ account: { id: 'watched-1' } });
    mockAddAccount.mockRejectedValueOnce(new DuplicateAccountError());

    try {
      render(
        <AccountAddPanel
          onComplete={jest.fn()}
          onBack={jest.fn()}
          onResetSalmon={mockResetSalmon}
        />
      );

      fireEvent.press(screen.getByText('settings.account_add.import_watch_only'));
      fireEvent.press(screen.getByTestId('account-add-watch-only-continue-button'));
      await waitFor(() => expect(screen.getByDisplayValue('Account 3')).toBeTruthy());
      fireEvent.press(screen.getByText('settings.account_add.confirm'));
      await failedSaveLeavesWait('wallet.watchOnly.errors.duplicate');

      expect(screen.getByText('wallet.watchOnly.errors.duplicate')).toBeTruthy();
      expect(screen.getByTestId('confirm-sheet-acknowledge')).toBeTruthy();
      expect(screen.queryByText('settings.account_add.creation_error')).toBeNull();
    } finally {
      mockWatchOnlyImport.hasInput = false;
      mockWatchOnlyImport.address = null;
    }
  });
});

/**
 * A save refused because storage read in a way that contradicts the rest
 * shows one dialog with a way out: close, or the lock screen's two-step reset.
 */
describe('AccountAddPanel when the save is refused', () => {
  const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));
  const leave = () => act(() => finishClosing());

  /** Presses `testID`; `next` shows only once the pressed sheet has left. */
  async function pressThenLeave(testID: string, next: string) {
    await press(testID);
    expect(screen.queryByText(next)).toBeNull();
    await leave();
    expect(screen.getByText(next)).toBeTruthy();
  }

  async function refuse() {
    const { VaultReadRefusedError } = jest.requireActual(
      '@salmon/shared/src/hooks/useAccountsMutationHelpers'
    );
    mockPrivateKeyImport.hasInput = true;
    mockPrivateKeyImport.privateKey = 'base58-secret-key';
    mockAddAccount.mockRejectedValueOnce(
      new VaultReadRefusedError('The stored wallet secrets are unreadable')
    );
    mockResetSalmon.mockResolvedValue(undefined);

    render(
      <AccountAddPanel onComplete={jest.fn()} onBack={jest.fn()} onResetSalmon={mockResetSalmon} />
    );
    fireEvent.press(screen.getByText('settings.account_add.import_private_key'));
    fireEvent.press(screen.getByText('actions.continue'));
    await waitFor(() => expect(screen.getByDisplayValue('Account 3')).toBeTruthy());
    fireEvent.press(screen.getByText('settings.account_add.confirm'));
    await failedSaveLeavesWait('lock.vault_refused_title');
    expect(screen.getByText('lock.vault_refused_title')).toBeTruthy();
  }

  afterEach(() => {
    mockPrivateKeyImport.hasInput = false;
    mockPrivateKeyImport.privateKey = null;
  });

  it('shows the refusal instead of the creation error', async () => {
    await refuse();
    expect(screen.queryByText('settings.account_add.creation_error')).toBeNull();
    expect(screen.queryByTestId('confirm-sheet-acknowledge')).toBeNull();
  });

  it('closes on close and erases nothing', async () => {
    await refuse();
    await press('vault-refused-close-button');
    await leave();

    expect(screen.queryByText('lock.vault_refused_title')).toBeNull();
    expect(mockResetSalmon).not.toHaveBeenCalled();
  });

  it('resets Salmon after both reset sheets, once', async () => {
    await refuse();
    await pressThenLeave('vault-refused-reset-button', 'lock.reset_wallet_title');
    await pressThenLeave('confirm-dialog-confirm', 'lock.confirm_title');
    expect(mockResetSalmon).not.toHaveBeenCalled();
    await press('confirm-dialog-confirm');

    expect(mockResetSalmon).toHaveBeenCalledTimes(1);
  });

  it.each([1, 2])('erases nothing when the reset is cancelled at step %i', async (step) => {
    await refuse();
    await pressThenLeave('vault-refused-reset-button', 'lock.reset_wallet_title');
    if (step === 2) await pressThenLeave('confirm-dialog-confirm', 'lock.confirm_title');
    await press('confirm-dialog-cancel');
    await leave();

    expect(screen.queryByText('lock.reset_wallet_title')).toBeNull();
    expect(screen.queryByText('lock.confirm_title')).toBeNull();
    expect(mockResetSalmon).not.toHaveBeenCalled();
  });
});

describe('AccountAddPanel derive card', () => {
  afterEach(() => {
    mockActiveAccount = { secret: { kind: 'mnemonic', mnemonic: 'owner mnemonic' } };
  });

  it('offers deriving when the active account has a seed phrase', () => {
    render(
      <AccountAddPanel onComplete={() => {}} onBack={() => {}} onResetSalmon={mockResetSalmon} />
    );

    expect(screen.getByTestId('account-add-method-derive')).toBeTruthy();
  });

  it('does not offer deriving from an account imported by private key', () => {
    // The card used to render for every account and its handler returned
    // silently without a mnemonic, so tapping it did nothing at all.
    mockActiveAccount = { secret: { kind: 'privateKey', address: 'Addr111' } };

    render(
      <AccountAddPanel onComplete={() => {}} onBack={() => {}} onResetSalmon={mockResetSalmon} />
    );

    expect(screen.queryByTestId('account-add-method-derive')).toBeNull();
    // The other methods stay: importing is still possible from here.
    expect(screen.getByTestId('account-add-method-import')).toBeTruthy();
  });

  it('does not offer deriving from a watch-only account either', () => {
    mockActiveAccount = { secret: { kind: 'watchOnly', address: 'Addr222' } };

    render(
      <AccountAddPanel onComplete={() => {}} onBack={() => {}} onResetSalmon={mockResetSalmon} />
    );

    expect(screen.queryByTestId('account-add-method-derive')).toBeNull();
  });
});
