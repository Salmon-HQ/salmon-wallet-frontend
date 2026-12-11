#!/usr/bin/env node
/**
 * Cross-check with the backend: every route a feature contract here says the
 * apps call must be served by a backend contract under the same route key.
 *
 * Both sides are generated indexes (`docs/features/index.json`), so neither
 * can be edited to agree: this side's comes from the contracts and the code
 * (`check-contracts.mjs`), the backend's from its own. The backend's is read
 * from its `staging` branch, the branch a pull request here merges next to.
 *
 * `BACKEND_INDEX` overrides where the backend's index is read from (a URL or
 * a file path), for a backend change that is not on `staging` yet.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKEND_INDEX_URL =
  'https://raw.githubusercontent.com/Salmon-HQ/salmon-wallet-backend/staging/docs/features/index.json';

/** One finding per route key this side calls and no backend contract serves. */
export function missingRoutes(frontendIndex, backendIndex) {
  const served = new Set(backendIndex.features.flatMap((feature) => feature.triggers));
  const callers = new Map();
  for (const feature of frontendIndex.features) {
    for (const route of feature.backendRoutes ?? []) {
      if (served.has(route)) continue;
      callers.set(route, [...(callers.get(route) ?? []), feature.id]);
    }
  }
  return [...callers.keys()]
    .sort()
    .map(
      (route) =>
        `${route}: ${callers.get(route).join(', ')} call it and no backend contract serves it.`
    );
}

async function readBackendIndex(source) {
  if (!/^https?:\/\//.test(source)) return JSON.parse(readFileSync(source, 'utf8'));
  const response = await fetch(source, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`${source} answered ${response.status}`);
  return response.json();
}

async function main() {
  const frontendIndex = JSON.parse(
    readFileSync(path.join(ROOT, 'docs/features/index.json'), 'utf8')
  );
  const source = process.env.BACKEND_INDEX || BACKEND_INDEX_URL;
  let backendIndex;
  try {
    backendIndex = await readBackendIndex(source);
  } catch (error) {
    // Unreadable is a failure, not a pass: a check that cannot see the other
    // side has checked nothing.
    console.error(`backend routes: could not read the backend's index (${error.message}).`);
    process.exit(1);
  }
  const findings = missingRoutes(frontendIndex, backendIndex);
  for (const finding of findings) console.error(`backend routes: ${finding}`);
  if (findings.length) {
    console.error(
      'Add the route to a backend contract first (backend, then frontend), or point BACKEND_INDEX at the backend branch that has it.'
    );
    process.exit(1);
  }
  const called = new Set(frontendIndex.features.flatMap((feature) => feature.backendRoutes ?? []));
  console.log(
    `backend routes: no finding (${called.size} routes called, each served by a backend contract)`
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
