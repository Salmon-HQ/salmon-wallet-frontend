import { getStashItem, removeStashItem, setStashItem, STASH_KEYS } from '../storage';

const PENDING_PHRASE = {
  /** Leaves the phrase for the next step of the flow. */
  stash: (phrase: string) => setStashItem(STASH_KEYS.PENDING_MNEMONIC, phrase),
  /** The phrase the last step left, if any. */
  read: () => getStashItem<string>(STASH_KEYS.PENDING_MNEMONIC),
  /** Takes the phrase out of the stash. */
  clear: () => removeStashItem(STASH_KEYS.PENDING_MNEMONIC),
};

/**
 * The recovery phrase on its way through onboarding (create or recover, the
 * network question, the password), kept in the session stash between the
 * steps. When each step leaves, reads or clears it stays the screen's call.
 */
export function usePendingPhrase(): typeof PENDING_PHRASE {
  return PENDING_PHRASE;
}
