#!/usr/bin/env node
/**
 * Two rules about where things live, each with a list of the files that
 * break it today. A list only shrinks: a new entry is a new violation, and an
 * entry that no longer applies fails here until it is deleted.
 *
 * 1. Backend calls. `apiClient` is used only under
 *    `packages/shared/src/api`, so every request the wallet sends to the
 *    Salmon API is one service function away from its caller.
 * 2. Network calls. `fetch` and axios appear only under
 *    `packages/shared/src/api` and `packages/shared/src/blockchain`, so what
 *    leaves the device can be read in two folders.
 *
 * To fix a finding: move the call into a service under `api/services`. Add
 * to a list only with the owner's agreement.
 *
 * Usage: node scripts/check-architecture.mjs
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KNOWN_API_CLIENT_OUTSIDE_API = [
  'packages/shared/src/powerups/backend/api.ts',
  'packages/shared/src/powerups/swap/api.ts',
];

export const KNOWN_NETWORK_CALLS = [
  'apps/mobile/src/updates/useStoreUpdateGate.ts',
  'packages/shared/src/analytics/transport.ts',
];

const SKIP =
  /\.(test|spec)\.|\.d\.ts$|(^|\/)(__tests__|__mocks__|fixtures|test-utils|node_modules|dist|\.output|\.expo|\.maestro|\.playwright)(\/|$)/;

const walk = (dir, out = []) => {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
};

/** Source files of every package and app, as paths relative to the repo root. */
export const sources = (root) => {
  const files = [];
  for (const group of ['packages', 'apps']) {
    const groupDir = path.join(root, group);
    if (!existsSync(groupDir)) continue;
    for (const name of readdirSync(groupDir)) {
      for (const sub of ['src', 'app', 'hooks', 'utils'])
        walk(path.join(groupDir, name, sub), files);
    }
  }
  return files
    .map((file) => path.relative(root, file).split(path.sep).join('/'))
    .filter((file) => !SKIP.test(file))
    .sort();
};

export const measure = (root) => {
  const found = { apiClient: [], network: [] };
  for (const file of sources(root)) {
    const source = readFileSync(path.join(root, file), 'utf8');
    if (/\bapiClient\b/.test(source) && !file.startsWith('packages/shared/src/api/'))
      found.apiClient.push(file);
    if (
      /(?<![\w.])fetch\(|from ['"]axios['"]/.test(source) &&
      !/^packages\/shared\/src\/(api|blockchain)\//.test(file)
    ) {
      found.network.push(file);
    }
  }
  return found;
};

/** The same list checked both ways: nothing new, nothing stale. */
export const againstList = (
  found,
  known,
  label,
  fix,
  script = 'scripts/check-architecture.mjs'
) => [
  ...found.filter((item) => !known.includes(item)).map((item) => `${label}: ${item}\n  ${fix}`),
  ...known
    .filter((item) => !found.includes(item))
    .map((item) => `${label}: "${item}" is fixed. Delete it from the list in ${script}.`),
];

export const check = (root, lists = {}) => {
  const { apiClient = KNOWN_API_CLIENT_OUTSIDE_API, network = KNOWN_NETWORK_CALLS } = lists;
  const found = measure(root);
  return [
    ...againstList(
      found.apiClient,
      apiClient,
      'backend call outside api',
      'Use apiClient only under packages/shared/src/api: add a service function in api/services and call that.'
    ),
    ...againstList(
      found.network,
      network,
      'network call',
      'fetch and axios live under packages/shared/src/api and packages/shared/src/blockchain. Move the call there.'
    ),
  ];
};

// A symlink to this file runs it too.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const errors = check(root);
  if (errors.length) {
    console.error(errors.join('\n'));
    console.error(`\narchitecture: ${errors.length} finding(s).`);
    process.exit(1);
  }
  console.log(
    `architecture: no new finding (${KNOWN_API_CLIENT_OUTSIDE_API.length} backend-call and ${KNOWN_NETWORK_CALLS.length} network-call entries left to fix)`
  );
}
