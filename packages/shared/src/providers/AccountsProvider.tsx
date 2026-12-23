/**
 * AccountsProvider — runs `useAccounts` once and shares that one instance
 * through `AccountsContext`, so every component sees the same accounts.
 *
 * @module providers/AccountsProvider
 */
import React, { type ReactNode } from 'react';

import { AccountsContext } from '../contexts';
import { useAccounts } from '../hooks';

/**
 * Props for the AccountsProvider component
 */
interface AccountsProviderProps {
  children: ReactNode;
}

/**
 * AccountsProvider - Wraps the app to provide shared account state
 *
 * This component calls useAccounts() once and provides that single instance
 * to all child components via context. This ensures all components share
 * the same state and see updates from any component.
 *
 * @example
 * ```tsx
 * // In _layout.tsx
 * export default function RootLayout() {
 *   return (
 *     <AccountsProvider>
 *       <RootLayoutNav />
 *     </AccountsProvider>
 *   );
 * }
 * ```
 */
export function AccountsProvider({ children }: AccountsProviderProps) {
  // Single source of truth - useAccounts called once here
  const accountsValue = useAccounts();

  return <AccountsContext.Provider value={accountsValue}>{children}</AccountsContext.Provider>;
}

export type { AccountsProviderProps };
