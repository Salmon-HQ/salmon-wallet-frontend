/**
 * Store release service — the minimum app version per platform the team
 * publishes on its own website, read by the mobile store update gate.
 *
 * Endpoint: GET https://www.salmonwallet.io/app/mobile-release.json, never
 * from a cache. The caller owns the timeout and the abort; the judgement of
 * the file is `isUpdateRequired` in utils.
 */

/** The team's published minimum, one entry per platform. */
export const STORE_RELEASE_URL = 'https://www.salmonwallet.io/app/mobile-release.json';

/** Fetches and parses the published file; `null` when the server answers with an error. */
export async function readPublishedStoreRelease(signal: AbortSignal): Promise<unknown> {
  const response = await fetch(STORE_RELEASE_URL, { signal, cache: 'no-store' });
  if (!response.ok) return null;
  return response.json();
}
