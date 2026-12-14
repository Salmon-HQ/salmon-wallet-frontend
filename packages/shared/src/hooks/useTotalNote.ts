/**
 * The lines under a total that say why it is not the whole story: the amounts
 * are in US dollars because the rates failed, or staking is left out for lack
 * of a price. One derivation for Home's total and the wallets screen's.
 */
import { useTranslation } from 'react-i18next';

import { useCurrencyContext } from '../contexts/CurrencyContext';

export function useTotalNote(stakingUnpriced: boolean): string | undefined {
  const { t } = useTranslation();
  const [{ isFallback }] = useCurrencyContext();
  const lines = [
    isFallback && t('settings.currency_rates_unavailable'),
    stakingUnpriced && t('staking.unpriced_total'),
  ].filter(Boolean);
  return lines.length ? lines.join('\n') : undefined;
}
