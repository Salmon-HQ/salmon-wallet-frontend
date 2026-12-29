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
import { readdirSync, readFileSync } from 'node:fs';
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

const CLASSES_FILE = 'packages/shared/src/api/backend-error-codes.json';
const CLASSES = ['handled', 'generic', 'not-shown'];

/**
 * Error codes: every code a called backend route answers has a class here,
 * so the generic message is a decision and not an oversight.
 * `handled`: the source names the code, so at least one caller has a branch
 * or a message for it (a class is per code, not per route);
 * `generic`: the user gets the fallback for its status; `not-shown`: a
 * programming error or a call whose failure no screen shows.
 * `wanted` lists the generic codes whose own message is still owed.
 */
export function codeFindings(frontendIndex, backendIndex, classes, named, wanted = []) {
  const classOf = (code) => (Object.hasOwn(classes, code) ? classes[code] : undefined);
  const called = new Set(frontendIndex.features.flatMap((feature) => feature.backendRoutes ?? []));
  const routes = new Map();
  const findings = [];
  for (const feature of backendIndex.features) {
    const served = feature.triggers.filter((route) => called.has(route));
    if (!served.length) continue;
    if (!Array.isArray(feature.errors)) {
      findings.push(
        `${feature.id}: the backend index lists no errors for it. Read an index that carries them.`
      );
      continue;
    }
    for (const { code } of feature.errors)
      routes.set(code, [...(routes.get(code) ?? []), ...served]);
  }
  for (const code of [...new Set([...routes.keys(), ...Object.keys(classes)])].sort()) {
    const kind = classOf(code);
    if (!routes.has(code))
      findings.push(`${code}: no route the apps call answers it. Delete its class.`);
    else if (kind === undefined)
      findings.push(
        `${code}: the backend answers it on ${[...new Set(routes.get(code))].sort().join(', ')} and it has no class.`
      );
    else if (!CLASSES.includes(kind))
      findings.push(`${code}: "${kind}" is not a class (${CLASSES.join(', ')}).`);
    else if (named(code) && kind !== 'handled')
      findings.push(`${code}: the source names it, so its class is handled.`);
    else if (!named(code) && kind === 'handled')
      findings.push(`${code}: its class is handled and the source does not name it.`);
  }
  for (const code of wanted)
    if (classOf(code) !== 'generic')
      findings.push(`${code}: listed as owed its own message, and its class is not generic.`);
  return findings;
}

/** What is wrong with the classification file's shape, so a broken file is a finding and not a pass. */
export function classesShape(doc) {
  const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!isMap(doc) || !isMap(doc.classes))
    return ['the file is not an object with a "classes" object of code to class.'];
  if (
    !Array.isArray(doc.ownMessageOwed) ||
    doc.ownMessageOwed.some((code) => typeof code !== 'string')
  )
    return ['"ownMessageOwed" is not a list of codes (write [] when none is owed).'];
  return [];
}

/**
 * Whether source text names a code: as a quoted string or as an object key,
 * comments aside, since a code a comment mentions is not handled.
 */
export function namedIn(text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  return (name) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`['"]${escaped}['"]|(?:^|[{,])\\s*${escaped}:`, 'm').test(code);
  };
}

const SOURCE_ROOTS = ['packages', 'apps'];
const SKIPPED = new Set(['node_modules', 'dist', 'build', '__tests__', 'ios', 'android', 'e2e']);

/** The text of every source file of the apps, tests and build output aside. */
function readSource(dir = '') {
  let text = '';
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED.has(entry.name) && !entry.name.startsWith('.')) text += readSource(rel);
    } else if (/\.tsx?$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name)) {
      text += readFileSync(path.join(ROOT, rel), 'utf8');
    }
  }
  return text;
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
  let doc;
  try {
    doc = JSON.parse(readFileSync(path.join(ROOT, CLASSES_FILE), 'utf8'));
  } catch (error) {
    doc = null;
    console.error(`backend codes: could not read ${CLASSES_FILE} (${error.message}).`);
  }
  const shape = classesShape(doc);
  for (const finding of shape) console.error(`backend codes: ${CLASSES_FILE}: ${finding}`);
  if (shape.length) process.exit(1);
  const { classes, ownMessageOwed } = doc;
  const named = namedIn(SOURCE_ROOTS.map((root) => readSource(root)).join(''));
  const codes = codeFindings(frontendIndex, backendIndex, classes, named, ownMessageOwed);
  for (const finding of codes) console.error(`backend codes: ${finding}`);
  if (codes.length) {
    console.error(
      `Give each code its class in ${CLASSES_FILE} (handled: the code has its own branch or message; generic: the fallback for its status; not-shown: no screen shows it).`
    );
    process.exit(1);
  }
  const called = new Set(frontendIndex.features.flatMap((feature) => feature.backendRoutes ?? []));
  console.log(
    `backend codes: no finding (${Object.keys(classes).length} codes, each with a class)`
  );
  console.log(
    `backend routes: no finding (${called.size} routes called, each served by a backend contract)`
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
