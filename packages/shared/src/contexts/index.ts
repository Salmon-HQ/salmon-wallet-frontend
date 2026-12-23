/**
 * Contexts module for shared React contexts.
 *
 * @module contexts
 */

// Accounts context
export { AccountsContext, useAccountsContext } from './AccountsContext';

export type {
  AccountsContextValue,
  AddAccountOptions,
  UseAccountsActions,
  UseAccountsState,
} from './AccountsContext';

// Currency context
export { CurrencyContext, CurrencyProvider, useCurrencyContext } from './CurrencyContext';

export type {
  CurrencyState,
  CurrencyActions,
  CurrencyContextValue,
  CurrencyProviderProps,
} from './CurrencyContext';

// Recovery phrase backup (the first-send check)
export { PhraseBackupContext, PhraseBackupProvider, usePhraseBackup } from './PhraseBackupContext';

export type { PhraseBackupSheetReason, PhraseBackupValue } from './PhraseBackupContext';

// Theme context (appearance preference → active mode → resolved tokens)
export { ThemeContext, ThemeProvider, useTheme } from './ThemeContext';

export type {
  ThemePreference,
  SystemScheme,
  ThemeContextValue,
  ThemeProviderProps,
} from './ThemeContext';

// Pending transactions context (global in-flight state for signed on-chain txs)
export {
  PendingTransactionsContext,
  PendingTransactionsProvider,
  usePendingTransactions,
  usePendingTransactionsOptional,
} from './PendingTransactionsContext';

export type {
  PendingTransaction,
  PendingTransactionKind,
  PendingTransactionStatus,
  PendingTransactionsProviderProps,
} from './PendingTransactionsContext';

// Core's signature request with the phrase check and the pending banner above it
export { WalletSignatureRequestProvider } from './WalletSignatureRequestProvider';
export type { WalletSignatureRequestProviderProps } from './WalletSignatureRequestProvider';

// Task chrome (a task flow's grip on the shell; the surface count Home keys on)
export { TaskChromeProvider, useTaskChrome, useTaskChromeClaim } from './TaskChromeContext';

export type { TaskChromeContextValue } from './TaskChromeContext';

// Sheet height (a nested sheet rises to exactly the height of the one under it)
export {
  SheetHeightContext,
  SheetParentContext,
  useParentSheetHeight,
  useSheetParent,
  type SheetParentHandle,
} from './SheetHeightContext';
export { useSheetTurn, type SheetTurn, type SheetTurnMotion } from './useSheetTurn';

// Developer mode (which networks are offered; whether unverified tokens show)
export {
  DeveloperModeContext,
  useDeveloperMode,
  useUnverifiedTokens,
  useDeveloperModeSettings,
  useTokenListPreference,
} from './DeveloperModeContext';

export type {
  DeveloperModeContextValue,
  ToggleDeveloperNetworksOptions,
} from './DeveloperModeContext';
