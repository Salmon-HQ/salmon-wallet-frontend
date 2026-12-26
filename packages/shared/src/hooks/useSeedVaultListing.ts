import { useCallback, useMemo, useState } from 'react';

import { isSeedVaultError, type SeedVaultFailure } from '../blockchain';
import type { Account, SeedVaultAccess, SeedVaultListedAccount } from '../types';

/** A Seed Vault account as the step shows it. */
export interface SeedVaultRow extends SeedVaultListedAccount {
  /** Already a Salmon wallet with this same access: shown, not offered. */
  added: boolean;
}

const SEED_VAULT_SHOWN_INDEXES = 5;

/** The account index in a Solana path (`…/44'/501'/3'…` → 3); Infinity when absent. */
function seedVaultAccountIndex(path: string): number {
  const match = /44'\/501'\/(\d+)'/.exec(path);
  return match ? Number(match[1]) : Infinity;
}

/**
 * The Seed Vault accounts worth offering. Seed Vault lists every path it
 * derived ahead of time (on the simulator, a hundred per path style); shown
 * are the seed's own wallet accounts first — those hold the user's funds —
 * then the first few of each path style, each marked when it is already a
 * Salmon wallet under the same access.
 * ponytail: fixed cap of SEED_VAULT_SHOWN_INDEXES; add "show more" if a user needs a deeper index.
 */
function seedVaultRows(listed: SeedVaultListedAccount[], wallets: Account[]): SeedVaultRow[] {
  return listed
    .filter(
      (a) => a.isUserWallet || seedVaultAccountIndex(a.derivationPath) < SEED_VAULT_SHOWN_INDEXES
    )
    .sort((a, b) => Number(b.isUserWallet) - Number(a.isUserWallet))
    .map((row) => ({
      ...row,
      added: wallets.some(
        ({ secret }) =>
          secret.kind === 'seedVault' &&
          secret.address === row.address &&
          secret.authToken === row.authToken
      ),
    }));
}

export interface SeedVaultListing {
  rows: SeedVaultRow[];
  loading: boolean;
  /** Why the last read failed, in Seed Vault's own reason; null when it did not. */
  failure: SeedVaultFailure | null;
  /** Reads the accounts again, after `before` when given (authorize, create, import). */
  load: (before?: () => Promise<void>) => Promise<void>;
}

/**
 * The Seed Vault accounts a screen offers, with the state of reading them.
 *
 * `seedVault` is undefined while the device is still being checked (nothing
 * is read, the state stays as it is) and null on a device without Seed Vault
 * (the read fails as `unavailable`). `startsLoading` is for a screen that
 * reads on mount, so it never draws its idle state first.
 */
export function useSeedVaultListing(
  seedVault: SeedVaultAccess | null | undefined,
  wallets: Account[],
  startsLoading = false
): SeedVaultListing {
  const [listed, setListed] = useState<SeedVaultListedAccount[]>([]);
  const [loading, setLoading] = useState(startsLoading);
  const [failure, setFailure] = useState<SeedVaultFailure | null>(null);
  // Recomputed against the wallets, so one added meanwhile shows as added.
  const rows = useMemo(() => seedVaultRows(listed, wallets), [listed, wallets]);

  const load = useCallback(
    async (before?: () => Promise<void>) => {
      if (seedVault === undefined) return;
      if (seedVault === null) {
        setFailure('unavailable');
        setLoading(false);
        return;
      }
      setLoading(true);
      setFailure(null);
      try {
        await before?.();
        setListed(await seedVault.listAccounts());
      } catch (error) {
        setFailure(isSeedVaultError(error) ? error.reason : 'failed');
      } finally {
        setLoading(false);
      }
    },
    [seedVault]
  );

  return { rows, loading, failure, load };
}
