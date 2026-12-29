import { describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const currency = vi.hoisted(() => ({ isFallback: false }));
vi.mock('../contexts/CurrencyContext', () => ({
  useCurrencyContext: () => [currency, {}],
}));

import { useTotalNote } from './useTotalNote';

describe('useTotalNote', () => {
  it('gives no line when the total is whole', () => {
    currency.isFallback = false;
    expect(useTotalNote(false)).toBeUndefined();
  });

  it('gives one line per reason, the rates first', () => {
    currency.isFallback = true;
    expect(useTotalNote(false)).toBe('settings.currency_rates_unavailable');
    expect(useTotalNote(true)).toBe('settings.currency_rates_unavailable\nstaking.unpriced_total');
  });

  it('says the prices are missing when the total itself came without them', () => {
    currency.isFallback = false;
    expect(useTotalNote(false, true)).toBe('home.prices_unavailable');
    expect(useTotalNote(true, true)).toBe('home.prices_unavailable\nstaking.unpriced_total');
  });
});
