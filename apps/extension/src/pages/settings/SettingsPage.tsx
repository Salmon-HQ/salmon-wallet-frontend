/**
 * Settings — the page.
 *
 * The mobile twin is the route `app/(app)/settings/index.tsx`. Settings used
 * to be an overlay rendered inside Home's own tree, which meant only Home
 * could show it: opening it from Wallets set the flag on a component that was
 * not mounted, and nothing happened. It is a page of the app's stack now, so
 * every screen reaches it the same way, and leaving it returns to whichever
 * screen opened it.
 *
 * What belongs here is what belongs to Settings as a whole: the panel
 * registry (in `src/settings`), the row values the root list reads, the
 * analytics toggle, and the two removals that are asked over Settings rather
 * than under it — as mobile asks them with its own `Alert`.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  settingsRowValues,
  useAccountsContext,
  useAccountRemoval,
  useAnalyticsConsent,
  useCurrencyContext,
  useLanguage,
  useTheme,
  useTokenListLabels,
  useOpenAfterClosed,
  useUserConfig,
  VaultReadRefusedError,
  type SettingsPanelEntry,
} from '@salmon/shared';

import { ConfirmDialog, SettingsPanelStack, VaultRefusedDialog } from '../../components';
import { useSettingsPanelRegistry } from '../../settings/panel-registry';
import { clearSessionKey } from '../../utils/session-key-cache';

export interface SettingsPageProps {
  /** Leave Settings and return to the screen that opened it. */
  onClose: () => void;
  /** Panels to push straight away — Wallets opens Settings already deep. */
  initialPanels?: SettingsPanelEntry[];
}

export function SettingsPage({ onClose, initialPanels }: SettingsPageProps): React.ReactElement {
  const { t } = useTranslation();
  const [{ activeAccount, activeBlockchainAccount, networkId }, actions] = useAccountsContext();
  const [{ currency }] = useCurrencyContext();
  const { preference: appearancePreference } = useTheme();
  const { rowValue: tokenListValue } = useTokenListLabels();
  const { currentLanguage } = useLanguage();
  // Anonymous usage-analytics consent (opt-in). The first-run prompt lives in
  // onboarding; here we only bind the Settings toggle.
  const { consent: analyticsConsent, setConsent: setAnalyticsConsent } = useAnalyticsConsent();

  const { explorer } = useUserConfig({
    activeBlockchainAccount: {
      network: {
        environment: (activeBlockchainAccount
          ? networkId || 'solana-mainnet'
          : 'solana-mainnet') as 'solana-mainnet' | 'solana-devnet',
        blockchain: networkId?.split('-')[0] || 'solana',
      },
    },
  });

  // The lock screen's reset, from Settings. Home shows only after setup, so
  // the welcome screen this leaves to is the first setup step, as after the
  // popup's own reset.
  const confirmRemoveAllWallets = useCallback(async () => {
    await clearSessionKey();
    await actions.removeAllAccounts();
  }, [actions]);

  const panelRegistry = useSettingsPanelRegistry(confirmRemoveAllWallets);

  // What the four choosable rows currently read. Proper nouns and a currency
  // code — identical in both languages, so the list states the user's own
  // choice without inventing copy (mobile's `settings/index.tsx`).
  const rowValues = useMemo(
    () =>
      settingsRowValues({
        language: currentLanguage,
        currency,
        explorerName: explorer?.name,
        appearance: appearancePreference,
        appearanceLabels: {
          system: t('settings.appearance_options.system', 'System'),
          light: t('settings.appearance_options.light', 'Light'),
          dark: t('settings.appearance_options.dark', 'Dark'),
        },
        tokenList: tokenListValue,
      }),
    [currentLanguage, currency, explorer, appearancePreference, tokenListValue, t]
  );

  // The two removals are confirmed over Settings, not by leaving it first:
  // backing out of the question has to land the user back on the row they
  // pressed (mobile raises its `Alert` on the settings screen for the same
  // reason).
  const [removeWalletDialogVisible, setRemoveWalletDialogVisible] = useState(false);
  const [removeAllWalletsDialogVisible, setRemoveAllWalletsDialogVisible] = useState(false);
  const [vaultRefused, setVaultRefused] = useState(false);
  const { onConfirm: markRefused, onClosed: openRefusalAfterClosed } = useOpenAfterClosed(
    useCallback(() => setVaultRefused(true), [])
  );

  // Removing re-encrypts what is left, so it needs the password whenever the
  // unlock key cache has lapsed; the sheet already collects and checks it —
  // it just has to reach `removeAccount`.
  const { validatePassword, remove } = useAccountRemoval();

  const confirmRemoveWallet = useCallback(
    async (password?: string) => {
      if (!activeAccount?.id) return;
      try {
        await remove(activeAccount.id, password);
      } catch (err) {
        if (!(err instanceof VaultReadRefusedError)) throw err;
        // The refusal opens once this sheet has left (one sheet at a time).
        markRefused();
      }
    },
    [remove, activeAccount, markRefused]
  );

  return (
    <>
      <SettingsPanelStack
        onClose={onClose}
        panelRegistry={panelRegistry}
        initialPanels={initialPanels}
        analyticsEnabled={analyticsConsent}
        onAnalyticsToggle={setAnalyticsConsent}
        onRemoveWallet={() => setRemoveWalletDialogVisible(true)}
        onRemoveAllWallets={() => setRemoveAllWalletsDialogVisible(true)}
        rowValues={rowValues}
      />

      <ConfirmDialog
        visible={removeWalletDialogVisible}
        onClose={() => setRemoveWalletDialogVisible(false)}
        title={t('settings.remove_wallet', 'Remove Wallet')}
        message={t(
          'settings.remove_wallet_description',
          'Are you sure you want to remove this wallet? Make sure you have backed up your recovery phrase before removing.'
        )}
        confirmText={t('actions.remove', 'Remove')}
        isDanger
        requirePassword
        validatePassword={validatePassword}
        onClosed={openRefusalAfterClosed}
        onConfirm={confirmRemoveWallet}
      />

      <ConfirmDialog
        visible={removeAllWalletsDialogVisible}
        onClose={() => setRemoveAllWalletsDialogVisible(false)}
        title={t('settings.remove_all_wallets', 'Remove All Wallets')}
        message={t(
          'settings.remove_all_wallets_description',
          'This will remove ALL wallets from this device. This action cannot be undone. Make sure you have backed up all recovery phrases.'
        )}
        confirmText={t('actions.remove_all', 'Remove All')}
        isDanger
        onConfirm={confirmRemoveAllWallets}
      />

      <VaultRefusedDialog
        visible={vaultRefused}
        onClose={() => setVaultRefused(false)}
        onReset={confirmRemoveAllWallets}
      />
    </>
  );
}
