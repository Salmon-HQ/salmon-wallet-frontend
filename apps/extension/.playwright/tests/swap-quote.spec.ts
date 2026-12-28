/**
 * Swap up to the review (non-destructive): turns the Powerup on, asks for a
 * quote of 0.01 SOL and backs out. It never clicks the confirm control, so
 * nothing is signed. The quote is live, on mainnet, within what Wallet A holds.
 *
 * Skips when salmon-api is unreachable, or when it says it refuses Swap: a
 * local backend knows no country and refuses it until it is started with
 * AVAILABILITY_COUNTRY_OVERRIDE (salmon-wallet-backend, country-resolver.js).
 * A backend that allows Swap and a catalogue without it is a failure.
 * Wallet A needs 0.01 SOL plus fees on mainnet.
 */
import { test, expect } from '../fixtures';
import { API_URL, isBackendUp } from '../env';
import { unlockOrRecover, waitHome } from '../helpers';

// The Powerup choice persists in the profile: start from a wiped one, where Swap is off.
test.use({ profileName: 'swap-quote', freshProfile: true });

let backendUp = false;
let swapRefused = false;

test.beforeAll(async () => {
  backendUp = await isBackendUp();
  if (!backendUp) return;
  const answer = await fetch(`${API_URL}/local/v1/solana-mainnet/powerups/availability`, {
    headers: { 'X-Salmon-Platform': 'extension' },
  });
  swapRefused = (await answer.text()).includes('"id":"swap","enabled":false');
});

test('quotes a swap, reaches the review and backs out (nothing signed)', async ({ popup }) => {
  test.skip(!backendUp, 'salmon-api (127.0.0.1:3001) not reachable');
  test.skip(swapRefused, 'this backend refuses Swap (locally: AVAILABILITY_COUNTRY_OVERRIDE)');

  await unlockOrRecover(popup);
  await waitHome(popup);

  await popup.getByTestId('powerups-fab').click();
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
  // The review is an overlay: the form under it counts as visible while it is up.
  await expect(popup.getByTestId('confirmation-details-card')).toHaveCount(0);
  await expect(popup.getByTestId('swap-amount-input')).toBeVisible({ timeout: 20_000 });
});
