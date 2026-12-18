/**
 * Merges the backend's network catalogue into the chains' network tables.
 *
 * @module blockchain/network-configs
 */

import { SOLANA_NETWORKS } from './solana/networks';
import { ETHEREUM_NETWORKS } from './ethereum/networks';
import { getNetworks } from '../api/services/network';
import { declaredEnvironment } from '../api/config';

/**
 * Fetches network configs from the backend API and merges them into the
 * global SOLANA_NETWORKS and ETHEREUM_NETWORKS objects.
 *
 * This can be called imperatively (e.g. before a derivation scan) or from
 * the useAvailableNetworks hook.  The underlying getNetworks() call is
 * promise-cached, so multiple calls are cheap.
 *
 * @returns true if the merge succeeded, false if it fell back to defaults
 */

/**
 * Accepts a backend-supplied endpoint only when it is a well-formed URL on an
 * encrypted scheme, and, for the Solana RPC of any build but a local one, on a
 * host compiled into the wallet.
 *
 * These values become the wallet's whole view of the chain: `nodeUrl` feeds
 * `createSolanaRpc`, and from there simulation, blockhash, `sendTransaction`
 * and confirmation — including the simulations that decide what an approval
 * or swap screen shows before the user signs. Written through unchecked,
 * whoever answers `/v1/networks` chooses which chain the wallet simulates
 * against and where signed transactions go; over plain http, so does anyone on
 * the network path. Anything refused leaves the compiled default in place.
 *
 * What a build accepts depends on what it declares in SALMON_ENV (a build that
 * declares nothing is production):
 * - production and staging (TestFlight builds run as staging): https/wss only,
 *   and only on a host this build already knows: the Solana RPC on
 *   `SOLANA_RPC_HOSTS` — Triton, which the wallet uses, and the public
 *   clusters — and the Ethereum RPC on the host of its compiled default. A new
 *   provider ships with a release.
 * - local: https/wss on any host, plus plain http/ws on this machine's
 *   loopback, for a validator or test provider a developer runs.
 *
 * @param value - the candidate endpoint from the catalogue response.
 * @param schemes - the encrypted scheme this field must use, and its plain
 *   counterpart a local build may use on loopback.
 * @param isKnownHost - the hosts a non-local build accepts for this field.
 * @returns the value when it is usable, or null to keep the existing default.
 */
function acceptEndpoint(
  value: unknown,
  schemes: { secure: string; loopback: string },
  isKnownHost: (hostname: string) => boolean
): string | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  const environment = declaredEnvironment() ?? 'production';
  try {
    // The normalized URL is what is stored, never the string as sent: parsers
    // disagree on odd input (WHATWG reads `\\` as a path separator, iOS
    // Foundation as part of the userinfo), so the raw string could be checked
    // against one host here and opened against another by the platform.
    const url = new URL(value);
    if (url.username || url.password) return null;
    if (url.protocol === schemes.secure) {
      return environment === 'local' || isKnownHost(url.hostname) ? url.href : null;
    }
    const onLoopback =
      url.protocol === schemes.loopback &&
      LOOPBACK_HOSTS.includes(url.hostname) &&
      environment === 'local';
    return onLoopback ? url.href : null;
  } catch {
    return null;
  }
}

/** The Solana RPC hosts a non-local build accepts: Triton's, and the public clusters. */
const SOLANA_RPC_HOSTS = ['api.mainnet-beta.solana.com', 'api.devnet.solana.com'];
// A wildcard because Salmon's exact Triton host is a tenant subdomain the
// backend holds as a secret; it is not in this repository to pin.
const SOLANA_RPC_DOMAIN = '.rpcpool.com';
const isSolanaRpcHost = (hostname: string): boolean =>
  SOLANA_RPC_HOSTS.includes(hostname) || hostname.endsWith(SOLANA_RPC_DOMAIN);

/** True for the host of `compiledUrl`, the endpoint this build shipped with. */
const sameHostAs =
  (compiledUrl: string) =>
  (hostname: string): boolean =>
    hostname === new URL(compiledUrl).hostname;

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const HTTP_SCHEMES = { secure: 'https:', loopback: 'http:' };
const WS_SCHEMES = { secure: 'wss:', loopback: 'ws:' };

export async function fetchAndMergeNetworkConfigs(): Promise<boolean> {
  try {
    const apiNetworks = await getNetworks();
    for (const net of apiNetworks) {
      const { id, blockchain, config: cfg } = net;
      if (!cfg) continue;

      const chain = blockchain?.toLowerCase();
      if (chain === 'solana' && SOLANA_NETWORKS[id]) {
        const nodeUrl =
          'nodeUrl' in cfg ? acceptEndpoint(cfg.nodeUrl, HTTP_SCHEMES, isSolanaRpcHost) : null;
        if (nodeUrl) SOLANA_NETWORKS[id].config.nodeUrl = nodeUrl;
        const wsUrl =
          'wsUrl' in cfg ? acceptEndpoint(cfg.wsUrl, WS_SCHEMES, isSolanaRpcHost) : null;
        if (wsUrl) SOLANA_NETWORKS[id].config.wsUrl = wsUrl;
      } else if (chain === 'ethereum' && ETHEREUM_NETWORKS[id]) {
        const known = sameHostAs(ETHEREUM_NETWORKS[id].config.rpcUrl);
        const rpcUrl = 'rpcUrl' in cfg ? acceptEndpoint(cfg.rpcUrl, HTTP_SCHEMES, known) : null;
        if (rpcUrl) ETHEREUM_NETWORKS[id].config.rpcUrl = rpcUrl;
      }
      // Bitcoin has no endpoint to merge: the wallet reads Bitcoin through
      // salmon-api, never from a host the catalogue names.
    }
    return true;
  } catch {
    return false;
  }
}
