/**
 * Fault flow for the contract `nft`, onFailure "The backend left NFTs out of
 * the list as spam": the grid ends with a line that counts them and shows them
 * on request. The plain listing is told three were left out, and the listing
 * that includes spam is given one marked NFT, so the wallet needs no real spam.
 *
 * The extension's twin of `apps/mobile/.maestro/flows/faults/nft/hidden-as-spam.yaml`.
 * Read-only.
 */
import { test, expect } from '../fixtures';
import { isBackendUp } from '../env';
import { layOverAnswer, unlockOrRecover, waitHome } from '../helpers';

// The fake NFT and the choice to show it must not reach another spec's profile.
test.use({ profileName: 'fault-nft-hidden-as-spam', freshProfile: true });

const FAKE_MINT = 'FaultSpam1111111111111111111111111111111111';
const LAST_PAGE = { hasMore: false, nextOffset: null };

let backendUp = false;

test.beforeAll(async () => {
  backendUp = await isBackendUp();
});

test('the grid counts the NFTs hidden as spam and shows them on request', async ({ popup }) => {
  test.skip(!backendUp, 'salmon-api not reachable');
  const withSpam = (url: URL) => url.searchParams.get('includeSpam') === 'true';
  const isNftList = (url: URL) => /\/v1\/[^/]+\/nft$/.test(url.pathname);
  await layOverAnswer(popup, (url) => isNftList(url) && !withSpam(url), {
    pagination: { ...LAST_PAGE, hidden: { spam: 3 } },
  });
  await layOverAnswer(popup, (url) => isNftList(url) && withSpam(url), {
    data: [{ mint: FAKE_MINT, name: 'Free airdrop', blacklisted: true }],
    pagination: { ...LAST_PAGE, hidden: { spam: 0 } },
  });

  await unlockOrRecover(popup);
  await waitHome(popup);
  await popup.getByTestId('portfolio-tab-nfts').click();

  const line = popup.getByTestId('collectibles-spam-toggle');
  const fake = popup.getByTestId(`nft-card-${FAKE_MINT}`);
  await expect(line).toBeVisible();
  await expect(line).toContainText('3');
  await expect(fake).toHaveCount(0);
  await popup.screenshot({ path: test.info().outputPath('hidden-as-spam.png') });

  await line.click();
  await expect(fake).toBeVisible();
  await expect(line).toContainText('1');
  await popup.screenshot({ path: test.info().outputPath('hidden-as-spam-shown.png') });

  await line.click();
  await expect(fake).toHaveCount(0);
  await expect(line).toContainText('3');
});
