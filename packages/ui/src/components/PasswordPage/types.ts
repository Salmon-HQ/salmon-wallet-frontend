/** The password step of creating or recovering a wallet from a phrase. */
interface CreatePasswordPageProps {
  mnemonic: string;
  flowType: 'create' | 'recover';
  onCreating?: () => void;
  onSuccess: () => void;
  onBack: () => void;
  /**
   * Erases every wallet and returns to the first setup step: the lock screen's
   * reset, offered when the save is refused because storage read wrong.
   */
  onResetSalmon: () => Promise<void>;
}

/**
 * The same step for a wallet stored without a password: it lists the wallet's
 * addresses and protects the wallet with the password chosen. There is no way
 * back — nothing else opens until the wallet has a password, or until it is
 * removed.
 */
interface ProtectPasswordPageProps {
  flowType: 'protect';
  addresses: string[];
  onSuccess: () => void;
  /**
   * Removes the wallet, the same removal as removing every wallet, and leaves
   * for the welcome screen. Runs only once its danger sheet is confirmed.
   */
  onRemoveWallet: () => Promise<void> | void;
}

export type PasswordPageProps = CreatePasswordPageProps | ProtectPasswordPageProps;
