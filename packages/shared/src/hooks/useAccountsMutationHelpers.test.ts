import { describe, expect, it } from 'vitest';

import { STORAGE_KEYS } from '../storage';
import { storedAccountsChange } from './useAccountsMutationHelpers';

describe('storedAccountsChange', () => {
  it('picks the change of the stored wallet list out of a storage change event', () => {
    const listChange = { newValue: '[{"id":"W"}]', oldValue: '[]' };

    expect(
      storedAccountsChange({ other: { newValue: 1 }, [STORAGE_KEYS.ACCOUNTS]: listChange })
    ).toBe(listChange);
  });

  it('picks the removal of the list, which carries no new value', () => {
    const removal = { oldValue: '[{"id":"W"}]' };

    expect(storedAccountsChange({ [STORAGE_KEYS.ACCOUNTS]: removal })).toBe(removal);
  });

  it('answers undefined when the event changed other keys only', () => {
    expect(storedAccountsChange({ other: { newValue: 1 } })).toBeUndefined();
    expect(storedAccountsChange({})).toBeUndefined();
  });
});
