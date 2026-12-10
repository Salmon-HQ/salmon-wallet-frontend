#!/usr/bin/env node
/**
 * Feature contracts agree with the code. A contract (`<id>.contract.yaml`,
 * beside a Powerup's manifest or beside the first step of a flow) says what
 * a feature reaches: the backend routes it calls, what it reads from a
 * network node, what leaves the device and to whom, what it stores and how
 * it fails. This check reads the TypeScript sources with the compiler's
 * parser and fails when a contract says something the code does not do, or
 * the code does something its contract does not say.
 *
 * To fix a finding: change the contract to say what the code does, or change
 * the code. Every finding names the feature, the field and the fix. Add to a
 * list in this file only with the owner's agreement.
 *
 * Usage: node scripts/check-contracts.mjs
 */
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { load } from 'js-yaml';
import ts from 'typescript';

import { againstList, sources } from './check-architecture.mjs';

const SUFFIX = '.contract.yaml';
/** Contract format versions this check reads. */
const VERSIONS = [1];
const KINDS = ['powerup', 'flow'];

// The helpers below are the backend's (salmon-wallet-backend scripts/check-contracts.mjs),
// copied unchanged; both test files carry the same table for them.
export const finding = (id, field, what, fix) => `${id} ${field}: ${what}\n  ${fix}`;

/** An address (with a scheme, or a host with a path), or a token-shaped run of 20+ with a digit. */
export const looksSecret = (text) =>
  text.includes('://') ||
  /\b[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\/\S/i.test(text) ||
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
  texts: [(value) => Array.isArray(value) && value.every(isText), 'a list of strings'],
  mapping: [isMapping, 'a mapping'],
  mappings: [(value) => Array.isArray(value) && value.every(isMapping), 'a list of mappings'],
  mappingOrNone: [(value) => value === 'none' || isMapping(value), 'a mapping or none'],
};
/** The keys of each mapping, by path, with their types; `?` marks an optional key. */
const KEYS = {
  powerup: {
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
  },
  networkNode: { reads: 'texts', at: 'text?', why: 'text' },
  handoffs: { at: 'text', via: 'text' },
  leavesDevice: { what: 'text', to: 'text' },
  storage: { key: 'text', field: 'text?', use: 'text', what: 'text' },
  onFailure: { when: 'text', outcome: 'text', copy: 'texts?' },
  entries: { mobile: 'mapping?', extension: 'mapping?' },
  'entries.mobile': { route: 'text', file: 'text' },
  'entries.extension': { file: 'text', page: 'text?' },
  chains: { name: 'text', steps: 'mappings' },
  'chains.steps': { at: 'text', handoff: 'mapping?' },
  'chains.steps.handoff': { via: 'text' },
};
KEYS.flow = {
  ...KEYS.powerup,
  entries: 'mapping',
  alsoFrom: 'texts?',
  chains: 'mappings',
  networks: 'texts',
  notOffered: 'text?',
};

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
      if (!KEYS[inner] || value === 'none') return [];
      return [value].flat().flatMap((item) => keyFindings(id, at(key), inner, item));
    }),
  ];
};

const strings = (value) =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(strings)
      : [];

/** Step 1: every contract under the source folders, sorted, parsed or with its YAML error. */
export const loadContracts = (root) =>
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

/** Step 2: a contract that is not a mapping of known keys, each of its type and none secret-shaped, is not judged further. */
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
    ...(isText(contract.owner) && !contract.owner.trim()
      ? [
          finding(
            id,
            'owner',
            'is empty.',
            'Name the person who answers whether the page is still right.'
          ),
        ]
      : []),
    ...Object.entries(contract)
      .filter(([, value]) => strings(value).some(looksSecret))
      .map(([key]) =>
        finding(
          id,
          key,
          'holds a value that looks like a URL or a credential.',
          'Name hosts bare (api.example.io) and programs by constant, never by address.'
        )
      ),
  ];
};

/** Step 3: id = file stem, unique. */
const identityFindings = (loaded) => {
  const byId = Map.groupBy(loaded, ({ contract }) => contract.id);
  return [
    ...loaded
      .filter(({ path: file, contract }) => path.basename(file, SUFFIX) !== contract.id)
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
  ];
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

const API_CLIENT = 'packages/shared/src/api/client.ts';
const NOT_PRODUCTION = /(^|\/)api\/test-backend\.ts$/;
const PACKAGES = { '@salmon/shared': 'packages/shared/src', '@salmon/ui': 'packages/ui/src' };
/** The `@/` alias of each app's tsconfig `paths`. */
const APP_ALIAS = { 'apps/extension/': 'apps/extension/src', 'apps/mobile/': 'apps/mobile' };
const CANDIDATES = ['.ts', '.tsx', '/index.ts', '/index.tsx'];
const HTTP = {
  get: 'GET',
  post: 'POST',
  put: 'PUT',
  patch: 'PATCH',
  delete: 'DELETE',
  del: 'DELETE',
};
const NETWORK_TYPES = {
  SolanaNetworkId: 'solana',
  BitcoinNetworkId: 'bitcoin',
  EthereumNetworkId: 'ethereum',
};
const NETWORK_ID = /^(solana|bitcoin|ethereum)-[a-z]+$/;
const SOLANA_LIBRARY = /^@(solana|solana-program|solana-name-service|onsol)\//;
const MODULE = '(module)';
const isExported = (node) => Boolean(ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export);
const isDefault = (node) => Boolean(ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Default);

/** The value names a piece of code uses: `a`, `a.b` for a property of a name, `this.b`. Types, comments and declared names are not uses. */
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
    if (ts.isPropertyAccessExpression(node)) {
      const { expression, name } = node;
      if (expression.kind === ts.SyntaxKind.ThisKeyword) out.add(`this.${name.text}`);
      else if (ts.isIdentifier(expression)) out.add(`${expression.text}.${name.text}`);
      else visit(expression);
      return;
    }
    if (ts.isIdentifier(node)) {
      const { parent } = node;
      const declared =
        (parent.name === node && !ts.isShorthandPropertyAssignment(parent)) ||
        parent.propertyName === node ||
        parent.label === node;
      if (!declared) out.add(node.text);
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

  const symbolOf = (node) => {
    const [file, name] = node.split('#');
    return files.get(file)?.symbols.get(name);
  };
  const exportedNodes = (file, name, seen = new Set()) => {
    const info = files.get(file);
    if (!info || seen.has(`${file}#${name}`)) return [];
    seen.add(`${file}#${name}`);
    const local = info.exports.get(name);
    if (local !== undefined)
      return info.symbols.has(local) ? [`${file}#${local}`] : targets(file, local);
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
  const allExports = (file) => {
    const info = files.get(file);
    if (!info) return [];
    return [
      ...[...info.exports.keys(), ...info.reexports.keys()].flatMap((name) =>
        exportedNodes(file, name)
      ),
      ...info.stars.flatMap((spec) => {
        const to = resolve(file, spec);
        return to ? allExports(to) : [];
      }),
    ];
  };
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
  /** The nodes a use in `file` names: a local symbol, or an import followed to its declaration. */
  const targets = (file, use, cls) => {
    const info = files.get(file);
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

  /** Every node reached from `starts` (`file#symbol`); entering a file runs its module-level code. */
  const walk = (starts) => {
    const seen = new Set();
    const stack = [...starts];
    while (stack.length) {
      const node = stack.pop();
      if (seen.has(node)) continue;
      seen.add(node);
      const [file] = node.split('#');
      const symbol = symbolOf(node);
      if (!symbol) continue;
      stack.push(`${file}#${MODULE}`);
      for (const member of symbol.members ?? []) stack.push(`${node}.${member}`);
      for (const use of symbol.uses) stack.push(...targets(file, use, symbol.cls));
      for (const spec of symbol.sideImports ?? []) {
        const to = resolve(file, spec);
        if (to) stack.push(`${to}#${MODULE}`);
      }
    }
    return seen;
  };

  /** A constant's text pieces, `null` where the code computes a value. */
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
    if (!ts.isIdentifier(expression)) return [null];
    const name = expression.text;
    for (let scope = expression.parent; scope; scope = scope.parent) {
      if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
      for (const statement of scope.statements)
        if (
          ts.isVariableStatement(statement) &&
          statement.declarationList.flags & ts.NodeFlags.Const
        )
          for (const declaration of statement.declarationList.declarations)
            if (ts.isIdentifier(declaration.name) && declaration.name.text === name)
              return pieces(file, declaration.initializer, depth + 1);
    }
    const [node] = targets(file, name);
    const init = node && symbolOf(node)?.init;
    return init ? pieces(node.split('#')[0], init, depth + 1) : [null];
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
  /** `<METHOD> <path>` of a backend call, or undefined (with a finding) when the code does not say. */
  const routeKey = (at, method, call, url) => {
    if (!ts.isStringLiteralLike(url) && !ts.isTemplateExpression(url)) {
      findings.push(
        `backend call: ${at} passes a URL that is not a literal or a template.\n  Write the path as a literal or a template, so the route can be read from the code.`
      );
      return undefined;
    }
    const segments = ts.isStringLiteralLike(url)
      ? [url.text]
      : [
          url.head.text,
          ...url.templateSpans.flatMap((span) => [
            `{${paramName(span.expression)}}`,
            span.literal.text,
          ]),
        ];
    const parts = segments.join('').split('?')[0].split('/');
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

  for (const [file, info] of files)
    for (const [name, symbol] of info.symbols) {
      const at = `${file}#${name}`;
      const key = (value) => value && calls.push({ at, key: value });
      const importOf = (identifier) =>
        ts.isIdentifier(identifier) && info.imports.get(identifier.text);
      const visit = (node) => {
        if (
          ts.isNewExpression(node) &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === 'JsonRpcProvider'
        )
          key(`ethereum-node ${at}`);
        if (ts.isCallExpression(node)) {
          const callee = node.expression;
          const [url, init] = node.arguments;
          const binding = importOf(callee);
          if (
            file !== API_CLIENT &&
            ts.isPropertyAccessExpression(callee) &&
            ts.isIdentifier(callee.expression) &&
            ['apiClient', 'staticApiClient'].includes(callee.expression.text) &&
            HTTP[callee.name.text]
          )
            key(routeKey(at, HTTP[callee.name.text], node, url));
          else if (binding && HTTP[binding.name] && resolve(file, binding.spec) === API_CLIENT)
            key(routeKey(at, HTTP[binding.name], node, url));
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
            node.arguments.some((argument) => /rpc/i.test(paramName(argument)))
          )
            key(`solana-node ${binding.name}`);
          else if (ts.isIdentifier(callee) && callee.text === 'fetch') {
            const text = pieces(file, url);
            const unknown = text.indexOf(null);
            const prefix = text.slice(0, unknown < 0 ? text.length : unknown).join('');
            const suffix = text.slice(text.lastIndexOf(null) + 1).join('');
            const origin = prefix.match(/^https:\/\/([^/?#]+)([/?#]|$)/);
            const host = origin && (origin[2] || unknown < 0) ? origin[1] : undefined;
            const method =
              init && ts.isObjectLiteralExpression(init)
                ? init.properties.find((p) => p.name?.getText() === 'method')?.initializer
                : undefined;
            if (unknown >= 0 && suffix.startsWith('/v1/'))
              key(
                `${method && ts.isStringLiteralLike(method) ? method.text.toUpperCase() : 'GET'} ${suffix.split('?')[0]}`
              );
            else key(host ? `direct ${host}` : `direct ${at}`);
          }
        }
        ts.forEachChild(node, visit);
      };
      symbol.nodes.forEach(visit);
    }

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
const ROUTE = /^[A-Z]+ \//;
const unwrap = (node) =>
  node &&
  (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node))
    ? unwrap(node.expression)
    : node;
const fileOf = (node) => node.split('#')[0];

/** The registry's manifests, read with the parser: `MANIFESTS` in registry.ts, each followed to its object. */
const readManifests = (model) => {
  const list = unwrap(model.symbolOf(`${REGISTRY}#MANIFESTS`)?.init);
  if (!list || !ts.isArrayLiteralExpression(list)) return [];
  return list.elements
    .filter(ts.isIdentifier)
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
      const file = fileOf(node);
      return {
        file,
        binding: node.split('#')[1],
        dir: path.posix.dirname(file),
        id: value('id')?.text,
        locales: value('locales')?.text,
        networks: texts('networks'),
        endpoints: texts('endpoints'),
        programs: value('programs')?.elements?.length ?? 0,
      };
    });
};

/** Each file outside a Powerup's folder that imports a symbol declared in it (manifest aside): its screens (R8). */
const importersOf = (model, dir) =>
  [...model.files]
    .filter(([file]) => !file.startsWith(`${dir}/`))
    .filter(([file, info]) =>
      [...info.imports.keys()].some((local) =>
        model
          .targets(file, local)
          .some((node) => node.startsWith(`${dir}/`) && fileOf(node) !== `${dir}/manifest.ts`)
      )
    )
    .map(([file]) => file);

const symbolsOf = (model, file) =>
  [...(model.files.get(file)?.symbols.keys() ?? [])].map((name) => `${file}#${name}`);

const readJson = (root, file) => {
  try {
    return JSON.parse(readFileSync(path.join(root, file), 'utf8'));
  } catch {
    return undefined;
  }
};
const hasKey = (object, segments) =>
  segments.reduce((value, segment) => (isMapping(value) ? value[segment] : undefined), object) !==
  undefined;

/** Hand-offs (step 6): each `at` is declared, and the walk of every symbol of `via` reaches it (or its class). */
const handoffFindings = (model, id, handoffs) =>
  handoffs.flatMap(({ at, via }) => {
    if (!model.symbolOf(at))
      return [
        finding(
          id,
          'handoffs',
          `${at} is not declared in that file.`,
          'Name a top-level symbol or Class.member the file declares.'
        ),
      ];
    const reached = model.walk(symbolsOf(model, via));
    const cls = model.symbolOf(at).cls;
    return reached.has(at) || (cls && reached.has(`${fileOf(at)}#${cls}`))
      ? []
      : [
          finding(
            id,
            'handoffs',
            `${via} does not reach ${at}.`,
            'Name the file that wires the object at run time, or remove the hand-off.'
          ),
        ];
  });

/**
 * Steps 3, 5, 6 and 7 for Powerup contracts: identity against the registry, references,
 * hand-offs, and reach both ways (routes, node reads, parties, endpoints, programs).
 */
const powerupFindings = (root, model, all, loaded) => {
  const manifests = readManifests(model);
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
  const storageKeys = Object.keys(
    Object.fromEntries(
      (unwrap(model.symbolOf(`${STORAGE_TYPES}#STORAGE_KEYS`)?.init)?.properties ?? []).map((p) => [
        p.name.getText(),
        true,
      ])
    )
  );
  const mainLocale = readJson(root, MAIN_LOCALE);
  for (const { path: file, contract } of loaded.filter((c) => c.contract.kind === 'powerup')) {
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
    for (const { key } of contract.storage)
      if (!storageKeys.includes(key))
        say(
          'storage',
          `${key} is not a key of STORAGE_KEYS.`,
          `Use a member name of STORAGE_KEYS in ${STORAGE_TYPES}.`
        );
    const powerupLocales = Object.fromEntries(
      manifests.map((each) => [each.locales, readJson(root, `${each.dir}/locales/en.json`)])
    );
    for (const key of contract.onFailure.flatMap((failure) => failure.copy ?? [])) {
      const [first, ...rest] = key.split('.');
      if (!hasKey(mainLocale, key.split('.')) && !hasKey(powerupLocales[first], rest))
        say(
          'onFailure',
          `${key} is not in the main locale nor in the Powerup's locales/en.json.`,
          `Write a key of ${MAIN_LOCALE}, or of powerups/<namespace>/locales/en.json after its namespace.`
        );
    }
    if (node.at && !model.symbolOf(node.at))
      say(
        'networkNode',
        `${node.at} is not declared in that file.`,
        'Name a top-level symbol or Class.member the file declares.'
      );

    // Step 6: hand-offs; a proven one starts the walk too.
    const handoffErrors = handoffFindings(model, id, handoffs);
    out.push(...handoffErrors);
    if (handoffErrors.length) continue;

    // Step 7: reach, both ways.
    const folderFiles = [...model.files.keys()].filter((f) => f.startsWith(`${dir}/`));
    const reached = model.walk([
      ...[...folderFiles, ...importersOf(model, dir)].flatMap((f) => symbolsOf(model, f)),
      ...handoffs.map(({ at }) => at),
      ...(node.at ? [node.at] : []),
    ]);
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
    for (const target of direct.filter((t) => t.includes('#')))
      say(
        'endpoints',
        `${target} fetches an address the code does not spell out.`,
        'Write the origin as a constant https:// string, so the check can read it.'
      );
    bothWays(
      'endpoints',
      hosts.map((host) => `https://${host}`),
      m.endpoints,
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
      [...new Set(contract.leavesDevice.map(({ to }) => to))],
      (party) => [
        `the code reaches ${party} and no entry says what goes to it.`,
        `Add an entry: what leaves the device, and to: ${party}.`,
      ],
      (party) => [
        `${party} is declared and the code does not reach it.`,
        'Remove the entry, or name the party the code reaches.',
      ]
    );

    // Programs: the manifest's list is what the signature request checks against.
    const folderNodes = [...reached].filter((n) => n.startsWith(`${dir}/`));
    if (m.programs) {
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

export const check = (root, lists = {}) => {
  const all = loadContracts(root);
  const shapes = all.map(shapeFindings);
  const shaped = all.filter((_, i) => !shapes[i].length);
  const identity = identityFindings(shaped);
  const loaded = shaped.filter(
    ({ path: file, contract }) =>
      path.basename(file, SUFFIX) === contract.id &&
      shaped.filter((c) => c.contract.id === contract.id).length === 1
  );
  const model = codeModel(root, lists.networkOf ?? NETWORK_OF);
  return [
    ...shapes.flat(),
    ...identity,
    ...powerupFindings(root, model, all, loaded),
    ...model.findings,
  ];
};

const self = fileURLToPath(import.meta.url);
// A symlink to this file runs it too.
if (process.argv[1] && realpathSync(process.argv[1]) === self) {
  const errors = check(path.resolve(path.dirname(self), '..'));
  if (errors.length) {
    console.error(errors.join('\n'));
    console.error(`\ncontracts: ${errors.length} finding(s).`);
    process.exit(1);
  }
  console.log('contracts: no finding');
}
