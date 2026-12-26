import { ApiError } from '../api';
import { isSeedVaultError, SeedVaultError } from '../blockchain';
import { IncorrectPasswordError } from '../crypto';
import { createAccount, getScanNetworksWithMirrors, importSeedVaultAccount } from '../factories';
import { passwordCheckErrorKey, UnlockThrottledError } from '../utils';
import { DuplicateAccountError } from './useAccountsMutationHelpers';

/** How one app words a failure: whether it has Seed Vault, and its last-resort English. */
export interface CreateWalletErrorWording {
  seedVault: boolean;
  fallback: string;
}

const CREATE_WALLET = {
  /**
   * Builds the wallet's first account from a recovery phrase, on every network
   * a new wallet holds: the choice is not the screen's.
   */
  create: async (options: Omit<Parameters<typeof createAccount>[0], 'networkIds'>) =>
    createAccount({ ...options, networkIds: await getScanNetworksWithMirrors() }),
  /** Builds the wallet's first account from an account Seed Vault holds. */
  importSeedVault: (options: Parameters<typeof importSeedVaultAccount>[0]) =>
    importSeedVaultAccount(options),
  /** Throws Seed Vault's `failed` unless it still lists the account picked. */
  confirmSeedVaultListed(
    listed: { derivationPath: string; address: string }[],
    picked: { derivationPath: string; address: string }
  ): void {
    if (
      !listed.some(
        (a) => a.derivationPath === picked.derivationPath && a.address === picked.address
      )
    ) {
      throw new SeedVaultError('failed');
    }
  },
  /** Whether the failure is the password itself: wrong, or checked too often. */
  isPasswordRejection: (err: unknown) =>
    err instanceof IncorrectPasswordError || err instanceof UnlockThrottledError,
  /**
   * The message the password step shows for a failure. Account setup calls
   * the backend, so an unreachable server lands here too. Blaming the seed
   * phrase for that sends users hunting for a lost wallet when all they need
   * is a connection.
   */
  errorMessage(
    err: unknown,
    t: (key: string) => string,
    { seedVault, fallback }: CreateWalletErrorWording
  ): string {
    return seedVault && isSeedVaultError(err)
      ? t(`wallet.seedVault.errors.${err.reason}`)
      : err instanceof DuplicateAccountError
        ? t('wallet.import.errors.duplicate')
        : err instanceof IncorrectPasswordError || err instanceof UnlockThrottledError
          ? t(passwordCheckErrorKey(err, 'wallet.create.invalid_password'))
          : err instanceof ApiError && err.isNetworkError()
            ? t('wallet.create.recovery_network_error') ||
              'Could not reach the server. Check your connection and try again. Your seed phrase is fine.'
            : t('wallet.create.recovery_error') || fallback;
  },
};

/**
 * Creating the wallet at the password step: the account from a phrase or
 * from Seed Vault, and the words for what went wrong. The order of the steps
 * around it stays the screen's.
 */
export function useCreateWallet(): typeof CREATE_WALLET {
  return CREATE_WALLET;
}
