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
 * 3. Powerup ids. A string literal equal to a Powerup id (read from the
 *    manifests), outside `packages/shared/src/powerups/` and the analytics
 *    closed list, is a finding when the value it is compared with or passed
 *    to accepts any string (`string`, a wider type or `any`) in a file that
 *    imports Powerup code. The partner is the other operand of `===`/`!==`,
 *    the `switch` subject of a `case`, the type after `satisfies`, or the
 *    contextual type (the parameter, the array of `.includes`). The literal
 *    stays written, because the build with Powerups off exports no manifest;
 *    what the compiler checks is the partner's type, so a misspelt or renamed
 *    id fails `tsc`. A partner typed with a union that does not accept every
 *    string (`TransactionType`, a review row key) is another meaning of the
 *    word and is skipped. The parser picks the candidate files; only those
 *    are type-checked, one program per tsconfig. Ceiling: a `string`-typed id
 *    in a file that reaches Powerups only through a parent's props is missed,
 *    and its fix is the same as for a hit.
 *
 * To fix findings 1 and 2: move the call into a service under `api/services`.
 * To fix finding 3: type the partner `PowerupId` or a union that holds it
 * (`HomeSubTabKey`) with a type-only import, or write `'<id>' satisfies
 * PowerupId`. Add to a list only with the owner's agreement.
 *
 * Usage: node scripts/check-architecture.mjs
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const KNOWN_API_CLIENT_OUTSIDE_API = [
  'packages/shared/src/powerups/backend/api.ts',
  'packages/shared/src/powerups/swap/api.ts',
];

export const KNOWN_NETWORK_CALLS = [
  'apps/mobile/src/updates/useStoreUpdateGate.ts',
  'packages/shared/src/analytics/transport.ts',
];

/** `'<file> <id>'` pairs that still write a Powerup id against a `string`. */
export const KNOWN_POWERUP_ID_LITERALS = [];

/** Closed lists of Powerup ids guarded by their own test: never findings. */
export const POWERUP_ID_LIST_OWNERS = ['packages/shared/src/analytics/events.ts'];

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

const POWERUPS_DIR = 'packages/shared/src/powerups';

/** The ids the manifests declare, one per Powerup folder. */
const powerupIds = (root) => {
  const dir = path.join(root, POWERUPS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((name) => path.join(dir, name, 'manifest.ts'))
    .filter(existsSync)
    .map((file) => /^\s*id:\s*['"]([^'"]+)['"]/m.exec(readFileSync(file, 'utf8'))?.[1])
    .filter(Boolean);
};

const nearestTsconfig = (root, file) => {
  for (let dir = path.dirname(file); dir !== '.' && dir !== ''; dir = path.dirname(dir)) {
    if (existsSync(path.join(root, dir, 'tsconfig.json'))) return dir;
  }
  return null;
};

const isTypePosition = (node) => {
  for (let at = node.parent; at; at = at.parent) {
    if (ts.isTypeNode(at)) return true;
    if (ts.isExpression(at) || ts.isStatement(at)) return false;
  }
  return false;
};

/** The id literals of a file that sit in a value position, by the parser alone. */
const idLiterals = (sourceFile, ids) => {
  const found = [];
  const visit = (node) => {
    if (
      ts.isStringLiteral(node) &&
      ids.includes(node.text) &&
      !ts.isImportDeclaration(node.parent) &&
      !ts.isExportDeclaration(node.parent) &&
      !(ts.isPropertyAssignment(node.parent) && node.parent.name === node) &&
      !isTypePosition(node)
    ) {
      found.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
};

const importsPowerups = (sourceFile) =>
  sourceFile.statements.some(
    (s) =>
      (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) &&
      s.moduleSpecifier &&
      ts.isStringLiteral(s.moduleSpecifier) &&
      s.moduleSpecifier.text.includes('powerups')
  );

const partnerType = (checker, literal) => {
  const parent = literal.parent;
  if (
    ts.isBinaryExpression(parent) &&
    [
      ts.SyntaxKind.EqualsEqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsEqualsToken,
      ts.SyntaxKind.EqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsToken,
    ].includes(parent.operatorToken.kind)
  ) {
    return checker.getTypeAtLocation(parent.left === literal ? parent.right : parent.left);
  }
  if (ts.isCaseClause(parent)) return checker.getTypeAtLocation(parent.parent.parent.expression);
  if (ts.isSatisfiesExpression(parent)) return checker.getTypeFromTypeNode(parent.type);
  return checker.getContextualType(literal);
};

/**
 * Rule 3: every Powerup id written against a partner that accepts any string,
 * in a file that imports Powerup code, as `{ key: '<file> <id>', line }`.
 */
export const measurePowerupIds = (root, files = sources(root)) => {
  const ids = powerupIds(root);
  if (!ids.length) return [];
  const quoted = new RegExp(`['"](${ids.join('|')})['"]`);
  const byConfig = new Map();
  for (const file of files) {
    if (file.startsWith(`${POWERUPS_DIR}/`) || POWERUP_ID_LIST_OWNERS.includes(file)) continue;
    const text = readFileSync(path.join(root, file), 'utf8');
    if (!quoted.test(text)) continue;
    const parsed = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    if (!importsPowerups(parsed) || !idLiterals(parsed, ids).length) continue;
    const config = nearestTsconfig(root, file);
    if (config === null) continue;
    byConfig.set(config, [...(byConfig.get(config) ?? []), file]);
  }

  const found = [];
  for (const [config, configFiles] of byConfig) {
    const configPath = path.join(root, config, 'tsconfig.json');
    const { config: json } = ts.readConfigFile(configPath, ts.sys.readFile);
    const { options } = ts.parseJsonConfigFileContent(json, ts.sys, path.dirname(configPath));
    const program = ts.createProgram(
      configFiles.map((file) => path.join(root, file)),
      { ...options, noEmit: true }
    );
    const checker = program.getTypeChecker();
    const anyString = checker.getStringType();
    for (const file of configFiles) {
      const sourceFile = program.getSourceFile(path.join(root, file));
      for (const literal of idLiterals(sourceFile, ids)) {
        const partner = partnerType(checker, literal);
        if (!partner || !checker.isTypeAssignableTo(anyString, partner)) continue;
        const line = sourceFile.getLineAndCharacterOfPosition(literal.getStart()).line + 1;
        found.push({ key: `${file} ${literal.text}`, line });
      }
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
  const {
    apiClient = KNOWN_API_CLIENT_OUTSIDE_API,
    network = KNOWN_NETWORK_CALLS,
    powerupIds: knownIds = KNOWN_POWERUP_ID_LITERALS,
    // The Powerup-id rule loads the type checker (about 2 s). The commit hook leaves it to CI.
    types = true,
  } = lists;
  const found = measure(root);
  const idHits = types ? measurePowerupIds(root) : [];
  const keys = [...new Set(idHits.map((hit) => hit.key))].sort();
  const withLines = (key) => {
    const lines = [...new Set(idHits.filter((hit) => hit.key === key).map((hit) => hit.line))];
    return `${key} (line${lines.length > 1 ? 's' : ''} ${lines.sort((x, y) => x - y).join(', ')})`;
  };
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
    ...againstList(
      keys,
      types ? knownIds : [],
      'powerup id',
      "Type the value it is compared with or passed to as PowerupId, or a union that holds it such as HomeSubTabKey (type-only import), or write '<id>' satisfies PowerupId."
    ).map((error) => {
      const key = keys.find((k) => error.startsWith(`powerup id: ${k}\n`));
      return key ? error.replace(key, withLines(key)) : error;
    }),
  ];
};

// A symlink to this file runs it too.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const types = !process.argv.includes('--no-types');
  const errors = check(root, { types });
  if (errors.length) {
    console.error(errors.join('\n'));
    console.error(`\narchitecture: ${errors.length} finding(s).`);
    process.exit(1);
  }
  console.log(
    `architecture: no new finding (${KNOWN_API_CLIENT_OUTSIDE_API.length} backend-call, ${KNOWN_NETWORK_CALLS.length} network-call and ${KNOWN_POWERUP_ID_LITERALS.length} powerup-id entries left to fix${types ? '' : '; the Powerup-id rule was skipped, CI runs it'})`
  );
}
