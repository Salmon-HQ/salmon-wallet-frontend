#!/usr/bin/env node
/**
 * Feature contracts agree with the code. A contract (`<id>.contract.yaml`,
 * beside a Powerup's manifest) says what a feature reaches: the backend
 * routes it calls, what it reads from a network node, what leaves the device
 * and to whom, what it stores and how it fails. This check reads the
 * TypeScript sources with the compiler's parser and fails when a contract
 * says something the code does not do, or the code does something its
 * contract does not say.
 *
 * To fix a finding: change the contract to say what the code does, or change
 * the code. Every finding names the feature, the field and the fix. Add to a
 * list in this file only with the owner's agreement.
 *
 * The same run renders one page per contract, an index and a JSON index under docs/features/,
 * and fails when a committed file differs from what it renders, is missing, or has no contract.
 *
 * Usage: node scripts/check-contracts.mjs            (check)
 *        node scripts/check-contracts.mjs --write    (regenerate docs/features/)
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { load } from 'js-yaml';
import ts from 'typescript';

import { againstList, sources } from './check-architecture.mjs';

const SUFFIX = '.contract.yaml';
/** Contract format versions this check reads. */
const VERSIONS = [1];
const KINDS = ['powerup', 'flow'];

// `finding`, `cell` and `label` are the backend's (salmon-wallet-backend scripts/check-contracts.mjs).
// `looksSecret` is the backend's plus two shapes it misses: credentials before a host, and a query value.
export const finding = (id, field, what, fix) => `${id} ${field}: ${what}\n  ${fix}`;

/** An address (with a scheme, a host with a path or a query value, or credentials), or a token-shaped run of 20+ with a digit. */
export const looksSecret = (text) =>
  text.includes('://') ||
  /\b[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:\/\S|\?[^\s=]+=\S)/i.test(text) ||
  /[^\s:@/]+:[^\s@/]+@[\w-]+\.[\w.-]+/.test(text) ||
  [...text.matchAll(/[A-Za-z0-9_+=-]{20,}/g)].some(([run]) => /\d/.test(run));

/** A Markdown table cell: no pipe ends it early (nor a backslash that would unescape one), no newline breaks the row. */
export const cell = (value) =>
  String(value)
    .replace(/\s*\n\s*/g, ' ')
    .replace(/[\\|]/g, '\\$&');
/** A quoted Mermaid label: GitHub renders braces, parentheses and slashes inside quotes. */
export const label = (text) => `"${cell(text).replace(/"/g, '#quot;')}"`;

const isMapping = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string';
/** Each type a contract value can have, and how a finding names it. */
const TYPES = {
  text: [isText, 'a string'],
  number: [Number.isFinite, 'a number'],
  mapping: [isMapping, 'a mapping'],
  texts: [(value) => Array.isArray(value) && value.every(isText), 'a list of strings'],
  mappings: [(value) => Array.isArray(value) && value.every(isMapping), 'a list of mappings'],
  mappingOrNone: [(value) => value === 'none' || isMapping(value), 'a mapping or none'],
};
const COMMON = {
  version: 'number',
  owner: 'text',
  id: 'text',
  kind: 'text',
  summary: 'text',
  backendRoutes: 'texts',
  networkNode: 'mappingOrNone',
  handoffs: 'mappings?',
  leavesDevice: 'mappings',
  storage: 'mappings',
  inMemory: 'text?',
  onFailure: 'mappings',
};
/** The keys of each mapping, by path, with their types; `?` marks an optional key. */
const KEYS = {
  powerup: COMMON,
  flow: {
    ...COMMON,
    entries: 'mapping',
    alsoFrom: 'texts?',
    chains: 'mappings',
    networks: 'texts',
    notOffered: 'text?',
  },
  entries: { mobile: 'mapping?', extension: 'mapping?' },
  'entries.mobile': { route: 'text', file: 'text' },
  'entries.extension': { file: 'text', page: 'text?' },
  chains: { name: 'text', steps: 'mappings' },
  'chains.steps': { at: 'text', handoff: 'mapping?' },
  'chains.steps.handoff': { via: 'text' },
  networkNode: { reads: 'texts', at: 'text?', why: 'text' },
  handoffs: { from: 'text', at: 'text', via: 'text' },
  leavesDevice: { what: 'text', to: 'text', at: 'text?', chosenBy: 'text?' },
  storage: { key: 'text', field: 'text?', use: 'text', what: 'text' },
  onFailure: { when: 'text', outcome: 'text', copy: 'texts?', seenBy: 'texts?' },
};
/** The values a key may take, by path. */
const ENUMS = { 'storage.use': ['read', 'write', 'read-write'] };

/** What a Powerup's manifest declares; its contract never repeats it (FR-003). */
const MANIFEST_KEYS = ['networks', 'permissions', 'endpoints', 'programs', 'requires', 'entries'];

/** Findings for one mapping at `where` (a KEYS path) of the top-level `field`: keys, presence, types, recursively. */
const keyFindings = (id, field, where, mapping) => {
  const keys = KEYS[where];
  const fix = 'Write the type data-model.md gives this key.';
  const name = (key) => (field ? key : '');
  const at = (key) => field ?? key;
  return [
    ...Object.keys(mapping)
      .filter((key) => !(key in keys))
      .map((key) =>
        where === 'powerup' && MANIFEST_KEYS.includes(key)
          ? finding(
              id,
              key,
              'is read from the manifest, never written in the contract.',
              "Remove it: the page shows the manifest's value."
            )
          : field
            ? finding(
                id,
                field,
                `${key} is not a key of ${where}.`,
                `Keys: ${Object.keys(keys).join(', ')}.`
              )
            : finding(
                id,
                key,
                'is not a contract key.',
                `Fix its spelling or remove it. Keys: ${Object.keys(keys).join(', ')}.`
              )
      ),
    ...Object.entries(keys).flatMap(([key, spec]) => {
      const type = spec.replace('?', '');
      if (!(key in mapping))
        return spec.endsWith('?')
          ? []
          : [
              finding(
                id,
                at(key),
                `${name(key)} is missing.`.trim(),
                key === 'version'
                  ? `Known versions: ${VERSIONS.join(', ')}.`
                  : 'Every contract carries this key (data-model.md).'
              ),
            ];
      const value = mapping[key];
      const [ok, what] = TYPES[type];
      if (!ok(value)) return [finding(id, at(key), `${name(key)} is not ${what}.`.trim(), fix)];
      const inner = field ? `${where}.${key}` : key;
      if (ENUMS[inner] && !ENUMS[inner].includes(value))
        return [
          finding(
            id,
            at(key),
            `${key} is ${value}, not one of ${ENUMS[inner].join(', ')}.`,
            'Write one of those values.'
          ),
        ];
      if (!KEYS[inner] || value === 'none') return [];
      return [value].flat().flatMap((item) => keyFindings(id, at(key), inner, item));
    }),
  ];
};

/** Every string of a value with where it sits: `onFailure[1].when`. */
const textsAt = (value, at) =>
  isText(value)
    ? [[at, value]]
    : Array.isArray(value)
      ? value.flatMap((item, i) => textsAt(item, `${at}[${i}]`))
      : isMapping(value)
        ? Object.entries(value).flatMap(([key, item]) => textsAt(item, `${at}.${key}`))
        : [];

/** Step 1: every contract under the source folders, sorted, parsed or with its YAML error. */
const loadContracts = (root) =>
  [
    ...['packages', 'apps'].flatMap((group) =>
      existsSync(path.join(root, group))
        ? readdirSync(path.join(root, group)).map((name) => `${group}/${name}/src`)
        : []
    ),
    'apps/mobile/app',
  ]
    .filter((dir) => existsSync(path.join(root, dir)))
    .flatMap((dir) =>
      readdirSync(path.join(root, dir), { recursive: true }).map(
        (file) => `${dir}/${file.split(path.sep).join('/')}`
      )
    )
    .filter((file) => file.endsWith(SUFFIX))
    .sort()
    .map((file) => {
      try {
        return { path: file, contract: load(readFileSync(path.join(root, file), 'utf8')) };
      } catch (error) {
        return { path: file, error: error.message.split('\n')[0] };
      }
    });

/** Step 2: a contract that is not a mapping of known keys, each of its type, none empty or secret-shaped, is not judged further. */
const shapeFindings = ({ path: file, contract, error }) => {
  const stem = path.basename(file, SUFFIX);
  if (error)
    return [finding(stem, 'file', `${file} is not valid YAML (${error}).`, 'Fix the YAML syntax.')];
  if (!isMapping(contract))
    return [
      finding(stem, 'file', `${file} is not a mapping.`, 'A contract is one YAML mapping of keys.'),
    ];
  const id = isText(contract.id) ? contract.id : stem;
  if (!KINDS.includes(contract.kind))
    return [
      'kind' in contract
        ? finding(
            id,
            'kind',
            `${contract.kind} is not a kind this check knows.`,
            `Kinds: ${KINDS.join(', ')}.`
          )
        : finding(id, 'kind', 'is missing.', `Kinds: ${KINDS.join(', ')}.`),
    ];
  return [
    ...keyFindings(id, undefined, contract.kind, contract),
    ...('version' in contract && !VERSIONS.includes(contract.version)
      ? [
          finding(
            id,
            'version',
            `${contract.version} is not a contract format version this check knows.`,
            `Known versions: ${VERSIONS.join(', ')}.`
          ),
        ]
      : []),
    ...Object.entries(contract).flatMap(([key, value]) =>
      textsAt(value, key).flatMap(([at, text]) =>
        !text.trim()
          ? [finding(id, key, `${at} is empty.`, 'Write the text, or remove the entry.')]
          : looksSecret(text)
            ? [
                finding(
                  id,
                  key,
                  `${at} looks like a URL or a credential.`,
                  'Name hosts bare (api.example.io) and programs by constant, never by address.'
                ),
              ]
            : []
      )
    ),
  ];
};

/** Step 3: id = file stem, unique. Returns the findings and the contracts that pass. */
const identity = (shaped) => {
  const byId = Map.groupBy(shaped, ({ contract }) => contract.id);
  const stemOk = ({ path: file, contract }) => path.basename(file, SUFFIX) === contract.id;
  return {
    findings: [
      ...shaped
        .filter((each) => !stemOk(each))
        .map(({ path: file, contract: { id } }) =>
          finding(
            id,
            'id',
            `differs from the file name ${file}.`,
            `Name the file ${id}${SUFFIX}, or write the id the file name says.`
          )
        ),
      ...[...byId]
        .filter(([, same]) => same.length > 1)
        .map(([id, same]) =>
          finding(
            id,
            'id',
            `is used by ${same.map((c) => c.path).join(', ')}.`,
            'Give each contract its own id.'
          )
        ),
    ],
    loaded: shaped.filter((each) => stemOk(each) && byId.get(each.contract.id).length === 1),
  };
};

/**
 * Backend calls whose network part the code does not type (research R5), by `file#symbol`,
 * with the chain they call. The list only shrinks: the fix is to give the parameter the
 * chain's network id type, and an entry that resolves on its own fails until it is deleted.
 */
export const NETWORK_OF = {
  'packages/shared/src/api/services/bitcoin.ts#fetchBitcoinAccountBalance': 'bitcoin',
  'packages/shared/src/api/services/bitcoin.ts#fetchBitcoinAccountRecentTransactions': 'bitcoin',
  'packages/shared/src/api/services/bitcoin.ts#fetchUtxos': 'bitcoin',
  'packages/shared/src/api/services/ethereum.ts#fetchEthereumAccountBalance': 'ethereum',
  'packages/shared/src/api/services/ethereum.ts#fetchEthereumAccountRecentTransactions': 'ethereum',
  'packages/shared/src/api/services/ethereum.ts#getSalmonApiTokenBalances': 'ethereum',
  'packages/shared/src/api/services/powerups.ts#getPowerupAvailability': 'solana',
  'packages/shared/src/api/services/solana-nft.ts#getSolanaNfts': 'solana',
  'packages/shared/src/api/services/solana.ts#fetchSolanaAccountBalance': 'solana',
  'packages/shared/src/api/services/staking.ts#getStakeAccounts': 'solana',
  'packages/shared/src/powerups/backend/api.ts#buildPowerup': 'solana',
  'packages/shared/src/powerups/swap/api.ts#buildSwap': 'solana',
};

/**
 * Units of the code (backend routes, Solana node methods, direct calls) that no contract covers
 * (research R10). A flow contract covers what it declares; a Powerup contract covers what it
 * declares only while no app code outside every Powerup reaches it too. The list is empty and stays
 * empty: a new unit no contract declares fails, and the fix is a contract that declares it; an entry
 * a contract covers fails until deleted. Ethereum's units are on NOT_OFFERED_NETWORK instead.
 */
export const UNCOVERED_FLOWS = [];

/**
 * Units of Ethereum code that no contract covers. The backend offers no Ethereum network, so no
 * flow contract will ever describe them; Linear DEV-228 decides whether that code is deleted. An
 * entry is accepted only when the check sees it is Ethereum's (NOT_OFFERED_CODE), and one the code
 * no longer calls fails until deleted.
 */
export const NOT_OFFERED_NETWORK = [
  'GET /v1/ethereum-{env}/account/{address}/balance',
  'GET /v1/ethereum-{env}/account/{address}/tokens',
  'GET /v1/ethereum-{env}/account/{address}/transactions',
  'GET /v1/ethereum-{env}/tokens/metadata',
  'direct api.ethplorer.io',
  'ethereum-node packages/shared/src/blockchain/ethereum/ethereum-account.ts#EthereumAccount.getConnection',
];

const API_CLIENT = 'packages/shared/src/api/client.ts';
/** The folder whose functions build addresses from literals the check may read (`config/bitcoin-relays.ts`). */
const CONFIG = 'packages/shared/src/config/';
/** The address helpers: a `fetch` to an address they build goes to the Salmon backend. */
const BACKEND_URL = ['getApiUrl', 'getStaticApiUrl', 'getAnalyticsUrl'].map(
  (name) => `packages/shared/src/api/config.ts#${name}`
);
/** `trackEvent` queues an event the analytics transport later posts (V04): it reaches that route. */
const ANALYTICS_SEND = {
  from: 'packages/shared/src/analytics/client.ts#trackEvent',
  to: 'packages/shared/src/analytics/transport.ts#createHttpTransport',
};
const NOT_PRODUCTION = /(^|\/)api\/test-backend\.ts$/;
const PACKAGES = { '@salmon/shared': 'packages/shared/src', '@salmon/ui': 'packages/ui/src' };
/** The `@/` alias of each app's tsconfig `paths`. */
const APP_ALIAS = { 'apps/extension/': 'apps/extension/src', 'apps/mobile/': 'apps/mobile' };
const CANDIDATES = ['.ts', '.tsx', '/index.ts', '/index.tsx', '.native.ts', '.native.tsx'];
const HTTP = {
  get: 'GET',
  post: 'POST',
  put: 'PUT',
  patch: 'PATCH',
  delete: 'DELETE',
  del: 'DELETE',
};
/** What `api/client.ts` exports that sends a request: the clients, axios, and the helpers' methods. */
const CLIENT = {
  apiClient: 'client',
  staticApiClient: 'client',
  axios: 'axios',
  get: 'GET',
  post: 'POST',
  put: 'PUT',
  patch: 'PATCH',
  del: 'DELETE',
};
const NETWORK_TYPES = {
  SolanaNetworkId: 'solana',
  BitcoinNetworkId: 'bitcoin',
  EthereumNetworkId: 'ethereum',
};
const NETWORK_ID = /^(solana|bitcoin|ethereum)-[a-z]+$/;
const SOLANA_LIBRARY = /^@(solana|solana-program|solana-name-service|onsol)\//;
const RPC_MAKERS = ['createSolanaRpc', 'solanaRpcFor'];
const RPC_TYPE = /^(SolanaRpc|Rpc<[\s\S]*>|ReturnType<\w+\['getRpc'\]>)$/;
const MODULE = '(module)';
/** A use that names a whole module: `import('x')`, `require('x')`. */
const IMPORT = 'import:';
const BACKEND = Symbol('backend address');
const isExported = (node) => Boolean(ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export);
const isDefault = (node) => Boolean(ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Default);
const unwrap = (node) =>
  node &&
  (ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isParenthesizedExpression(node) ||
    ts.isAwaitExpression(node))
    ? unwrap(node.expression)
    : node;
const fileOf = (node) => node.split('#')[0];
/** `fetch`, or a fallback that ends in it: `(x ?? fetch)`, `(x || fetch)`. */
const isFetch = (callee) => {
  const node = unwrap(callee);
  if (ts.isIdentifier(node)) return node.text === 'fetch';
  return (
    ts.isBinaryExpression(node) &&
    [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(
      node.operatorToken.kind
    ) &&
    (isFetch(node.left) || isFetch(node.right))
  );
};
/** Whether an identifier names a value here: not a declared name, a property name or a label. */
const isReference = (node) => {
  const { parent } = node;
  return !(
    (parent.name === node && !ts.isShorthandPropertyAssignment(parent)) ||
    parent.propertyName === node ||
    parent.label === node
  );
};

/** The value names a piece of code uses: `a`, `a.b` for a property of a name, `this.b`, `import:x`. Types, comments and declared names are not uses. */
const usesOf = (nodes) => {
  const out = new Set();
  const visit = (node) => {
    if (ts.isHeritageClause(node)) {
      if (node.token === ts.SyntaxKind.ExtendsKeyword)
        for (const type of node.types) visit(type.expression);
      return;
    }
    if (
      ts.isTypeNode(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isImportDeclaration(node)
    )
      return;
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      out.add(`${IMPORT}${node.arguments[0].text}`);
      return;
    }
    if (ts.isPropertyAccessExpression(node)) {
      const { expression, name } = node;
      if (expression.kind === ts.SyntaxKind.ThisKeyword) out.add(`this.${name.text}`);
      else if (ts.isIdentifier(expression)) out.add(`${expression.text}.${name.text}`);
      else visit(expression);
      return;
    }
    if (ts.isIdentifier(node)) {
      if (isReference(node)) out.add(node.text);
      return;
    }
    ts.forEachChild(node, visit);
  };
  nodes.forEach(visit);
  return out;
};

/** The names a declaration binds: `a`, or every name of `{ a, b: [c] }`. */
const boundNames = (name) =>
  ts.isIdentifier(name)
    ? [name.text]
    : name.elements.flatMap((element) => (element.name ? boundNames(element.name) : []));

/** The parameter or variable an identifier names, looking out from where it is used. */
const declarationOf = (identifier) => {
  const name = identifier.text;
  for (let scope = identifier.parent; scope; scope = scope.parent) {
    if (ts.isFunctionLike(scope)) {
      const parameter = scope.parameters.find(
        (p) => ts.isIdentifier(p.name) && p.name.text === name
      );
      if (parameter) return parameter;
    }
    if (ts.isBlock(scope) || ts.isSourceFile(scope))
      for (const statement of scope.statements)
        if (ts.isVariableStatement(statement))
          for (const declaration of statement.declarationList.declarations)
            if (ts.isIdentifier(declaration.name) && declaration.name.text === name)
              return declaration;
  }
  return undefined;
};

/** Whether an expression is a Solana RPC client: made by `solanaRpcFor`/`createSolanaRpc`, or a parameter typed as one. */
const isRpc = (expression, depth = 0) => {
  const node = unwrap(expression);
  if (!node || depth > 5) return false;
  if (ts.isCallExpression(node))
    return ts.isIdentifier(node.expression) && RPC_MAKERS.includes(node.expression.text);
  if (!ts.isIdentifier(node)) return false;
  const declaration = declarationOf(node);
  if (!declaration) return false;
  if (ts.isParameter(declaration))
    return Boolean(declaration.type && RPC_TYPE.test(declaration.type.getText()));
  return isRpc(declaration.initializer, depth + 1);
};

/** One file: its imports, exports and re-exports, and its top-level symbols with the code of each. */
const parseFile = (file, text) => {
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
  const info = {
    imports: new Map(),
    exports: new Map(),
    reexports: new Map(),
    stars: [],
    symbols: new Map([[MODULE, { nodes: [], sideImports: [] }]]),
  };
  const add = (name, nodes, extra = {}) => {
    const symbol = info.symbols.get(name) ?? { nodes: [] };
    symbol.nodes.push(...nodes);
    info.symbols.set(name, Object.assign(symbol, extra));
  };
  const exportAs = (node, name) => {
    if (isDefault(node)) info.exports.set('default', name);
    else if (isExported(node)) info.exports.set(name, name);
  };
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) {
      const spec = statement.moduleSpecifier.text;
      const clause = statement.importClause;
      if (!clause) info.symbols.get(MODULE).sideImports.push(spec);
      if (!clause || clause.isTypeOnly) continue;
      if (clause.name) info.imports.set(clause.name.text, { spec, name: 'default' });
      const bindings = clause.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings))
        info.imports.set(bindings.name.text, { spec, name: '*' });
      else
        for (const element of bindings?.elements ?? [])
          if (!element.isTypeOnly)
            info.imports.set(element.name.text, {
              spec,
              name: (element.propertyName ?? element.name).text,
            });
    } else if (ts.isExportDeclaration(statement)) {
      if (statement.isTypeOnly) continue;
      const spec = statement.moduleSpecifier?.text;
      const clause = statement.exportClause;
      if (!clause) info.stars.push(spec);
      else if (ts.isNamespaceExport(clause))
        info.reexports.set(clause.name.text, { spec, name: '*' });
      else
        for (const element of clause.elements) {
          if (element.isTypeOnly) continue;
          const name = (element.propertyName ?? element.name).text;
          if (spec) info.reexports.set(element.name.text, { spec, name });
          else info.exports.set(element.name.text, name);
        }
    } else if (ts.isExportAssignment(statement)) {
      if (ts.isIdentifier(statement.expression))
        info.exports.set('default', statement.expression.text);
      else {
        add('default', [statement.expression]);
        info.exports.set('default', 'default');
      }
    } else if (ts.isFunctionDeclaration(statement) || ts.isEnumDeclaration(statement)) {
      const name = statement.name?.text ?? 'default';
      add(name, [statement]);
      exportAs(statement, name);
    } else if (ts.isClassDeclaration(statement)) {
      const name = statement.name?.text ?? 'default';
      const members = statement.members.filter(
        (member) => member.name || ts.isConstructorDeclaration(member)
      );
      const memberName = (member) => (member.name ? member.name.getText(source) : 'constructor');
      const parent = statement.heritageClauses?.find(
        (clause) => clause.token === ts.SyntaxKind.ExtendsKeyword
      )?.types[0]?.expression;
      add(name, [...(statement.heritageClauses ?? [])], {
        members: members.map(memberName),
        parent: parent && ts.isIdentifier(parent) ? parent.text : undefined,
      });
      for (const member of members) add(`${name}.${memberName(member)}`, [member], { cls: name });
      exportAs(statement, name);
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        for (const name of boundNames(declaration.name)) {
          add(name, declaration.initializer ? [declaration.initializer] : [], {
            init: declaration.initializer,
          });
          exportAs(statement, name);
        }
      }
    } else if (
      !ts.isInterfaceDeclaration(statement) &&
      !ts.isTypeAliasDeclaration(statement) &&
      !ts.isModuleDeclaration(statement)
    ) {
      info.symbols.get(MODULE).nodes.push(statement);
    }
  }
  for (const symbol of info.symbols.values()) symbol.uses = usesOf(symbol.nodes);
  return info;
};

/**
 * Step 4: one parse of every production source (research R1–R7). Returns the module resolver,
 * the walk over `file#symbol` nodes, every backend, node and direct call keyed by the symbol
 * that makes it, and the NETWORK_OF and URL findings.
 */
export const codeModel = (root, networkOf = NETWORK_OF) => {
  const files = new Map(
    sources(root)
      .filter((file) => !NOT_PRODUCTION.test(file))
      .map((file) => [file, parseFile(file, readFileSync(path.join(root, file), 'utf8'))])
  );
  const resolved = new Map();
  const resolve = (from, spec) => {
    const dir = path.posix.dirname(from);
    const cacheKey = `${dir}\0${spec}`;
    if (resolved.has(cacheKey)) return resolved.get(cacheKey);
    const pkg = Object.keys(PACKAGES).find((name) => spec === name || spec.startsWith(`${name}/`));
    const app = Object.keys(APP_ALIAS).find((prefix) => from.startsWith(prefix));
    const base = spec.startsWith('.')
      ? path.posix.join(dir, spec)
      : pkg
        ? PACKAGES[pkg] + spec.slice(pkg.length)
        : spec.startsWith('@/') && app
          ? `${APP_ALIAS[app]}/${spec.slice(2)}`
          : null;
    const file =
      base === null
        ? null
        : ([...(/\.tsx?$/.test(base) ? [''] : []), ...CANDIDATES]
            .map((ending) => base + ending)
            .find((candidate) =>
              statSync(path.join(root, candidate), { throwIfNoEntry: false })?.isFile()
            ) ?? null);
    resolved.set(cacheKey, file);
    return file;
  };
  /** A file and the platform files that replace it on one app (`x.native.ts`, `x.web.ts`). */
  const withTwins = (file) => [
    file,
    ...['native', 'web']
      .map((platform) => file.replace(/(?<!\.(native|web))\.(tsx?)$/, `.${platform}.$2`))
      .filter((twin) => twin !== file && files.has(twin)),
  ];

  const symbolOf = (node) => {
    const [file, name] = node.split('#');
    return files.get(file)?.symbols.get(name);
  };
  const exportedNodes = (file, name, seen = new Set()) =>
    withTwins(file).flatMap((each) => exportedFrom(each, name, seen));
  const exportedFrom = (file, name, seen) => {
    const info = files.get(file);
    if (!info || seen.has(`${file}#${name}`)) return [];
    seen.add(`${file}#${name}`);
    const local = info.exports.get(name);
    if (local !== undefined) {
      if (info.symbols.has(local)) return [`${file}#${local}`];
      // An import re-exported as is (`export { axios }`): the export itself, when it leads nowhere.
      const found = targets(file, local);
      return found.length ? found : [`${file}#${local}`];
    }
    const re = info.reexports.get(name);
    if (re) {
      const to = resolve(file, re.spec);
      return !to ? [] : re.name === '*' ? allExports(to) : exportedNodes(to, re.name, seen);
    }
    for (const spec of info.stars) {
      const to = resolve(file, spec);
      const found = to ? exportedNodes(to, name, seen) : [];
      if (found.length) return found;
    }
    return [];
  };
  // ponytail: a namespace used whole (passed around, not `ns.x`) reaches every export of the
  // module it names; narrow it if a page ever lists far more than the code calls.
  const allExports = (file) =>
    withTwins(file).flatMap((each) => {
      const info = files.get(each);
      if (!info) return [];
      return [
        ...[...info.exports.keys(), ...info.reexports.keys()].flatMap((name) =>
          exportedNodes(each, name)
        ),
        ...info.stars.flatMap((spec) => {
          const to = resolve(each, spec);
          return to ? allExports(to) : [];
        }),
      ];
    });
  const memberOf = (file, cls, member, depth = 0) => {
    const info = files.get(file);
    if (info?.symbols.has(`${cls}.${member}`)) return [`${file}#${cls}.${member}`];
    const parent = info?.symbols.get(cls)?.parent;
    if (!parent || depth > 9) return [];
    return targets(file, parent).flatMap((node) => {
      const [to, name] = node.split('#');
      return memberOf(to, name, member, depth + 1);
    });
  };
  /** The nodes a use in `file` names: a local symbol, an import followed to its declaration, or a whole module. */
  const targets = (file, use, cls) => {
    const info = files.get(file);
    if (use.startsWith(IMPORT)) {
      const to = resolve(file, use.slice(IMPORT.length));
      return to ? [`${to}#${MODULE}`, ...allExports(to)] : [];
    }
    if (use.startsWith('this.')) return cls ? memberOf(file, cls, use.slice(5)) : [];
    const [head, prop] = use.split('.');
    if (info.symbols.has(head))
      return [info.symbols.has(`${head}.${prop}`) ? `${file}#${head}.${prop}` : `${file}#${head}`];
    const binding = info.imports.get(head);
    const to = binding && resolve(file, binding.spec);
    if (!to) return [];
    if (binding.name === '*') return prop ? exportedNodes(to, prop) : allExports(to);
    const nodes = exportedNodes(to, binding.name);
    return nodes.map((node) => (prop && symbolOf(`${node}.${prop}`) ? `${node}.${prop}` : node));
  };

  /** Every node reached from `starts` (`file#symbol`), never entering `blocked`; entering a file runs its module-level code and its platform twins'. */
  const walk = (starts, blocked) => {
    const seen = new Set();
    const stack = [...starts];
    while (stack.length) {
      const node = stack.pop();
      if (seen.has(node) || blocked?.has(node)) continue;
      seen.add(node);
      const [file] = node.split('#');
      const symbol = symbolOf(node);
      if (!symbol) continue;
      for (const each of withTwins(file)) stack.push(`${each}#${MODULE}`);
      for (const member of symbol.members ?? []) stack.push(`${node}.${member}`);
      for (const use of symbol.uses) stack.push(...targets(file, use, symbol.cls));
      for (const spec of symbol.sideImports ?? []) {
        const to = resolve(file, spec);
        if (to) stack.push(`${to}#${MODULE}`);
      }
    }
    return seen;
  };

  /** A constant's text pieces: `null` where the code computes a value, BACKEND where an address helper does. */
  const pieces = (file, expression, depth = 0) => {
    if (!expression || depth > 5) return [null];
    if (ts.isStringLiteralLike(expression)) return [expression.text];
    if (ts.isTemplateExpression(expression))
      return [
        expression.head.text,
        ...expression.templateSpans.flatMap((span) => [
          ...pieces(file, span.expression, depth + 1),
          span.literal.text,
        ]),
      ];
    if (ts.isCallExpression(expression) && ts.isIdentifier(expression.expression))
      return targets(file, expression.expression.text).some((node) => BACKEND_URL.includes(node))
        ? [BACKEND]
        : [null];
    if (!ts.isIdentifier(expression)) return [null];
    const declaration = declarationOf(expression);
    if (declaration && ts.isParameter(declaration)) return [null];
    if (declaration && declaration.parent.flags & ts.NodeFlags.Const)
      return pieces(file, declaration.initializer, depth + 1);
    const [node] = targets(file, expression.text);
    const init = node && symbolOf(node)?.init;
    return init ? pieces(fileOf(node), init, depth + 1) : [null];
  };

  /** The chain of a `${name}` network part: the parameter's network id type, or its literal default. */
  const chainOfParameter = (call, name) => {
    for (let scope = call.parent; scope; scope = scope.parent) {
      if (!ts.isFunctionLike(scope)) continue;
      const parameter = scope.parameters.find(
        (p) => ts.isIdentifier(p.name) && p.name.text === name
      );
      if (!parameter) continue;
      const { type, initializer } = parameter;
      if (type && ts.isTypeReferenceNode(type)) return NETWORK_TYPES[type.typeName.getText()];
      if (initializer && ts.isStringLiteralLike(initializer))
        return initializer.text.match(NETWORK_ID)?.[1];
      return undefined;
    }
    return undefined;
  };
  const paramName = (expression) =>
    ts.isIdentifier(expression)
      ? expression.text
      : ts.isPropertyAccessExpression(expression)
        ? expression.name.text
        : ts.isCallExpression(expression) && expression.arguments[0]
          ? paramName(expression.arguments[0])
          : 'param';

  const calls = [];
  const unresolved = new Set();
  const findings = [];
  const notLiteral = (at) =>
    findings.push(
      `backend call: ${at} passes a URL that is not a literal, or uses the API client other than .<verb>(path).\n  Call apiClient.<verb>('/v1/…') with the path as a literal or a template that starts with /, so the route can be read from the code.`
    );
  /** `<METHOD> <path>` of a backend call, or undefined (with a finding) when the code does not say. */
  const routeKey = (at, method, call, url) => {
    if (!url || (!ts.isStringLiteralLike(url) && !ts.isTemplateExpression(url)))
      return notLiteral(at);
    const segments = ts.isStringLiteralLike(url)
      ? [url.text]
      : [
          url.head.text,
          ...url.templateSpans.flatMap((span) => [
            `{${paramName(span.expression)}}`,
            span.literal.text,
          ]),
        ];
    const joined = segments.join('');
    if (!joined.startsWith('/')) return notLiteral(at);
    const parts = joined.split('?')[0].split('/');
    if (parts[1] === 'v1' && parts[2]) {
      const literal = parts[2].match(NETWORK_ID);
      const name = parts[2].match(/^\{(\w+)\}$/)?.[1];
      let chain = literal?.[1];
      if (name) chain = chainOfParameter(call, name);
      if (name && !chain) {
        unresolved.add(at);
        chain = networkOf[at];
        if (!chain) return undefined;
      }
      if (chain) parts[2] = `${chain}-{env}`;
    }
    return `${method} ${parts.join('/')}`;
  };
  /** The host an address starts with, read from its constant pieces, or undefined. */
  const hostOf = (file, url) => {
    const plain = pieces(file, url)
      .filter((piece) => piece !== '')
      .map((piece) => (isText(piece) ? piece : null));
    const unknown = plain.indexOf(null);
    const prefix = plain.slice(0, unknown < 0 ? plain.length : unknown).join('');
    const origin = prefix.match(/^https:\/\/([^/?#]+)([/?#]|$)/);
    return origin && (origin[2] || unknown < 0) ? origin[1] : undefined;
  };
  /** The hosts of every https:// literal a function in a config file reaches inside the config files. */
  const configHosts = (node) =>
    [...walk([node])]
      .filter((each) => each.startsWith(CONFIG))
      .flatMap((each) => {
        const found = [];
        const visit = (x) => {
          if (ts.isStringLiteralLike(x) || ts.isTemplateHead(x))
            found.push(x.text.match(/^https:\/\/([^/?#]+)/)?.[1]);
          ts.forEachChild(x, visit);
        };
        symbolOf(each)?.nodes.forEach(visit);
        return found.filter(Boolean);
      });
  /**
   * The hosts an address can have when no constant spells it at the call: a config function's
   * literals, followed through a `for…of` over it, an array taken apart from it, and the
   * parameter of a function whose every call in its file passes a readable address. Empty when
   * any of those cannot be read.
   */
  // ponytail: only config functions and same-file callers are followed; follow imports of the
  // calling function if a fetch helper ever moves to its own file.
  const hostsOf = (file, expression, depth = 0) => {
    const node = unwrap(expression);
    if (!node || depth > 5) return [];
    const host = hostOf(file, node);
    if (host) return [host];
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const [target] = targets(file, node.expression.text);
      return target?.startsWith(CONFIG) ? configHosts(target) : [];
    }
    if (!ts.isIdentifier(node)) return [];
    const name = node.text;
    for (let scope = node.parent; scope; scope = scope.parent) {
      if (
        ts.isForOfStatement(scope) &&
        ts.isVariableDeclarationList(scope.initializer) &&
        scope.initializer.declarations.some((d) => boundNames(d.name).includes(name))
      )
        return hostsOf(file, scope.expression, depth + 1);
      if (ts.isBlock(scope))
        for (const statement of scope.statements)
          if (ts.isVariableStatement(statement))
            for (const d of statement.declarationList.declarations)
              if (ts.isArrayBindingPattern(d.name) && boundNames(d.name).includes(name))
                return hostsOf(file, d.initializer, depth + 1);
      if (!ts.isFunctionLike(scope)) continue;
      const index = scope.parameters.findIndex(
        (p) => ts.isIdentifier(p.name) && p.name.text === name
      );
      if (index < 0) continue;
      const callee = scope.name?.text;
      const args = [];
      const visit = (x) => {
        if (ts.isCallExpression(x) && ts.isIdentifier(x.expression) && x.expression.text === callee)
          args.push(x.arguments[index]);
        ts.forEachChild(x, visit);
      };
      if (callee)
        for (const symbol of files.get(file).symbols.values()) symbol.nodes.forEach(visit);
      const each = args.map((arg) => hostsOf(file, arg, depth + 1));
      return each.length && each.every((hosts) => hosts.length) ? [...new Set(each.flat())] : [];
    }
    return [];
  };
  /** The keys of a request to an address the code builds: a backend route, its outside hosts, or the symbol when unreadable. */
  const addressKeys = (file, at, url, method) => {
    const text = pieces(file, url).filter((piece) => piece !== '');
    if (text[0] === BACKEND) {
      const route = text
        .slice(1)
        .map((piece) => (isText(piece) ? piece : '{param}'))
        .join('')
        .split('?')[0];
      if (route.startsWith('/')) return [`${method} ${route}`];
    }
    const hosts = [...new Set(hostsOf(file, url))].sort();
    return hosts.length ? hosts.map((host) => `direct ${host}`) : [`direct ${at}`];
  };
  /** The export of `api/client.ts` a use names, or undefined. */
  const clientName = (file, use) =>
    targets(file, use)
      .filter((node) => fileOf(node) === API_CLIENT)
      .map((node) => node.split('#')[1])
      .find((name) => name in CLIENT);

  for (const [file, info] of files)
    for (const [name, symbol] of info.symbols) {
      const at = `${file}#${name}`;
      const key = (value) => value && calls.push({ at, key: value });
      /** A use of the API client: only `.<verb>(path)` on a client, or a helper called with the path, is readable. */
      const clientUse = (ref, kind) => {
        const { parent } = ref;
        if (kind !== 'client' && kind !== 'axios') {
          if (ts.isCallExpression(parent) && parent.expression === ref)
            return key(routeKey(at, kind, parent, parent.arguments[0]));
          return notLiteral(at);
        }
        const verb =
          ts.isPropertyAccessExpression(parent) &&
          parent.expression === ref &&
          HTTP[parent.name.text];
        const call = verb && parent.parent;
        if (!verb || !ts.isCallExpression(call) || call.expression !== parent)
          return notLiteral(at);
        return kind === 'axios'
          ? addressKeys(file, at, call.arguments[0], verb).forEach(key)
          : key(routeKey(at, verb, call, call.arguments[0]));
      };
      const visit = (node) => {
        if (ts.isTypeNode(node)) return;
        if (ts.isIdentifier(node) && file !== API_CLIENT && isReference(node)) {
          const binding = info.imports.get(node.text);
          const ns =
            binding?.name === '*' &&
            ts.isPropertyAccessExpression(node.parent) &&
            node.parent.expression === node
              ? node.parent
              : undefined;
          if (binding && (ns || binding.name in CLIENT)) {
            const client = clientName(file, ns ? `${node.text}.${ns.name.text}` : node.text);
            if (client) clientUse(ns ?? node, CLIENT[client]);
          }
        }
        if (
          ts.isNewExpression(node) &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === 'JsonRpcProvider'
        )
          key(`ethereum-node ${at}`);
        if (ts.isCallExpression(node)) {
          const callee = node.expression;
          const [url, init] = node.arguments;
          const binding = ts.isIdentifier(callee) && info.imports.get(callee.text);
          if (ts.isPropertyAccessExpression(callee) && isRpc(callee.expression))
            key(`solana-node ${callee.name.text}`);
          else if (
            ts.isPropertyAccessExpression(callee) &&
            ['send', 'subscribe'].includes(callee.name.text) &&
            ts.isCallExpression(callee.expression) &&
            ts.isPropertyAccessExpression(callee.expression.expression)
          )
            key(`solana-node ${callee.expression.expression.name.text}`);
          else if (
            binding &&
            SOLANA_LIBRARY.test(binding.spec) &&
            node.arguments.some((argument) => /rpc/i.test(paramName(argument)) || isRpc(argument))
          )
            key(`solana-node ${binding.name}`);
          else if (isFetch(callee)) {
            const method =
              init && ts.isObjectLiteralExpression(init)
                ? init.properties.find((p) => p.name?.getText() === 'method')?.initializer
                : undefined;
            addressKeys(
              file,
              at,
              url,
              method && ts.isStringLiteralLike(method) ? method.text.toUpperCase() : 'GET'
            ).forEach(key);
          }
        }
        ts.forEachChild(node, visit);
      };
      symbol.nodes.forEach(visit);
    }
  calls.push(
    ...calls
      .filter((call) => call.at === ANALYTICS_SEND.to)
      .map((call) => ({ at: ANALYTICS_SEND.from, key: call.key }))
  );

  findings.push(
    ...againstList(
      [...unresolved].sort(),
      Object.keys(networkOf),
      'network part',
      "Type the parameter SolanaNetworkId, BitcoinNetworkId or EthereumNetworkId. Adding it to NETWORK_OF needs the owner's agreement.",
      'scripts/check-contracts.mjs'
    )
  );
  return { files, resolve, walk, calls, findings, symbolOf, targets };
};

const REGISTRY = 'packages/shared/src/powerups/registry.ts';
const STORAGE_TYPES = 'packages/shared/src/storage/types.ts';
const MAIN_LOCALE = 'packages/shared/src/locales/en/translation.json';
/** The files where each app picks the component it mounts for a Powerup id. */
export const MOUNTS = [
  'apps/mobile/src/powerups/index.ts',
  'apps/extension/src/pages/home/powerup-bodies.tsx',
];
const ROUTE = /^[A-Z]+ \//;
/** The party of a request whose address the code receives at run time (a merchant's server named by a QR code). */
const RUNTIME = 'host-chosen-at-runtime';
/** A hook (`useX`) or a component (`PascalCase`): what makes an importer a screen; a constant does not. */
const SCREEN_SYMBOL = /^(use[A-Z]|[A-Z][a-z])/;

/** The registry's manifests, read with the parser: `MANIFESTS` in registry.ts, each followed to its object; undefined when it is not a literal list of names. */
const readManifests = (model) => {
  const list = unwrap(model.symbolOf(`${REGISTRY}#MANIFESTS`)?.init);
  if (!list || !ts.isArrayLiteralExpression(list) || !list.elements.every(ts.isIdentifier))
    return undefined;
  return list.elements
    .flatMap((element) => model.targets(REGISTRY, element.text))
    .map((node) => {
      const object = unwrap(model.symbolOf(node)?.init);
      const value = (key) =>
        unwrap(
          object?.properties?.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === key)
            ?.initializer
        );
      const texts = (key) =>
        value(key)
          ?.elements?.filter(ts.isStringLiteralLike)
          .map((e) => e.text) ?? [];
      // A program is shown by the constant that holds it; an address written inline is never copied.
      const programs = (value('programs')?.elements ?? []).map((e) =>
        ts.isIdentifier(e) || ts.isPropertyAccessExpression(e) ? e.getText() : 'an inline address'
      );
      const file = fileOf(node);
      return {
        file,
        binding: node.split('#')[1],
        dir: path.posix.dirname(file),
        id: value('id')?.text,
        locales: value('locales')?.text,
        networks: texts('networks'),
        endpoints: texts('endpoints'),
        permissions: texts('permissions'),
        requires: texts('requires'),
        programs,
      };
    });
};

/** Each file outside a Powerup's folder that imports one of its hooks or components: its screens (R8). */
const screensOf = (model, dir) =>
  [...model.files]
    .filter(([file]) => !file.startsWith(`${dir}/`))
    .filter(([file, info]) =>
      [...info.imports.keys()].some((local) =>
        model
          .targets(file, local)
          .some((node) => node.startsWith(`${dir}/`) && SCREEN_SYMBOL.test(node.split('#')[1]))
      )
    )
    .map(([file]) => file);

/** What each app mounts for the Powerup `id`: the names used by every `if (id === '<id>' …)` branch of MOUNTS. */
const mountedFor = (model, id) =>
  MOUNTS.flatMap((file) =>
    [...(model.files.get(file)?.symbols.values() ?? [])].flatMap(({ nodes }) => {
      const found = [];
      const visit = (node) => {
        if (
          ts.isIfStatement(node) &&
          node.expression.getText().match(/\bid === '([\w-]+)'/)?.[1] === id
        )
          for (const use of usesOf([node.expression, node.thenStatement]))
            found.push(...model.targets(file, use));
        ts.forEachChild(node, visit);
      };
      nodes.forEach(visit);
      return found;
    })
  );

const symbolsOf = (model, file) =>
  [...(model.files.get(file)?.symbols.keys() ?? [])].map((name) => `${file}#${name}`);

const readJson = (root, file) => {
  try {
    return JSON.parse(readFileSync(path.join(root, file), 'utf8'));
  } catch {
    return undefined;
  }
};
const valueAt = (object, segments) =>
  segments.reduce((value, segment) => (isMapping(value) ? value[segment] : undefined), object);

/** Hand-offs (step 6): `from` and `at` are declared, and `via` imports `at` or its class (or, in `at`'s own file, names it). */
const handoffFindings = (model, id, handoffs, field = 'handoffs') =>
  handoffs.flatMap(({ from, at, via }) => {
    const missing = [from, at].find((node) => !model.symbolOf(node));
    if (missing)
      return [
        finding(
          id,
          field,
          `${missing} is not declared in that file.`,
          'Name a top-level symbol or Class.member the file declares.'
        ),
      ];
    const { cls } = model.symbolOf(at);
    const named = [at, ...(cls ? [`${fileOf(at)}#${cls}`] : [])];
    const info = model.files.get(via);
    const links =
      info &&
      ([...info.imports.keys()].some((local) =>
        model.targets(via, local).some((node) => named.includes(node))
      ) ||
        (via === fileOf(at) &&
          [...info.symbols].some(
            ([name, symbol]) =>
              !named.includes(`${via}#${name}`) && symbol.uses.has(at.split('#')[1])
          )));
    return links
      ? []
      : [
          finding(
            id,
            field,
            `${via} does not import ${at}${cls ? ` nor its class ${cls}` : ''}.`,
            'Name the file that imports it and wires it in at run time, or remove the hand-off.'
          ),
        ];
  });

/** The walk from `starts`, plus each hand-off's `at` once the walk reaches its `from`; `idle` are the hand-offs never reached. */
const walkWithHandoffs = (model, starts, handoffs) => {
  let active = [];
  let reached = model.walk(starts);
  for (;;) {
    const next = handoffs.filter((h) => reached.has(h.from));
    if (next.length === active.length) break;
    active = next;
    reached = model.walk([...starts, ...active.map(({ at }) => at)]);
  }
  return { reached, idle: handoffs.filter((h) => !active.includes(h)) };
};

/** Where a flow that shows a failure on a device lives: Maestro for the mobile app, Playwright for the extension. */
const DEVICE_SUITES = ['apps/mobile/.maestro/flows/', 'apps/extension/.playwright/tests/'];

/** Failure rows a device flow shows, of all: the number the ratchet in the CLI holds. */
export const deviceCoverage = (root) => {
  const rows = loadContracts(root).flatMap(({ contract }) => contract?.onFailure ?? []);
  return { seen: rows.filter((row) => row.seenBy?.length).length, total: rows.length };
};

/** Step 5 for both kinds: storage keys, copy keys, `networkNode.at` and the flows of `seenBy` exist. */
const referenceFindings = (
  { root, model, storageKeys, mainLocale, powerupLocales },
  contract,
  say
) => {
  for (const file of contract.onFailure.flatMap((failure) => failure.seenBy ?? [])) {
    const fix = `Name a flow under ${DEVICE_SUITES.join(' or ')} whose text names the contract's id.`;
    if (!DEVICE_SUITES.some((suite) => file.startsWith(suite)))
      say('onFailure', `${file} is not a flow of the device suites.`, fix);
    else if (!existsSync(path.join(root, file))) say('onFailure', `${file} does not exist.`, fix);
    else if (!readFileSync(path.join(root, file), 'utf8').includes(contract.id))
      say('onFailure', `${file} does not name the contract ${contract.id}.`, fix);
  }
  for (const { key } of contract.storage)
    if (!storageKeys.includes(key))
      say(
        'storage',
        `${key} is not a key of STORAGE_KEYS.`,
        `Use a member name of STORAGE_KEYS in ${STORAGE_TYPES}.`
      );
  for (const key of contract.onFailure.flatMap((failure) => failure.copy ?? [])) {
    const [first, ...rest] = key.split('.');
    const found = [valueAt(mainLocale, key.split('.')), valueAt(powerupLocales[first], rest)];
    if (!found.some(isText))
      say(
        'onFailure',
        found.some(isMapping)
          ? `${key} is not a text: it names a group of keys.`
          : `${key} is not in the main locale nor in the Powerup's locales/en.json.`,
        `Write the key of one text in ${MAIN_LOCALE}, or in powerups/<namespace>/locales/en.json after its namespace.`
      );
  }
  const { at } = contract.networkNode === 'none' ? {} : contract.networkNode;
  if (at && !model.symbolOf(at))
    say(
      'networkNode',
      `${at} is not declared in that file.`,
      'Name a top-level symbol or Class.member the file declares.'
    );
};

/**
 * Step 7 for both kinds: the routes, node reads and parties the reached code calls equal the
 * contract's, both ways; for a Powerup, its direct origins equal the manifest's `endpoints`.
 * Returns the unit keys the reached code calls.
 */
const reachFindings = (model, contract, reached, say, endpoints) => {
  const node = contract.networkNode === 'none' ? { reads: [] } : contract.networkNode;
  const calls = model.calls.filter((call) => reached.has(call.at));
  const firstFile = (key) =>
    calls
      .filter((call) => call.key === key)
      .map((call) => fileOf(call.at))
      .sort()[0];
  const keys = (pattern) => [...new Set(calls.map((c) => c.key).filter((k) => pattern.test(k)))];
  const routes = keys(ROUTE);
  const reads = keys(/^solana-node /).map((key) => key.slice('solana-node '.length));
  const direct = keys(/^direct /).map((key) => key.slice('direct '.length));
  const hosts = direct.filter((target) => !target.includes('#'));

  const bothWays = (field, found, declared, omitted, stale) => {
    for (const item of found.filter((x) => !declared.includes(x)).sort())
      say(field, ...omitted(item));
    for (const item of declared.filter((x) => !found.includes(x)).sort())
      say(field, ...stale(item));
  };
  const noLonger = (item) => [
    `${item} is declared and the code no longer reaches it.`,
    'Remove it from the contract, or restore the call.',
  ];
  bothWays(
    'backendRoutes',
    routes,
    contract.backendRoutes,
    (route) => [
      `the code calls ${route} in ${firstFile(route)} and the contract omits it.`,
      'Declare the route or remove the call.',
    ],
    noLonger
  );
  bothWays(
    'networkNode',
    reads,
    node.reads,
    (read) => [
      `the code reads ${read} from the Solana node in ${firstFile(`solana-node ${read}`)} and the contract omits it.`,
      'Declare the read in networkNode.reads or remove the call.',
    ],
    noLonger
  );
  const unreadable = direct.filter((t) => t.includes('#'));
  const chosenAt = endpoints ? [] : runtimeEntries(contract).map(({ at }) => at);
  for (const target of unreadable.filter((t) => !chosenAt.includes(t)))
    say(
      endpoints ? 'endpoints' : 'leavesDevice',
      `${target} fetches an address the code does not spell out.`,
      `Write the origin as a constant https:// string, or build it with the API address helpers, so the check can read it.${
        endpoints
          ? ''
          : ` When the address is chosen at run time, add an entry with to: ${RUNTIME}, at: ${target} and chosenBy.`
      }`
    );
  for (const { to, at, chosenBy } of contract.leavesDevice) {
    if (to !== RUNTIME) {
      if (at !== undefined || chosenBy !== undefined)
        say(
          'leavesDevice',
          `at and chosenBy belong only to to: ${RUNTIME}.`,
          `Remove them from the ${to} entry.`
        );
      continue;
    }
    if (endpoints) {
      say(
        'leavesDevice',
        `${RUNTIME} is for flows: a Powerup's origins are its manifest's endpoints.`,
        "Write the origin in the manifest's endpoints and declare to: host:<hostname>."
      );
      continue;
    }
    if (chosenBy === undefined)
      say(
        'leavesDevice',
        `to: ${RUNTIME} needs chosenBy: who chooses the address.`,
        'Write who chooses it, in plain words (the QR code or link the user scanned).'
      );
    if (at === undefined) {
      say(
        'leavesDevice',
        `to: ${RUNTIME} needs at: the function that makes the request.`,
        'Write at: <file>#<symbol> of the function that calls fetch.'
      );
      continue;
    }
    if (!model.symbolOf(at))
      say(
        'leavesDevice',
        `${at} is not declared in that file.`,
        'Name a top-level symbol or Class.member the file declares.'
      );
    else if (!reached.has(at))
      say(
        'leavesDevice',
        `${at} is declared as ${RUNTIME} and the code does not reach it.`,
        'Remove the entry, or name the function the code reaches.'
      );
    else if (!unreadable.includes(at)) {
      const read = keys(/^direct [^#]+$/)
        .filter((key) => calls.some((call) => call.at === at && call.key === key))
        .map((key) => key.slice('direct '.length));
      say(
        'leavesDevice',
        read.length
          ? `${at} fetches an address the check reads (${read.join(', ')}).`
          : `${at} makes no request to an address the check cannot read.`,
        read.length
          ? `Declare to: host:${read[0]} instead.`
          : 'Name the function that calls fetch with the address chosen at run time, or remove the entry.'
      );
    }
  }
  if (endpoints)
    bothWays(
      'endpoints',
      hosts.map((host) => `https://${host}`),
      endpoints,
      (endpoint) => [
        `the code calls ${endpoint.slice(8)} in ${firstFile(`direct ${endpoint.slice(8)}`)} and the manifest's endpoints omit ${endpoint}.`,
        'Add it to endpoints in manifest.ts, or remove the call.',
      ],
      (endpoint) => [
        `${endpoint} is in the manifest's endpoints and the code no longer reaches it.`,
        'Remove it from manifest.ts, or restore the call.',
      ]
    );
  bothWays(
    'leavesDevice',
    [
      ...(routes.length ? ['salmon-backend'] : []),
      ...(reads.length ? ['solana-node'] : []),
      ...(keys(/^ethereum-node /).length ? ['ethereum-node'] : []),
      ...hosts.map((host) => `host:${host}`),
    ],
    [...new Set(contract.leavesDevice.map(({ to }) => to))].filter((to) => to !== RUNTIME),
    (party) => [
      `the code reaches ${party} and no entry says what goes to it.`,
      `Add an entry: what leaves the device, and to: ${party}.`,
    ],
    (party) => [
      `${party} is declared and the code does not reach it.`,
      'Remove the entry, or name the party the code reaches.',
    ]
  );
  return [...new Set(calls.map((call) => call.key))];
};

/**
 * Steps 3, 5, 6 and 7 for Powerup contracts: identity against the registry, references,
 * hand-offs, and reach both ways (routes, node reads, parties, endpoints, programs).
 */
const powerupFindings = (ctx, manifests, all, loaded) => {
  const { model } = ctx;
  if (!manifests)
    return [
      `registry: MANIFESTS in ${REGISTRY} is not a literal list of manifest names, so no Powerup can be judged.\n  Write it as [aManifest, bManifest, …], each a manifest imported by name.`,
    ];
  const out = manifests
    .filter((m) => !all.some((c) => c.path === `${m.dir}/${m.id}${SUFFIX}`))
    .map((m) =>
      finding(
        m.id,
        'manifest',
        `${m.file} has no contract beside it.`,
        `Add ${m.id}${SUFFIX} beside the manifest.`
      )
    );
  for (const { path: file, contract } of loaded) {
    const { id } = contract;
    const dir = path.posix.dirname(file);
    const m = manifests.find((each) => each.dir === dir && each.id === id);
    if (!m || path.posix.basename(dir) !== id) {
      out.push(
        finding(
          id,
          'id',
          `no manifest in the registry has the id ${id} in ${dir}.`,
          'A Powerup contract sits beside the manifest.ts that MANIFESTS in registry.ts lists, in the folder named by its id.'
        )
      );
      continue;
    }
    const say = (field, what, fix) => out.push(finding(id, field, what, fix));
    const handoffs = contract.handoffs ?? [];
    const node = contract.networkNode === 'none' ? { reads: [] } : contract.networkNode;

    // Step 5: references.
    const chains = new Set(m.networks.map((network) => network.split('-')[0]));
    for (const route of contract.backendRoutes) {
      const chain = route.match(/^[A-Z]+ \/v1\/(\w+)-\{env\}\//)?.[1];
      if (chain && !chains.has(chain))
        say(
          'backendRoutes',
          `${route} calls a chain the Powerup does not run on: ${chain} is not a network of the manifest.`,
          'Remove the route, or add the network to the manifest.'
        );
    }
    referenceFindings(ctx, contract, say);

    // Step 6: hand-offs.
    const handoffErrors = handoffFindings(model, id, handoffs);
    out.push(...handoffErrors);
    if (handoffErrors.length) continue;

    // Step 7: reach, both ways. A hand-off starts the walk once the walk reaches its caller.
    const screens = screensOf(model, dir);
    const code = [
      ...[...model.files.keys()]
        .filter((f) => f.startsWith(`${dir}/`))
        .concat(screens)
        .flatMap((f) => symbolsOf(model, f)),
      ...mountedFor(model, id),
    ];
    for (const each of code) ctx.powerupCode.add(each);
    const starts = [...code, ...(node.at ? [node.at] : [])];
    ctx.views.push({ file, contract, manifest: m, starts, screens });
    const { reached, idle } = walkWithHandoffs(model, starts, handoffs);
    for (const { from, at } of idle)
      say(
        'handoffs',
        `the Powerup no longer reaches ${from}, so nothing hands it ${at}.`,
        'Remove the hand-off and what the contract declares only through it, or restore the call.'
      );
    for (const key of reachFindings(model, contract, reached, say, m.endpoints))
      if (declares(contract, key)) ctx.powerupUnits.add(key);

    // Programs: the manifest's list is what the signature request checks against.
    const folderNodes = [...reached].filter((n) => n.startsWith(`${dir}/`));
    if (m.programs.length) {
      const passes = folderNodes.some((n) =>
        model.symbolOf(n)?.nodes.some(function has(x) {
          return (
            (ts.isPropertyAssignment(x) &&
              x.name.getText() === 'allowedPrograms' &&
              ts.isPropertyAccessExpression(x.initializer) &&
              x.initializer.name.text === 'programs' &&
              model.files.get(fileOf(n)).imports.get(x.initializer.expression.getText())?.spec ===
                './manifest') ||
            Boolean(ts.forEachChild(x, has))
          );
        })
      );
      if (!passes)
        say(
          'programs',
          `the manifest lists programs and no file of the Powerup passes allowedPrograms: ${m.binding}.programs.`,
          "Pass the manifest's programs to the signature request, so the transaction is checked against them."
        );
    } else {
      const signer = folderNodes.find((n) => model.symbolOf(n)?.uses.has('useRequestSignature'));
      if (signer)
        say(
          'programs',
          `the manifest lists no program and ${fileOf(signer)} asks for a signature (useRequestSignature).`,
          "List every program the transaction invokes in the manifest's programs."
        );
    }
  }
  return out;
};

const PAGES = 'apps/extension/src/pages/home/pages.ts';
const NETWORK_IDS = 'packages/shared/src/types/blockchain.ts';
const MOBILE_APP = 'apps/mobile/app/';
const CHAINS = [...new Set(Object.values(NETWORK_TYPES))];
/** The chain of a call that belongs to no network: it starts in a provider every app mounts. */
const APP_CHAIN = 'app';
const isAppWide = (contract) => (contract.chains ?? []).some(({ name }) => name === APP_CHAIN);

/** The string members of the union types `names` declares in `file`: `type A = 'x' | 'y'`. */
const unionMembers = (root, file, names) =>
  ts
    .createSourceFile(
      file,
      existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), 'utf8') : '',
      ts.ScriptTarget.Latest,
      true
    )
    .statements.filter((s) => ts.isTypeAliasDeclaration(s) && names.includes(s.name.text))
    .flatMap((s) => (ts.isUnionTypeNode(s.type) ? s.type.types : [s.type]))
    .flatMap((t) =>
      ts.isLiteralTypeNode(t) && ts.isStringLiteral(t.literal) ? [t.literal.text] : []
    );

/** The Expo Router path of a screen file: groups `(…)` removed, a last `index` dropped. */
const expoRoute = (file) => {
  const segments = file
    .slice(MOBILE_APP.length)
    .replace(/\.tsx?$/, '')
    .split('/')
    .filter((segment) => !/^\(.*\)$/.test(segment));
  if (segments.at(-1) === 'index') segments.pop();
  return `/${segments.join('/')}`;
};

/**
 * Steps 5, 6 and 7 for flow contracts: networks, steps and their links, placement, entries,
 * hand-offs, and reach both ways from the steps and `networkNode.at`. Returns the findings and
 * the units the flows cover: each unit their code reaches and their contracts declare.
 */
const flowFindings = (ctx, flows) => {
  const { root, model } = ctx;
  const out = [];
  const covered = new Set();
  const pages = unionMembers(root, PAGES, ['PageView']);
  const networkIds = unionMembers(root, NETWORK_IDS, Object.keys(NETWORK_TYPES));
  for (const { path: file, contract } of flows) {
    const { id } = contract;
    const say = (field, what, fix) => out.push(finding(id, field, what, fix));
    referenceFindings(ctx, contract, say);

    // Networks: wallet ids, at least one per chain, each on a chain of the flow; an app-wide flow has none.
    const names = contract.chains.map(({ name }) => name);
    const appWide = names.includes(APP_CHAIN);
    for (const name of names.filter((n) => !CHAINS.includes(n) && n !== APP_CHAIN))
      say(
        'chains',
        `${name} is not a chain the wallet knows.`,
        `Chains: ${CHAINS.join(', ')}, or ${APP_CHAIN} for a call that belongs to no network.`
      );
    if (appWide && names.some((n) => n !== APP_CHAIN))
      say(
        'chains',
        `${APP_CHAIN} shares the contract with a network chain.`,
        `Give the app-wide calls their own contract: a screen never reaches a provider that wraps it.`
      );
    if (appWide && contract.networks.length)
      say(
        'networks',
        'an app-wide flow belongs to no network.',
        'Write networks: [] (the page shows every network).'
      );
    else if (!appWide && !contract.networks.length)
      say('networks', 'is empty.', 'List every network the flow serves.');
    for (const network of contract.networks)
      if (!networkIds.includes(network))
        say(
          'networks',
          `${network} is not a network id of the wallet.`,
          `Network ids: ${networkIds.join(', ')}.`
        );
      else if (!names.includes(network.split('-')[0]))
        say(
          'networks',
          `${network} is on no chain of the flow.`,
          'Remove it, or add the chain that serves it.'
        );
    for (const name of names.filter(
      (n) => CHAINS.includes(n) && !contract.networks.some((each) => each.startsWith(`${n}-`))
    ))
      say('networks', `the chain ${name} has no network.`, `List the ${name} networks it serves.`);

    // Steps: each declared; the links are judged only once every step exists.
    if (!contract.chains.length || contract.chains.some(({ steps }) => !steps.length)) {
      say('chains', 'a chain has no step.', 'List each chain with its steps, first module first.');
      continue;
    }
    const steps = contract.chains.flatMap(({ steps: each }) => each.map(({ at }) => at));
    const undeclared = [...new Set(steps.filter((at) => !model.symbolOf(at)))];
    for (const at of undeclared)
      say(
        'chains',
        `${at} is not declared in that file.`,
        'Name a top-level symbol or Class.member the file declares, not a re-export.'
      );
    if (undeclared.length) continue;

    const first = steps[0];
    const home = path.posix.dirname(fileOf(first));
    if (path.posix.dirname(file) !== home)
      say(
        'chains',
        `the contract is placed in ${path.posix.dirname(file)}; it belongs in ${home}, beside its first step ${first}.`,
        `Move ${id}${SUFFIX} to ${home}.`
      );
    for (const { steps: chain } of contract.chains)
      chain.slice(1).forEach(({ at, handoff }, i) => {
        const from = chain[i].at;
        if (handoff)
          out.push(...handoffFindings(model, id, [{ from, at, via: handoff.via }], 'chains'));
        else if (!model.walk([from]).has(at))
          say(
            'chains',
            `${from} does not reach ${at}: no import carries the link.`,
            'Name the step it calls, or add handoff: { via: <the file that wires it in> } when the link is made at run time.'
          );
      });

    // Entries: the mobile route is its file's, the extension page a PageView, and each screen reaches the first step of every chain.
    const firsts = [...new Set(contract.chains.map(({ steps: each }) => each[0].at))];
    const fromScreen = (screen) => model.walk(symbolsOf(model, screen));
    const { mobile, extension } = contract.entries;
    if (appWide && (mobile || extension))
      say(
        'entries',
        'an app-wide flow names no screen: it starts where its provider is mounted.',
        'Write entries: {} and name the files that mount the provider in alsoFrom.'
      );
    else if (appWide && !contract.alsoFrom?.length)
      say(
        'alsoFrom',
        'names no file that mounts the provider.',
        "Name each app's file that mounts the first step (AppProviders.tsx)."
      );
    else if (!appWide && !mobile && !extension)
      say('entries', 'names no screen.', 'Write entries.mobile, entries.extension, or both.');
    if (mobile && !mobile.file.startsWith(MOBILE_APP))
      say(
        'entries',
        `${mobile.file} is not under ${MOBILE_APP}.`,
        'A mobile entry is the Expo Router screen file that starts the flow.'
      );
    else if (mobile && mobile.route !== expoRoute(mobile.file))
      say(
        'entries',
        `${mobile.route} is not the route of ${mobile.file}.`,
        `Write ${expoRoute(mobile.file)}.`
      );
    if (extension?.page !== undefined && !pages.includes(extension.page))
      say(
        'entries',
        `${extension.page} is not a member of PageView in ${PAGES}.`,
        `Pages: ${pages.join(', ')}.`
      );
    for (const screen of [mobile?.file, extension?.file].filter(Boolean)) {
      if (!model.files.has(screen)) {
        say('entries', `${screen} does not exist.`, 'Name the screen file that starts the flow.');
        continue;
      }
      const reached = fromScreen(screen);
      for (const at of firsts.filter((each) => !reached.has(each)))
        say(
          'entries',
          `${screen} does not reach ${at}.`,
          'Name the screen that starts the flow, or the first step it calls.'
        );
    }
    for (const screen of contract.alsoFrom ?? [])
      if (!model.files.has(screen))
        say('alsoFrom', `${screen} does not exist.`, 'Name a screen file that starts the flow.');
      else if (!firsts.some((at) => fromScreen(screen).has(at)))
        say(
          'alsoFrom',
          `${screen} reaches no first step.`,
          'Name a screen that starts the flow, or remove it.'
        );

    // Hand-offs and reach, from every step and networkNode.at.
    const handoffs = contract.handoffs ?? [];
    const handoffErrors = handoffFindings(model, id, handoffs);
    out.push(...handoffErrors);
    if (handoffErrors.length) continue;
    const node = contract.networkNode === 'none' ? { reads: [] } : contract.networkNode;
    const { reached, idle } = walkWithHandoffs(
      model,
      [...steps, ...(node.at ? [node.at] : [])],
      handoffs
    );
    ctx.views.push({ file, contract });
    for (const { from, at } of idle)
      say(
        'handoffs',
        `the flow no longer reaches ${from}, so nothing hands it ${at}.`,
        'Remove the hand-off and what the contract declares only through it, or restore the call.'
      );
    for (const key of reachFindings(model, contract, reached, say))
      if (declares(contract, key)) covered.add(key);
  }
  return { findings: out, covered };
};

/** The leavesDevice entries of a server chosen at run time. */
const runtimeEntries = (contract) => contract.leavesDevice.filter(({ to }) => to === RUNTIME);

/** Whether a contract declares the unit `key`: its route, its node read, its host, a flow's server chosen at run time, or the Ethereum node. */
const declares = (contract, key) => {
  const node = contract.networkNode === 'none' ? { reads: [] } : contract.networkNode;
  const parties = new Set(contract.leavesDevice.map(({ to }) => to));
  return (
    contract.backendRoutes.includes(key) ||
    node.reads.includes(key.replace(/^solana-node /, '')) ||
    parties.has(key.replace(/^direct /, 'host:')) ||
    (contract.kind === 'flow' &&
      runtimeEntries(contract).some(({ at }) => key === `direct ${at}`)) ||
    (key.startsWith('ethereum-node ') && parties.has('ethereum-node'))
  );
};

/**
 * The units the apps reach without entering a Powerup's code: the walk from every symbol under
 * `apps/` that is no Powerup's, never entering a Powerup's folder, screens or mounted components.
 * A unit a Powerup declares stays uncovered while this walk reaches it, so a Powerup never hides
 * a core screen's use of the same route.
 */
// ponytail: every app symbol is a root, so a component only a Powerup uses counts as core
// (keeps a unit listed, never hides one); narrow the roots to the apps' entry files if that bites.
const coreUnits = ({ model, powerupCode }) => {
  const roots = [...model.files.keys()]
    .filter((file) => file.startsWith('apps/'))
    .flatMap((file) => symbolsOf(model, file))
    .filter((node) => !powerupCode.has(node));
  const reached = model.walk(roots, powerupCode);
  return new Set(model.calls.filter((call) => reached.has(call.at)).map((call) => call.key));
};

/** The files of a network the backend does not offer (Ethereum; Linear DEV-228 decides whether the code is deleted). */
const NOT_OFFERED_CODE = [
  'packages/shared/src/blockchain/ethereum/',
  'packages/shared/src/api/services/ethereum.ts',
];
/** A unit of that network: its route names `ethereum-{env}`, or every call of it is in those files. */
const isNotOffered = (key, files) =>
  /^[A-Z]+ \/v1\/ethereum-\{env\}\//.test(key) ||
  (files.length > 0 &&
    files.every((file) => NOT_OFFERED_CODE.some((code) => file.startsWith(code))));

/**
 * Step 8: every unit the code calls that no contract covers is on exactly one list: Ethereum's on
 * NOT_OFFERED_NETWORK, the rest on UNCOVERED_FLOWS; both are compared both ways.
 */
const listFindings = (ctx, flows, uncoveredList, notOfferedList) => {
  const { model, powerupUnits } = ctx;
  const core = coreUnits(ctx);
  const filesOf = Map.groupBy(model.calls, ({ key }) => key);
  const open = [...filesOf.keys()]
    .filter((key) => !flows.covered.has(key) && !(powerupUnits.has(key) && !core.has(key)))
    .sort();
  const offCode = (key) =>
    isNotOffered(
      key,
      (filesOf.get(key) ?? []).map(({ at }) => fileOf(at))
    );
  const misplaced = notOfferedList.filter((key) => filesOf.has(key) && !offCode(key));
  const script = 'scripts/check-contracts.mjs';
  return [
    ...againstList(
      open.filter((key) => !offCode(key)),
      uncoveredList,
      'uncovered flow',
      "Add a flow contract that declares it. Adding it to UNCOVERED_FLOWS needs the owner's agreement.",
      script
    ),
    ...misplaced.map(
      (key) =>
        `not-offered network: "${key}" is not code of a network the backend does not offer.\n  Only a route of ethereum-{env}, or a unit every call of which is in ${NOT_OFFERED_CODE.join(' or ')}, belongs on NOT_OFFERED_NETWORK; list it in UNCOVERED_FLOWS.`
    ),
    ...againstList(
      open.filter(offCode),
      notOfferedList.filter((key) => !misplaced.includes(key)),
      'not-offered network',
      'Ethereum code no contract declares: list it in NOT_OFFERED_NETWORK, or delete the code (Linear DEV-228).',
      script
    ),
  ];
};

/** Steps 1–8, then step 9 once nothing else fails: the findings and the rendered files. */
const run = (root, lists = {}) => {
  const all = loadContracts(root);
  const shaped = all.map(shapeFindings);
  const shapes = shaped.flat();
  const { findings, loaded } = identity(all.filter((_, i) => !shaped[i].length));
  const model = codeModel(root, lists.networkOf ?? NETWORK_OF);
  const manifests = readManifests(model);
  const ctx = {
    root,
    model,
    views: [],
    powerupCode: new Set(),
    powerupUnits: new Set(),
    storageKeys: (
      unwrap(model.symbolOf(`${STORAGE_TYPES}#STORAGE_KEYS`)?.init)?.properties ?? []
    ).map((p) => p.name.getText()),
    mainLocale: readJson(root, MAIN_LOCALE),
    powerupLocales: Object.fromEntries(
      (manifests ?? []).map((each) => [each.locales, readJson(root, `${each.dir}/locales/en.json`)])
    ),
  };
  const ofKind = (kind) => loaded.filter(({ contract }) => contract.kind === kind);
  const powerups = powerupFindings(ctx, manifests, all, ofKind('powerup'));
  const flows = flowFindings(ctx, ofKind('flow'));
  const uncoveredList = lists.uncovered ?? UNCOVERED_FLOWS;
  const notOfferedList = lists.notOffered ?? NOT_OFFERED_NETWORK;
  // Step 8: while a contract cannot be read, the lists are not compared, so the finding to fix is the one shown.
  const listed =
    shapes.length || findings.length ? [] : listFindings(ctx, flows, uncoveredList, notOfferedList);
  const errors = [
    ...shapes,
    ...findings,
    ...powerups,
    ...flows.findings,
    ...listed,
    ...model.findings,
  ];
  // Step 9: pages are rendered only from contracts the check accepts, so a page never shows a fact that fails.
  if (errors.length) return { errors, rendered: new Map() };
  const rendered = renderAll(ctx, uncoveredList, notOfferedList);
  return { errors: generatedFindings(root, rendered), rendered };
};

export const check = (root, lists = {}) => run(root, lists).errors;

/** Every generated file by repository path, empty while the check has a finding other than the generated files. */
export const render = (root, lists = {}) => run(root, lists).rendered;

/** `--write`: writes the rendered files and deletes the orphans, or writes nothing while any finding stands. */
export const generate = (root, lists = {}) => {
  const { errors, rendered } = run(root, lists);
  const blocking = errors.filter((error) => !error.startsWith('generated: '));
  if (blocking.length) return { errors: blocking, written: 0 };
  for (const file of featureFiles(root).filter((f) => !rendered.has(f)))
    rmSync(path.join(root, file));
  for (const [file, text] of rendered) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return { errors: [], written: rendered.size };
};

const FEATURES = 'docs/features';
const REGENERATE = 'pnpm generate:contracts';
const PARTIES = {
  'salmon-backend': 'Salmon backend',
  'solana-node': 'Solana node chosen by the backend',
  'ethereum-node': 'Ethereum node at a fixed public address',
};
const partyName = (to) =>
  to === RUNTIME ? 'A server chosen at run time' : (PARTIES[to] ?? to.replace(/^host:/, ''));
/** A server chosen at run time, named by who chooses it. */
const chosenName = (chosenBy) => `A server chosen by ${chosenBy}`;
const APPS = { mobile: 'Mobile app', extension: 'Browser extension' };
// ponytail: a screen outside apps/mobile counts as the extension's (packages/ui is its UI); give
// shared code its own column if a shared file ever imports a Powerup's hook.
const appOf = (file) => (file.startsWith('apps/mobile/') ? 'mobile' : 'extension');

/** research.md R2 and data-model "Generated page" item 9: what the page leaves to a person, and why. */
const CANNOT_JUDGE = [
  'The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.',
  'Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.',
  'That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.',
  'That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.',
  "In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.",
];

const CANNOT_JUDGE_RUNTIME =
  'Who chooses a server chosen at run time (`chosenBy`): the check proves the named function sends a request to an address it cannot read, not where that address comes from.';

const row = (cells) => `| ${cells.map(cell).join(' | ')} |`;
const table = (head, rows) => [row(head), row(head.map(() => '---')), ...rows.map(row)];
const code = (text) => `\`${text}\``;
const codes = (list) => list.map(code).join(', ') || 'none';
/** An app-wide flow lists no network: it runs on every one. */
const networksOf = (list) => (list.length ? codes(list) : 'every network');
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The screens that start a feature, each with its app: a Powerup's are found in the code, a flow's are its entries. */
const startsOf = ({ contract, screens }) => {
  if (screens) return screens.map((file) => ({ file, app: appOf(file), how: '' }));
  const { mobile, extension } = contract.entries;
  return [
    ...(mobile ? [{ file: mobile.file, app: 'mobile', how: `route ${code(mobile.route)}` }] : []),
    ...(extension
      ? [
          {
            file: extension.file,
            app: 'extension',
            how: extension.page ? `page ${code(extension.page)}` : '',
          },
        ]
      : []),
    ...(contract.alsoFrom ?? []).map((file) => ({
      file,
      app: appOf(file),
      how: isAppWide(contract) ? 'mounts it' : 'also starts it',
    })),
  ];
};

/** The Mermaid flowchart of one contract (data-model "Generated page" item 4). */
const diagram = (model, view) => {
  const { contract } = view;
  const node = contract.networkNode === 'none' ? { reads: [] } : contract.networkNode;
  const handoffs = contract.handoffs ?? [];
  const home = contract.kind === 'powerup' ? `${path.posix.dirname(view.file)}/` : undefined;
  const ids = new Map();
  const id = (key) => {
    if (!ids.has(key)) ids.set(key, `n${ids.size + 1}`);
    return ids.get(key);
  };
  const walks = new Map();
  /** A step's own walk, without hand-offs; the Powerup's starts from everything that is its code. */
  const reach = (key) => {
    if (!walks.has(key)) walks.set(key, model.walk(key === home ? view.starts : [key]));
    return walks.get(key);
  };
  const keys = new Map();
  const keysOf = (key) => {
    if (!keys.has(key))
      keys.set(key, new Set(model.calls.filter((c) => reach(key).has(c.at)).map((c) => c.key)));
    return keys.get(key);
  };
  const handedOver = (via) => `-.->|${label(`handed over at run time, wired in ${via}`)}|`;
  const edges = [];

  const chains = home ? [[home]] : contract.chains.map(({ steps }) => steps.map(({ at }) => at));
  chains.flat().forEach(id);
  for (const { steps } of contract.chains ?? [])
    steps.slice(1).forEach(({ at, handoff }, i) => {
      const from = id(steps[i].at);
      edges.push(
        handoff ? `  ${from} ${handedOver(handoff.via)} ${id(at)}` : `  ${from} --> ${id(at)}`
      );
    });
  /** A node off the chains hangs from the deepest drawn step whose walk reaches it, if one does. */
  const attach = (key) => {
    if (ids.has(key)) return;
    const from = [...ids.keys()].reverse().find((each) => reach(each).has(key));
    id(key);
    if (from) edges.push(`  ${id(from)} --> ${id(key)}`);
  };
  for (const { from, at, via } of handoffs) {
    attach(from);
    id(at);
    edges.push(`  ${id(from)} ${handedOver(via)} ${id(at)}`);
  }
  if (node.at) attach(node.at);

  const entries = Object.keys(APPS).filter((app) => startsOf(view).some((s) => s.app === app));
  const lines = [
    ...entries.map((app, i) => `  a${i}([${label(APPS[app])}])`),
    ...[...ids].map(([key, n]) =>
      key === home ? `  ${n}[${label(`${contract.id} Powerup, ${home}`)}]` : `  ${n}[${label(key)}]`
    ),
  ];
  const firsts = [...new Set(chains.map((chain) => chain[0]))];
  edges.unshift(...entries.flatMap((_, i) => firsts.map((first) => `  a${i} --> ${id(first)}`)));

  const parties = [...new Set(contract.leavesDevice.map(({ to }) => to))];
  const units = [
    ...contract.backendRoutes.map((key) => ({ party: 'salmon-backend', key, text: key })),
    ...node.reads.map((read) => ({ party: 'solana-node', key: `solana-node ${read}`, text: read })),
    ...parties
      .filter((p) => p.startsWith('host:'))
      .map((p) => ({ party: p, key: `direct ${p.slice(5)}`, text: p.slice(5) })),
    ...runtimeEntries(contract).map(({ at, chosenBy }) => ({
      party: RUNTIME,
      key: `direct ${at}`,
      text: chosenName(chosenBy),
    })),
    ...(parties.includes('ethereum-node')
      ? [{ party: 'ethereum-node', key: 'ethereum-node ', text: PARTIES['ethereum-node'] }]
      : []),
  ].map((unit, i) => ({ ...unit, n: `u${i}` }));
  const hits = (unit) => (step) =>
    [...keysOf(step)].some((k) =>
      unit.key.endsWith(' ') ? k.startsWith(unit.key) : k === unit.key
    );
  const lanes = [
    ...chains,
    ...handoffs.map(({ from, at }) => [from, at]),
    ...(node.at ? [[node.at]] : []),
  ];
  for (const [g, party] of ['salmon-backend', 'solana-node'].entries()) {
    const inside = units.filter((unit) => unit.party === party);
    if (inside.length)
      lines.push(
        `  subgraph g${g}[${label(PARTIES[party])}]`,
        ...inside.map((unit) => `    ${unit.n}{{${label(unit.text)}}}`),
        '  end'
      );
  }
  lines.push(
    ...units
      .filter((unit) => !PARTIES[unit.party] || unit.party === 'ethereum-node')
      .map((unit) => `  ${unit.n}{{${label(unit.text)}}}`)
  );
  for (const unit of units)
    for (const lane of lanes) {
      const from = [...lane].reverse().find(hits(unit));
      if (from) edges.push(`  ${id(from)} --> ${unit.n}`);
    }

  const first = id(chains[0][0]);
  contract.storage.forEach(({ key, field, use }, i) => {
    lines.push(`  d${i}[(${label(field ? `${key}, field ${field}` : key)})]`);
    edges.push(`  ${first} -.->|${label(use)}| d${i}`);
  });
  contract.onFailure.forEach(({ when, outcome }, i) => {
    lines.push(`  f${i}[/${label(outcome)}/]`);
    edges.push(`  ${first} -.->|${label(when)}| f${i}`);
  });
  return ['```mermaid', 'flowchart TD', ...lines, ...new Set(edges), '```'];
};

/** One row per fact; `check` when the check proves it against the code or reads it from the code, `reviewer` when a person confirms it (FR-014). */
const facts = (view) => {
  const { contract, manifest: m } = view;
  const node = contract.networkNode === 'none' ? { reads: [] } : contract.networkNode;
  const handoff = ({ from, at, via }) => [
    'Hand-off',
    `${code(from)} → ${code(at)}, wired in ${code(via)}`,
    'check',
  ];
  const chained = (contract.chains ?? []).flatMap(({ steps }) =>
    steps
      .slice(1)
      .flatMap(({ at, handoff: h }, i) => (h ? [{ from: steps[i].at, at, via: h.via }] : []))
  );
  const handoffs = [...chained, ...(contract.handoffs ?? [])];
  const fromManifest = (list) => `${codes(list)}, from the manifest`;
  return [
    ['Kind', contract.kind, 'check'],
    ['Owner', contract.owner, 'reviewer'],
    ...(m
      ? [
          ['Networks', fromManifest(m.networks), 'check'],
          ['Permissions', fromManifest(m.permissions), 'check'],
          ['Endpoints', fromManifest(m.endpoints), 'check'],
          ['Programs', fromManifest(m.programs), 'check'],
          ['Requires', fromManifest(m.requires), 'check'],
        ]
      : [
          ['Networks', networksOf(contract.networks), 'check'],
          ...contract.chains.map(({ name, steps }) => [
            `Steps, ${name}`,
            steps.map(({ at }) => code(at)).join(' → '),
            'check',
          ]),
          ['Order of the steps as the flow', 'as listed in Steps', 'reviewer'],
        ]),
    ['Backend routes', codes(contract.backendRoutes), 'check'],
    ['Node reads', codes(node.reads), 'check'],
    ...(node.at ? [['Walk also starts at', code(node.at), 'check']] : []),
    ...(node.why ? [['Why it reads the node', node.why, 'reviewer']] : []),
    ...handoffs.map(handoff),
    ...(handoffs.length
      ? [
          [
            'Hand-offs as calls made at run time',
            'each hand-off: the first symbol calls the second while the app runs',
            'reviewer',
          ],
        ]
      : []),
    ...(contract.notOffered ? [['Not offered', contract.notOffered, 'reviewer']] : []),
  ];
};

/** One contract's page (data-model "Generated page"). */
const page = (ctx, view) => {
  const { file, contract } = view;
  const english = (key) => {
    const [first, ...rest] = key.split('.');
    return [valueAt(ctx.mainLocale, key.split('.')), valueAt(ctx.powerupLocales[first], rest)].find(
      isText
    );
  };
  return [
    `# ${contract.id}`,
    '',
    `Generated from \`${file}\` by \`${REGENERATE}\`. Never edit this page by hand: change the contract and run the command.`,
    '',
    contract.summary.trim(),
    '',
    '## Where it starts',
    '',
    view.manifest
      ? "The screens are the files outside the Powerup's folder that use one of its hooks or components; the check finds them in the code and walks them as the Powerup's code."
      : isAppWide(contract)
        ? 'The check proves each file that mounts the provider reaches the first step.'
        : 'The check proves each screen reaches the first step of a chain.',
    '',
    ...table(
      ['App', 'Screen', 'Checked by'],
      startsOf(view).map(({ file: screen, app, how }) => [
        APPS[app],
        [code(screen), how].filter(Boolean).join(', '),
        'check',
      ])
    ),
    '',
    '## Flow',
    '',
    'The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.',
    '',
    ...diagram(ctx.model, view),
    '',
    '## Facts',
    '',
    ...table(['Fact', 'Value', 'Checked by'], facts(view)),
    '',
    '`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.',
    '',
    '## What leaves the device',
    '',
    ...table(
      ['What', 'To', 'Checked by'],
      contract.leavesDevice.map(({ what, to, at, chosenBy }) =>
        to === RUNTIME
          ? [
              what,
              `${chosenName(chosenBy)}, called in ${code(at)}`,
              'reviewer (what, chosen by), check (to, called in)',
            ]
          : [what, partyName(to), 'reviewer (what), check (to)']
      )
    ),
    '',
    '## On the device',
    '',
    ...(contract.storage.length
      ? table(
          ['Key', 'Field', 'Use', 'What', 'Checked by'],
          contract.storage.map(({ key, field, use, what }) => [
            code(key),
            field ? code(field) : '-',
            use,
            what,
            'check (key), reviewer (the rest)',
          ])
        )
      : ['Nothing is stored on the device.']),
    '',
    `In memory only (reviewer): ${contract.inMemory ? cell(contract.inMemory) : 'nothing declared.'}`,
    '',
    '## On failure',
    '',
    ...(contract.onFailure.length
      ? [
          'Each copy key is checked against the English locale files; a reviewer confirms each sentence.',
          '',
          ...contract.onFailure.map(
            ({ when, outcome, copy, seenBy }) =>
              `- ${cell(when)} → ${cell(outcome)}${
                copy?.length
                  ? ` Copy: ${copy.map((key) => `${code(key)} "${cell(english(key))}"`).join(', ')}`
                  : ''
              }${seenBy?.length ? ` Shown on a device by ${seenBy.map(code).join(', ')}.` : ''}`
          ),
        ]
      : ['None declared.']),
    '',
    '## What the check cannot judge',
    '',
    ...CANNOT_JUDGE.map((item) => `- ${item}`),
    ...(runtimeEntries(contract).length ? [`- ${CANNOT_JUDGE_RUNTIME}`] : []),
    '',
  ].join('\n');
};

/** Every generated file by repository path: one page per contract, the index and the JSON index (FR-012). */
const renderAll = (ctx, uncovered, notOffered) => {
  const views = [...ctx.views].sort((a, b) => byText(a.contract.id, b.contract.id));
  const out = new Map();
  const features = [];
  const rows = [];
  for (const view of views) {
    const { file, contract, manifest: m } = view;
    const pagePath = `${FEATURES}/${contract.id}.md`;
    out.set(pagePath, page(ctx, view));
    const starts = startsOf(view);
    const networks = m ? m.networks : contract.networks;
    const parties = [...new Set(contract.leavesDevice.map(({ to }) => to))].sort();
    const screens = (app) =>
      [...new Set(starts.filter((s) => s.app === app).map((s) => s.file))].sort();
    rows.push([
      `[${contract.id}](${contract.id}.md)`,
      contract.kind,
      Object.keys(APPS)
        .filter((app) => screens(app).length)
        .map((app) => APPS[app])
        .join(', '),
      networksOf(networks),
      parties.map(partyName).join(', '),
      contract.owner,
    ]);
    features.push({
      id: contract.id,
      kind: contract.kind,
      version: contract.version,
      owner: contract.owner,
      contract: file,
      page: pagePath,
      networks: [...networks].sort(),
      screens: { mobile: screens('mobile'), extension: screens('extension') },
      backendRoutes: [...contract.backendRoutes].sort(),
      nodeReads: [...(contract.networkNode === 'none' ? [] : contract.networkNode.reads)].sort(),
      parties,
    });
  }
  out.set(
    `${FEATURES}/README.md`,
    [
      '# Feature contracts',
      '',
      `Generated by \`${REGENERATE}\` from the \`*.contract.yaml\` files under \`packages/\` and \`apps/\`. Never edit this page by hand. The same data for programs is in [index.json](index.json).`,
      '',
      ...table(['Feature', 'Kind', 'Starts on', 'Networks', 'Sends to', 'Owner'], rows),
      '',
      `Flows without a contract yet: ${uncovered.length}`,
      '',
      uncovered.length
        ? 'Each is a backend route, a Solana node method or an outside address the app calls that no contract covers; the list is `UNCOVERED_FLOWS` in `scripts/check-contracts.mjs`, and it only shrinks. A Powerup contract covers what it declares only while no app code outside every Powerup reaches it too.'
        : 'Every backend route, Solana node method and outside address the app calls is declared by a contract. The list `UNCOVERED_FLOWS` in `scripts/check-contracts.mjs` is empty and stays empty: a unit no contract declares fails the check. A Powerup contract covers what it declares only while no app code outside every Powerup reaches it too.',
      '',
      `Code of a network the backend does not offer: ${notOffered.length}`,
      '',
      'Each is a backend route of an Ethereum network, or a node or an outside address that only Ethereum code calls. The backend offers no Ethereum network, so no contract describes them; the list is `NOT_OFFERED_NETWORK` in `scripts/check-contracts.mjs`, and Linear DEV-228 decides whether that code is deleted.',
      '',
    ].join('\n')
  );
  out.set(
    `${FEATURES}/index.json`,
    `${JSON.stringify(
      {
        format: 1,
        repository: 'salmon-wallet-frontend',
        features,
        uncovered: [...uncovered].sort(),
        notOffered: [...notOffered].sort(),
      },
      null,
      2
    )}\n`
  );
  return out;
};

const featureFiles = (root) => {
  const dir = path.join(root, FEATURES);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/')
    )
    .sort();
};

/** Step 9: the committed files equal what the contracts render (FR-013). */
const generatedFindings = (root, rendered) => {
  const regenerate = `Run ${REGENERATE} and commit the result.`;
  const errors = [];
  for (const [file, text] of rendered) {
    const full = path.join(root, file);
    if (!existsSync(full)) errors.push(`generated: ${file} is missing.\n  ${regenerate}`);
    else if (readFileSync(full, 'utf8') !== text)
      errors.push(
        `generated: ${file} differs from what the contracts and the code render.\n  ${regenerate} Never edit a generated file by hand.`
      );
  }
  for (const file of featureFiles(root).filter((f) => !rendered.has(f)))
    errors.push(
      `generated: ${file} has no contract behind it.\n  Run ${REGENERATE}, which deletes it.`
    );
  return errors;
};

const FAILURE_ROWS_NOT_SEEN_ON_A_DEVICE = 94;

const self = fileURLToPath(import.meta.url);
// A symlink to this file runs it too.
if (process.argv[1] && realpathSync(process.argv[1]) === self) {
  const root = path.resolve(path.dirname(self), '..');
  const write = process.argv.includes('--write');
  const { errors, written } = write ? generate(root) : { errors: check(root) };
  if (errors.length) {
    console.error(errors.join('\n'));
    console.error(`\ncontracts: ${errors.length} finding(s)${write ? ', nothing written' : ''}.`);
    process.exit(1);
  }
  // A ratchet: the number of failure rows no device flow shows only goes down.
  const { seen, total } = deviceCoverage(root);
  if (total - seen !== FAILURE_ROWS_NOT_SEEN_ON_A_DEVICE) {
    console.error(
      `contracts: ${total - seen} failure row(s) have no \`seenBy\`, the script holds ${FAILURE_ROWS_NOT_SEEN_ON_A_DEVICE}.\n  ` +
        (total - seen > FAILURE_ROWS_NOT_SEEN_ON_A_DEVICE
          ? 'Add to the new row a `seenBy` flow that shows it on a device (apps/mobile/.maestro/AGENTS.md, "Fault flows").'
          : 'Lower FAILURE_ROWS_NOT_SEEN_ON_A_DEVICE in scripts/check-contracts.mjs to match.')
    );
    process.exit(1);
  }
  console.log(
    write
      ? `contracts: wrote ${written} file(s) under ${FEATURES}/.`
      : `contracts: no finding (${seen} of ${total} failure rows shown on a device)`
  );
}
