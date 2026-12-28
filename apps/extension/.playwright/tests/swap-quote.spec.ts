/**
 * Swap up to the review (non-destructive): turns the Powerup on, asks for a
 * quote of 0.01 SOL and backs out. It never clicks the confirm control, so
 * nothing is signed. The quote is live, on mainnet, within what Wallet A holds.
 *
 * Skips when salmon-api is unreachable, or when it does not offer Swap: a
 * local backend knows no country and refuses it until it is started with
 * AVAILABILITY_COUNTRY_OVERRIDE (salmon-wallet-backend, country-resolver.js).
 */
import { test, expect } from '../fixtures';
import { isBackendUp } from '../env';
import { unlockOrRecover, waitHome } from '../helpers';

// The Powerup choice persists in the profile: start from a wiped one, where Swap is off.
test.use({ profileName: 'swap-quote', freshProfile: true });

let backendUp = false;

test.beforeAll(async () => {
  backendUp = await isBackendUp();
});

test('quotes a swap, reaches the review and backs out (nothing signed)', async ({ popup }) => {
  test.skip(!backendUp, 'salmon-api (127.0.0.1:3001) not reachable');

  await unlockOrRecover(popup);
  await waitHome(popup);

  await popup.getByTestId('powerups-fab').click();
  // The catalogue lists a Powerup only once the backend has allowed it.
  await popup.getByTestId('powerups-row-payments').waitFor({ timeout: 20_000 });
  test.skip(
    (await popup.getByTestId('powerups-row-swap').count()) === 0,
    'this backend does not offer Swap (locally: AVAILABILITY_COUNTRY_OVERRIDE)'
  );
  await popup.getByTestId('powerups-row-toggle-swap').click({ timeout: 20_000 });
  await popup.getByTestId('screen-header-back-button').click();
  await expect(popup.getByTestId('home-screen')).toBeVisible({ timeout: 20_000 });
  await popup.getByTestId('portfolio-tab-swap').click({ timeout: 20_000 });

  await popup.getByTestId('swap-amount-input').fill('0.01', { timeout: 30_000 });
  await popup.getByTestId('swap-submit-button').click();
  await expect(popup.getByTestId('confirmation-details-card')).toBeVisible({ timeout: 60_000 });
  await popup.screenshot({
    path: test.info().outputPath('swap-quote-review.png'),
    animations: 'disabled',
  });

  await popup.getByTestId('confirmation-back-button').click();
  await expect(popup.getByTestId('swap-amount-input')).toBeVisible({ timeout: 20_000 });
});
