import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, test } from 'node:test';

import { dump, load } from 'js-yaml';

import * as architecture from './check-architecture.mjs';

// A namespace import, so a missing export fails its own tests rather than the whole file.
const { check, freshness, grownLists, importModel, loadBlueprint, renderRules, summaryLine } =
  architecture;

const KEBAB = {
  pattern: '^[a-z0-9]+(-[a-z0-9]+)*(\\.[a-z]+)?\\.tsx?$',
  matches: 'account-factory.ts',
  doesNotMatch: 'accountFactory.ts',
};

/** The repository's own blueprint: its areas, `outside` and rules are what fixtures read. */
const REAL = load(readFileSync(new URL('../architecture.yaml', import.meta.url), 'utf8'));

/** data-model.md "Full blueprint": the repository's areas and `outside`, Story 1's rules with every exception list empty. */
const BLUEPRINT = {
  version: 1,
  files: {
    roots: [
      'apps/extension/src',
      'apps/mobile/app',
      'apps/mobile/hooks',
      'apps/mobile/src',
      'apps/mobile/utils',
      'packages/assets/src',
      'packages/shared/src',
      'packages/ui/src',
    ],
    extensions: ['.ts', '.tsx'],
    skip: {
      folders: [
        '__tests__',
        '__mocks__',
        'fixtures',
        'test-utils',
        'node_modules',
        'dist',
        '.output',
        '.expo',
        '.maestro',
        '.playwright',
      ],
      endings: ['.test.ts', '.test.tsx', '.spec.ts', '.spec.tsx', '.d.ts'],
    },
  },
  resolve: {
    packages: {
      '@salmon/shared': ['packages/shared/src', 'packages/shared'],
      '@salmon/ui': ['packages/ui/src', 'packages/ui'],
      '@salmon/assets': ['packages/assets/src', 'packages/assets'],
      '@salmon/mobile': ['apps/mobile'],
      '@salmon/extension': ['apps/extension/src', 'apps/extension'],
    },
    aliases: [
      { prefix: '@/', in: 'apps/mobile', to: 'apps/mobile' },
      { prefix: '@/', in: 'apps/extension', to: 'apps/extension/src' },
    ],
  },
  areas: REAL.areas,
  outside: REAL.outside,
  rules: [
    {
      id: 'backend-calls',
      kind: 'text',
      label: 'backend call outside api',
      statement: 'The Salmon API client (`apiClient`) is used only in `packages/shared/src/api`.',
      fix: 'Use apiClient only under packages/shared/src/api: add a service function in api/services and call that.',
      match: [
        {
          pattern: '\\bapiClient\\b',
          matches: 'await apiClient.get(url);',
          doesNotMatch: 'await myApiClients.get(url);',
        },
      ],
      except: ['shared-api'],
      exceptionsNote: 'Files that call the backend client outside api today.',
      exceptions: [],
    },
    {
      id: 'network-calls',
      kind: 'text',
      label: 'network call',
      statement: '`fetch` and axios appear only in api and blockchain.',
      fix: 'fetch and axios live under packages/shared/src/api and packages/shared/src/blockchain. Move the call there.',
      match: [
        {
          pattern: '(?<![\\w.])fetch\\(',
          matches: 'const res = await fetch(url);',
          doesNotMatch: 'query.refetch(); prefetch(x);',
        },
        {
          pattern: 'from [\'"]axios[\'"]',
          matches: "import axios from 'axios';",
          doesNotMatch: "import retry from 'axios-retry';",
        },
      ],
      except: ['shared-api', 'shared-blockchain'],
      exceptionsNote: 'Files that open a network call outside api and blockchain today.',
      exceptions: [],
    },
    {
      id: 'powerup-ids',
      kind: 'custom',
      label: 'powerup id',
      statement:
        'A Powerup id written outside its manifest is compared with a value typed `PowerupId`.',
      fix: "Type the value it is compared with or passed to as PowerupId, or a union that holds it such as HomeSubTabKey (type-only import), or write '<id>' satisfies PowerupId.",
      finder: 'powerupIds',
      areas: ['shared-powerups'],
      skip: [
        {
          entry: 'packages/shared/src/analytics/events.ts',
          why: 'The closed list of Powerup ids for analytics, guarded by its own test.',
        },
      ],
      exceptionsNote: 'Powerup ids written against a plain string today.',
      exceptions: [],
    },
  ],
};

const copy = (blueprint = BLUEPRINT) => JSON.parse(JSON.stringify(blueprint));
const ruleOf = (blueprint, id) => blueprint.rules.find((rule) => rule.id === id);

/** A copy of `base` with the fields of rule `id` replaced by `change`. */
const withRule = (id, change, base = BLUEPRINT) => {
  const blueprint = copy(base);
  Object.assign(ruleOf(blueprint, id), change);
  return blueprint;
};

/** A copy of `BLUEPRINT` with `rules` added after its own, and `areas` added to its areas. */
const plus = (rules, areas = {}) => {
  const blueprint = copy();
  blueprint.rules.push(...copy(rules));
  Object.assign(blueprint.areas, areas);
  return blueprint;
};

const temps = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const inside = (file, folder) => file === folder || file.startsWith(`${folder}/`);
const texts = (list) =>
  Array.isArray(list) ? list.filter((item) => typeof item === 'string') : [];

/**
 * A repository with `blueprint` as its architecture.yaml; `files` adds to it, replaces a file, or
 * (with `null`) leaves one out. Unless `bare`, every root that holds an area or sits in one and
 * every outside folder exists, each area
 * holds a placeholder the rules read, a powerupIds area holds one manifest, and each file a rule names (custom `skip`, `entries`)
 * exists, so a valid blueprint passes its folder checks.
 */
const repo = (files = {}, blueprint = BLUEPRINT, { bare = false } = {}) => {
  const root = mkdtempSync(path.join(tmpdir(), 'arch-'));
  temps.push(root);
  const all = { 'architecture.yaml': dump(blueprint) };
  const folders = [];
  if (!bare) {
    const roots = texts(blueprint.files?.roots);
    const ending = texts(blueprint.files?.extensions)[0] ?? '.ts';
    const areas = blueprint.areas && typeof blueprint.areas === 'object' ? blueprint.areas : {};
    const areaPaths = texts(Object.values(areas).map((area) => area?.path));
    // Only roots an area holds or sits in, so a root the blueprint names wrongly stays missing.
    folders.push(...roots.filter((rel) => areaPaths.some((p) => inside(rel, p) || inside(p, rel))));
    if (Array.isArray(blueprint.outside))
      folders.push(...texts(blueprint.outside.map((item) => item?.path)));
    for (const area of Object.values(areas)) {
      if (typeof area?.path !== 'string') continue;
      const home = roots.some((rel) => inside(area.path, rel))
        ? area.path
        : (roots.find((rel) => inside(rel, area.path)) ?? area.path);
      all[`${home}/placeholder${ending}`] = 'export {};\n';
    }
    for (const rule of Array.isArray(blueprint.rules) ? blueprint.rules : []) {
      const manifests = Array.isArray(rule?.areas) && areas[rule.areas[0]]?.path;
      if (rule?.finder === 'powerupIds' && typeof manifests === 'string')
        all[`${manifests}/scaffold/manifest.ts`] =
          "export const scaffoldManifest = {\n  id: 'scaffold',\n} as const;\n";
      for (const item of Array.isArray(rule?.skip) ? rule.skip : [])
        if (typeof item?.entry === 'string') all[item.entry] = 'export {};\n';
      const entries = rule?.entries && typeof rule.entries === 'object' ? rule.entries : {};
      for (const [area, list] of Object.entries(entries))
        for (const file of texts(list))
          if (typeof areas[area]?.path === 'string')
            all[`${areas[area].path}/${file}`] = 'export {};\n';
    }
  }
  Object.assign(all, files);
  for (const folder of folders) mkdirSync(path.join(root, folder), { recursive: true });
  for (const [file, content] of Object.entries(all)) {
    if (content === null) continue;
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
};

const firstLines = (errors) => errors.map((error) => error.split('\n')[0]);

// Today's 13 tests, on fixture blueprints, with their assertions.

test('apiClient and fetch inside the api folder are where they belong', () => {
  const files = {
    'packages/shared/src/api/client.ts': EMPTY,
    'packages/shared/src/api/services/price.ts':
      "import { apiClient } from '../client';\nawait fetch(url);\n",
    'packages/shared/src/blockchain/bitcoin/relay.ts': 'await fetch(url);\n',
    'packages/shared/src/hooks/usePrice.ts': "import { getPrice } from '../api/services/price';\n",
  };
  assert.deepEqual(check(repo(files)), []);
});

test('apiClient outside the api folder is a finding', () => {
  const files = {
    'packages/shared/src/api/client.ts': EMPTY,
    'packages/shared/src/hooks/usePrice.ts': "import { apiClient } from '../api/client';\n",
  };
  const errors = check(repo(files));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^backend call outside api: packages\/shared\/src\/hooks\/usePrice\.ts/);
});

test('fetch or axios in an app or outside api and blockchain is a finding', () => {
  const files = {
    'apps/mobile/src/updates/gate.ts': 'const res = await fetch(url);\n',
    'apps/mobile/app/(app)/index.tsx': "import axios from 'axios';\n",
    'packages/ui/src/components/List.tsx': 'const refetch = () => query.refetch();\nprefetch(x);\n',
  };
  assert.deepEqual(firstLines(check(repo(files))), [
    'network call: apps/mobile/app/(app)/index.tsx',
    'network call: apps/mobile/src/updates/gate.ts',
  ]);
});

test('tests and fixtures are not production code', () => {
  const files = {
    'packages/shared/src/hooks/usePrice.test.ts': 'await fetch(url);\n',
    'packages/shared/src/hooks/__tests__/helper.ts':
      "import { apiClient } from '../../api/client';\n",
  };
  assert.deepEqual(check(repo(files)), []);
});

test("sources reads the blueprint's files: the mobile hooks and utils, not the shared test-utils", () => {
  const root = repo(
    {
      'apps/mobile/hooks/useX.ts': '',
      'apps/mobile/utils/x.native.ts': '',
      'packages/shared/src/test-utils/helper.ts': "import { apiClient } from '../api/client';\n",
    },
    BLUEPRINT,
    { bare: true }
  );
  assert.deepEqual(architecture.sources(root), [
    'apps/mobile/hooks/useX.ts',
    'apps/mobile/utils/x.native.ts',
  ]);
});

test('a listed file passes, and fails once it no longer breaks the rule', () => {
  const file = 'packages/shared/src/analytics/transport.ts';
  const listed = withRule('network-calls', { exceptions: [file] });
  assert.deepEqual(check(repo({ [file]: 'await fetch(url);\n' }, listed)), []);

  const [error] = check(repo({ [file]: 'export {};\n' }, listed));
  assert.match(error, /is fixed\. Delete it from the list in architecture\.yaml\./);
});

test('sources and againstList are shared, and the stale message names the given script', () => {
  const root = repo(
    { 'packages/shared/src/a.ts': '', 'packages/shared/src/a.test.ts': '' },
    BLUEPRINT,
    { bare: true }
  );
  assert.deepEqual(architecture.sources(root), ['packages/shared/src/a.ts']);
  const [error] = architecture.againstList(
    [],
    ['x'],
    'label',
    'fix',
    'scripts/check-contracts.mjs'
  );
  assert.equal(
    error,
    'label: "x" is fixed. Delete it from the list in scripts/check-contracts.mjs.'
  );
});

test('sources throws naming the blueprint finding when the blueprint is invalid', () => {
  const root = repo({}, { ...copy(), version: 2 }, { bare: true });
  assert.throws(() => architecture.sources(root), /architecture\.yaml version:/);
});

// A repository with the four manifests, the registry deriving `PowerupId`
// and one tsconfig per package. It has no node_modules: TypeScript comes
// from the script's own folder.
const TSCONFIG = JSON.stringify({
  compilerOptions: {
    strict: true,
    target: 'es2022',
    module: 'esnext',
    moduleResolution: 'bundler',
    jsx: 'preserve',
    noEmit: true,
    types: [],
  },
  include: ['src'],
});

const manifests = (dir) =>
  Object.fromEntries(
    ['swap', 'payments', 'memo', 'skr'].map((id) => [
      `${dir}/${id}/manifest.ts`,
      `export const ${id}Manifest = {\n  id: '${id}',\n  tier: 'core',\n} as const;\n`,
    ])
  );

const REGISTRY =
  "import { memoManifest } from './memo/manifest';\nimport { paymentsManifest } from './payments/manifest';\nimport { skrManifest } from './skr/manifest';\nimport { swapManifest } from './swap/manifest';\nconst MANIFESTS = [swapManifest, paymentsManifest, memoManifest, skrManifest] as const;\nexport type PowerupId = (typeof MANIFESTS)[number]['id'];\n";
const INDEX =
  "export type { PowerupId } from './registry';\nexport const POWERUPS_ENABLED = true;\n";

const powerupRepo = (files, blueprint = BLUEPRINT) =>
  repo(
    {
      'packages/shared/tsconfig.json': TSCONFIG,
      'apps/extension/tsconfig.json': TSCONFIG,
      ...manifests('packages/shared/src/powerups'),
      'packages/shared/src/powerups/registry.ts': REGISTRY,
      'packages/shared/src/powerups/index.ts': INDEX,
      ...files,
    },
    blueprint
  );

const IMPORTS_POWERUPS =
  "import { POWERUPS_ENABLED, type PowerupId } from '../../../../packages/shared/src/powerups';\nexport const on = POWERUPS_ENABLED;\n";

const powerupFindings = (root) => firstLines(check(root));
const listedIds = (powerupIds) => withRule('powerup-ids', { exceptions: powerupIds });

test('a Powerup id compared with or passed to a string, in Powerup code, is a finding', () => {
  const root = powerupRepo({
    'apps/extension/src/pages/bodies.tsx': `${IMPORTS_POWERUPS}export const page = (id: string) => (id === 'payments' ? 1 : 0);
export const pick = (id: string) => {
  switch (id) {
    case 'memo':
      return 1;
  }
  return 0;
};
export const offered = (enabled: readonly string[]) => enabled.includes('skr');
export const focus = (openCatalogAt: (id: string) => void) => openCatalogAt('swap');
`,
  });
  assert.deepEqual(powerupFindings(root), [
    'powerup id: apps/extension/src/pages/bodies.tsx memo (line 6)',
    'powerup id: apps/extension/src/pages/bodies.tsx payments (line 3)',
    'powerup id: apps/extension/src/pages/bodies.tsx skr (line 11)',
    'powerup id: apps/extension/src/pages/bodies.tsx swap (line 12)',
  ]);
});

test('without the type rule a Powerup id is not judged, and its list is not called stale', () => {
  const files = {
    'apps/extension/src/pages/bodies.tsx': `${IMPORTS_POWERUPS}export const page = (id: string) => (id === 'payments' ? 1 : 0);\n`,
  };
  const root = powerupRepo(files);
  assert.equal(powerupFindings(root).length, 1);
  assert.deepEqual(check(root, loadBlueprint(root), { types: false }), []);
  const stale = powerupRepo(files, listedIds(['apps/extension/src/pages/gone.tsx memo']));
  assert.deepEqual(check(stale, loadBlueprint(stale), { types: false }), []);
});

test('a Powerup id against a value typed PowerupId, or a union that holds it, is not a finding', () => {
  const root = powerupRepo({
    'apps/extension/src/pages/bodies.tsx': `${IMPORTS_POWERUPS}export const page = (id: PowerupId) => (id === 'payments' ? 1 : 0);
type TabKey = 'portfolio' | 'nfts' | PowerupId;
export const has = (tabs: { key: TabKey }[]) => tabs.some((tab) => tab.key === 'skr');
export const pick = (id: PowerupId) => {
  switch (id) {
    case 'memo':
      return 1;
  }
  return 0;
};
export const offered = (enabled: readonly string[]) => enabled.includes('skr' satisfies PowerupId);
export const open = (setTab: (key: TabKey) => void) => setTab('swap');
`,
  });
  assert.deepEqual(powerupFindings(root), []);
});

test('the same words with another meaning are not findings', () => {
  const root = powerupRepo({
    'apps/extension/src/pages/history.tsx': `${IMPORTS_POWERUPS}type TransactionType = 'memo' | 'transfer';
type TransactionAction = 'swap' | 'send';
type SwapLabel = 'swap';
// The swap and memo tabs.
export const isMemo = (transaction: { type: TransactionType }) => transaction.type === 'memo';
export const isSwap = (action: TransactionAction | undefined) => action === 'swap';
export const row: { key: 'memo' | 'requestedBy' | 'for' } = { key: 'memo' };
export const label: SwapLabel | null = null;
`,
    'packages/shared/src/blockchain/solana/transfer-request.ts': `export const field = (name: string) => {
  switch (name) {
    case 'memo':
      return 1;
  }
  return 0;
};
`,
    'packages/shared/src/analytics/events.ts':
      "import type { PowerupId } from '../powerups';\nexport const IDS: readonly string[] = ['swap', 'payments', 'memo', 'skr'];\nexport type Id = PowerupId;\n",
  });
  assert.deepEqual(powerupFindings(root), []);
});

test('a listed Powerup id passes, and fails once its file no longer writes it', () => {
  const file = 'apps/extension/src/pages/bodies.tsx';
  const listed = listedIds([`${file} payments`]);
  const written = `${IMPORTS_POWERUPS}export const page = (id: string) => (id === 'payments' ? 1 : 0);\n`;
  assert.deepEqual(powerupFindings(powerupRepo({ [file]: written }, listed)), []);

  const typed = `${IMPORTS_POWERUPS}export const page = (id: PowerupId) => (id === 'payments' ? 1 : 0);\n`;
  const [error] = check(powerupRepo({ [file]: typed }, listed));
  assert.match(
    error,
    /^powerup id: "apps\/extension\/src\/pages\/bodies\.tsx payments" is fixed\. Delete it/
  );
});

test('the command runs when started through a symlink', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'arch-link-'));
  temps.push(dir);
  const link = path.join(dir, 'check-architecture.mjs');
  symlinkSync(fileURLToPath(new URL('check-architecture.mjs', import.meta.url)), link);
  const { stdout, stderr } = spawnSync(process.execPath, [link], { encoding: 'utf8' });
  assert.match(`${stdout}${stderr}`, /^architecture: /m);
});

// The backend's tests (../salmon-wallet-backend/scripts/check-architecture.test.mjs), ported to
// TypeScript files and imports. The route finders have no counterpart here.

/** The backend's layered blueprint, on `.ts` files, with every exception list empty. */
const LAYERED = {
  version: 1,
  files: {
    roots: ['src'],
    extensions: ['.ts'],
    skip: { folders: ['__tests__', '__mocks__'], endings: ['.spec.ts'] },
  },
  resolve: { packages: {}, aliases: [] },
  areas: {
    routes: { path: 'src/routes', purpose: 'wires paths and middlewares' },
    controllers: { path: 'src/controllers', purpose: 'translates HTTP input/output' },
    services: { path: 'src/services', purpose: 'owns business flow and orchestration' },
    repositories: {
      path: 'src/repositories',
      purpose: 'talks to data sources or external providers',
    },
    infrastructure: {
      path: 'src/infrastructure',
      purpose: 'holds the shared technical clients for data sources and external providers',
    },
    resources: { path: 'src/resources', purpose: 'shapes public API payloads' },
    constants: { path: 'src/constants', purpose: 'holds shared static data' },
  },
  outside: [],
  rules: [
    {
      id: 'layers',
      kind: 'imports',
      label: 'layers',
      statement:
        'A file never imports a layer above its own, a resource or a constant never imports the flow, and a controller reaches data sources through a service.',
      fix: 'A file never imports a layer above its own. Move the logic down, or pass the value in from the caller.',
      flow: ['routes', 'controllers', 'services', ['repositories', 'infrastructure']],
      bans: [
        { from: 'controllers', to: ['repositories', 'infrastructure'] },
        {
          from: 'resources',
          to: ['routes', 'controllers', 'services', 'repositories', 'infrastructure'],
        },
        {
          from: 'constants',
          to: ['routes', 'controllers', 'services', 'repositories', 'infrastructure', 'resources'],
        },
      ],
      exceptionsNote: 'Imports that break the rule today.',
      exceptions: [],
    },
    {
      id: 'outbound',
      kind: 'text',
      label: 'outbound',
      statement: 'A file that opens a network client also goes through `providerCall`.',
      fix: 'This file opens a network client outside providerCall. Wrap the call in providerCall.',
      match: [
        {
          pattern: 'from [\'"]axios[\'"]',
          matches: "import http from 'axios';",
          doesNotMatch: "import retry from 'axios-retry';",
        },
        {
          pattern: '\\bfetch\\(',
          matches: 'const response = await fetch(url);',
          doesNotMatch: 'prefetch(url);',
        },
      ],
      unless: [
        {
          pattern: '\\bproviderCall\\(',
          matches: "providerCall('rates', () => http.get(url));",
          doesNotMatch: 'const call = providerCalls[name];',
        },
      ],
      exceptionsNote: 'Files that open a network client outside providerCall today.',
      exceptions: [],
    },
    {
      id: 'pairs',
      kind: 'custom',
      label: 'two-way pair',
      statement: 'Controllers and services never import each other.',
      fix: 'Move the code that makes the smaller direction down.',
      finder: 'twoWayPairs',
      areas: ['controllers', 'services'],
      exceptionsNote: 'Pairs that import each other today.',
      exceptions: [],
    },
  ],
};

const layered = (id, change) => withRule(id, change, LAYERED);
const EMPTY = 'export {};\n';

test('a repo that obeys the layered rules has no finding', () => {
  assert.deepEqual(check(repo({}, LAYERED)), []);
});

test('a resource that imports a service is a layer finding', () => {
  const files = {
    'src/services/solana/price-service.ts': EMPTY,
    'src/resources/solana/token-resource.ts':
      "import { price } from '../../services/solana/price-service';\n",
  };
  const [error, ...rest] = check(repo(files, LAYERED));
  assert.match(
    error,
    /^layers: src\/resources\/solana\/token-resource\.ts -> src\/services\/solana\/price-service\.ts/
  );
  assert.deepEqual(rest, []);
});

test('a service that imports a repository is the allowed direction', () => {
  const files = {
    'src/repositories/solana/price-repository.ts': EMPTY,
    'src/services/solana/price-service.ts':
      "import '../../repositories/solana/price-repository';\n",
  };
  assert.deepEqual(check(repo(files, LAYERED)), []);
});

test('a listed layer edge passes, and fails once the code no longer has it', () => {
  const edge = 'src/controllers/a-controller.ts -> src/repositories/a-repository.ts';
  const files = {
    'src/repositories/a-repository.ts': EMPTY,
    'src/controllers/a-controller.ts': "import '../repositories/a-repository';\n",
  };
  const listed = layered('layers', { exceptions: [edge] });
  assert.deepEqual(check(repo(files, listed)), []);

  const [error] = check(repo({}, listed));
  assert.match(error, /is fixed\. Delete it from the list in architecture\.yaml\./);
});

test('a file that opens a client without providerCall is an outbound finding', () => {
  const bare = {
    'src/services/shared/rates-service.ts': "import http from 'axios';\nhttp.get(url);\n",
  };
  const [error] = check(repo(bare, LAYERED));
  assert.match(error, /^outbound: src\/services\/shared\/rates-service\.ts/);

  const wrapped = {
    'src/services/shared/rates-service.ts':
      "import http from 'axios';\nproviderCall('rates', () => http.get(url));\n",
  };
  assert.deepEqual(check(repo(wrapped, LAYERED)), []);
});

const DOOR = {
  entry: 'src/resources/a-resource.ts -> src/services/a-service.ts',
  why: 'The one file that loads related data on request.',
};
const DOOR_FILES = {
  'src/services/a-service.ts': EMPTY,
  'src/resources/a-resource.ts': "import '../services/a-service';\n",
};

test('an allowed entry passes, fails once the code no longer has it, and is not counted as left to fix', () => {
  const allowed = layered('layers', { allowed: [DOOR], exceptions: ['a -> b'] });
  assert.deepEqual(check(repo(DOOR_FILES, layered('layers', { allowed: [DOOR] }))), []);

  const [error] = check(repo({}, layered('layers', { allowed: [DOOR] })));
  assert.match(error, /is fixed\. Delete it from the list in architecture\.yaml\./);
  assert.ok(summaryLine(allowed).includes('(1 layers,'));
});

test('the page lists what is allowed by design with its reason', () => {
  assert.ok(!renderRules(LAYERED).includes('Allowed by design'));
  const page = renderRules(layered('layers', { allowed: [DOOR] }));
  assert.ok(page.includes('Allowed by design (1)'));
  assert.ok(page.split('\n').some((line) => line.includes(DOOR.entry) && line.includes(DOOR.why)));
});

test('format: an allowed entry needs its reason, once, and outside the exceptions', () => {
  const errorsOf = (change) => loadBlueprint(repo({}, layered('layers', change))).errors;
  const start = 'architecture.yaml rules.layers.allowed';
  assert.ok(errorsOf({ allowed: [{ entry: DOOR.entry }] })[0].startsWith(start));
  assert.ok(errorsOf({ allowed: [DOOR.entry] })[0].startsWith(start));
  assert.ok(errorsOf({ allowed: [DOOR, DOOR] })[0].startsWith(start));
  assert.ok(errorsOf({ allowed: [DOOR], exceptions: [DOOR.entry] })[0].startsWith(start));
  assert.ok(errorsOf({ allowed: [{ ...DOOR, why: 'one\ntwo' }] })[0].startsWith(start));
  assert.ok(errorsOf({ allowed: [{ ...DOOR, why: ' ' }] })[0].startsWith(start));
});

const NAMES = {
  id: 'names',
  kind: 'names',
  label: 'name',
  statement: "A file's ending names its area.",
  fix: 'Rename the file, or move it to the area its ending names.',
  endings: { controllers: '-controller', services: '-service', resources: '-resource' },
  every: ['controllers', 'resources'],
  free: ['index', 'placeholder'],
  exceptionsNote: 'Files named another way today.',
  exceptions: [],
};
const withNames = (change = {}) => {
  const blueprint = copy(LAYERED);
  blueprint.rules.push({ ...NAMES, ...change });
  return blueprint;
};

test('names: a file in an area where every file carries the ending, named another way, is a finding', () => {
  const files = { 'src/controllers/solana/token.ts': EMPTY };
  assert.deepEqual(check(repo(files, withNames())), [
    `name: src/controllers/solana/token.ts\n  ${NAMES.fix}`,
  ]);
});

test("names: a file that carries another area's ending is a finding", () => {
  const files = { 'src/services/solana/token-controller.ts': EMPTY };
  const [error, ...rest] = check(repo(files, withNames()));
  assert.match(error, /^name: src\/services\/solana\/token-controller\.ts/);
  assert.deepEqual(rest, []);
});

test('names: the ending in its area, a free name, and any other name where not every file carries one all pass', () => {
  const files = {
    'src/controllers/solana/token-controller.ts': EMPTY,
    'src/controllers/index.ts': EMPTY,
    'src/services/solana/token-service.ts': EMPTY,
    'src/services/solana/page-size.ts': EMPTY,
    'src/services/controller.ts': EMPTY,
  };
  assert.deepEqual(check(repo(files, withNames())), []);
});

test('names: a listed file passes, and fails once it is renamed', () => {
  const listed = withNames({ exceptions: ['src/resources/content-urls.ts'] });
  const files = { 'src/resources/content-urls.ts': EMPTY };
  assert.deepEqual(check(repo(files, listed)), []);
  assert.match(check(repo({}, listed))[0], /is fixed\. Delete it from the list/);
});

test('names format: endings and every name areas, and an ending is text that is not empty', () => {
  const errorsOf = (change) => loadBlueprint(repo({}, withNames(change))).errors;
  const starts = (errors, start) => assert.ok(errors[0]?.startsWith(start), errors.join('\n'));
  starts(errorsOf({ endings: { nowhere: '-x' } }), 'architecture.yaml rules.names.endings');
  starts(errorsOf({ endings: { services: '' } }), 'architecture.yaml rules.names.endings');
  starts(errorsOf({ endings: { services: 7 } }), 'architecture.yaml rules.names.endings');
  starts(errorsOf({ endings: {} }), 'architecture.yaml rules.names.endings');
  starts(errorsOf({ every: ['routes'] }), 'architecture.yaml rules.names.every');
  starts(errorsOf({ every: 'controllers' }), 'architecture.yaml rules.names.every');
  starts(errorsOf({ free: [7] }), 'architecture.yaml rules.names.free');
  starts(errorsOf({ free: [''] }), 'architecture.yaml rules.names.free');
  starts(errorsOf({ free: ['index', 'index'] }), 'architecture.yaml rules.names.free');
  starts(
    errorsOf({ every: ['controllers', 'controllers'] }),
    'architecture.yaml rules.names.every'
  );
  starts(errorsOf({ endings: null }), 'architecture.yaml rules.names.endings');
  starts(
    errorsOf({ endings: { services: ' -service' } }),
    'architecture.yaml rules.names.endings.services'
  );
  starts(
    errorsOf({ endings: { services: '-a`b' } }),
    'architecture.yaml rules.names.endings.services'
  );
  starts(errorsOf({ sizes: 1 }), 'architecture.yaml rules.names');
  const missing = withNames();
  delete ruleOf(missing, 'names').endings;
  starts(loadBlueprint(repo({}, missing)).errors, 'architecture.yaml rules.names');
});

test('names format: an ending another ending ends with is refused, the same ending twice included', () => {
  const errorsOf = (endings) =>
    loadBlueprint(repo({}, withNames({ endings, every: [] }))).errors.join('\n');
  assert.match(
    errorsOf({ services: '-service', resources: '-data-service' }),
    /^architecture\.yaml rules\.names\.endings\.services: is also how the ending of resources ends/
  );
  assert.match(
    errorsOf({ services: '-x', resources: '-x' }),
    /rules\.names\.endings\.services:[^]*rules\.names\.endings\.resources:/
  );
});

test('names: a free name still may not carry the ending of another area', () => {
  const files = { 'src/services/a-controller.ts': EMPTY };
  const [error] = check(repo(files, withNames({ free: ['index', 'placeholder', 'a-controller'] })));
  assert.match(error, /^name: src\/services\/a-controller\.ts/);
});

test('names: the name is the file name without the longest extension the rules read', () => {
  for (const extensions of [
    ['.ts', '.d.ts'],
    ['.d.ts', '.ts'],
  ]) {
    const blueprint = withNames();
    blueprint.files.extensions = extensions;
    const files = {
      'src/controllers/a-controller.d.ts': EMPTY,
      'src/controllers/b-controller.test.ts': EMPTY,
    };
    assert.deepEqual(check(repo(files, blueprint)), [
      `name: src/controllers/b-controller.test.ts\n  ${NAMES.fix}`,
    ]);
  }
});

test('names: a file in an area nested in another belongs to both', () => {
  const blueprint = withNames({ endings: { services: '-service', shared: '-shared' }, every: [] });
  blueprint.areas.shared = { path: 'src/services/shared', purpose: 'x' };
  const files = {
    'src/services/shared/a-service.ts': EMPTY,
    'src/services/b-shared.ts': EMPTY,
  };
  assert.deepEqual(check(repo(files, blueprint)), [
    `name: src/services/b-shared.ts\n  ${NAMES.fix}`,
  ]);
});

test('names: the page says which ending each area has and where every file carries it', () => {
  const page = renderRules(withNames());
  assert.ok(page.includes('| `controllers` | `-controller` | yes |'));
  assert.ok(page.includes('| `services` | `-service` | no |'));
  assert.ok(
    page.includes('Names that need no ending where every file carries one: `index`, `placeholder`.')
  );
});

/** Exactly one blueprint finding, starting `start`, with its fix on a second line. */
const oneFinding = (errors, start, message) => {
  assert.equal(errors.length, 1, `${message ?? start}:\n${errors.join('\n')}`);
  assert.ok(errors[0].startsWith(start), `${message ?? start}: ${errors[0]}`);
  assert.match(errors[0].split('\n')[1] ?? '', /^ {2}\S/, message ?? start);
};

const withArea = (name, area) => {
  const blueprint = copy(LAYERED);
  blueprint.areas[name] = area;
  return blueprint;
};

test('FR-008 file missing: no architecture.yaml is a file finding', () => {
  const root = repo({}, LAYERED);
  rmSync(path.join(root, 'architecture.yaml'));
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml file:');
});

test('FR-008 not valid YAML: a file finding', () => {
  const root = repo({}, LAYERED);
  writeFileSync(path.join(root, 'architecture.yaml'), 'version: [1\n');
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml file:');
});

test('FR-008 version other than 1: a version finding', () => {
  const root = repo({}, { ...copy(LAYERED), version: 2 });
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml version:');
});

test("FR-008 an area's path not a folder: an areas.<name>.path finding", () => {
  const root = repo({}, withArea('ghost', { path: 'src/ghost', purpose: 'x' }));
  rmSync(path.join(root, 'src/ghost'), { recursive: true, force: true });
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml areas.ghost.path:');
});

test("FR-008 an area's path holding no file the rules read: an areas.<name>.path finding", () => {
  const root = repo(
    { 'src/empty/__tests__/x.spec.ts': EMPTY, 'src/empty/placeholder.ts': null },
    withArea('empty', { path: 'src/empty', purpose: 'x' })
  );
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml areas.empty.path:');
});

test('FR-008 a duplicated exception entry: a rules.<id>.exceptions finding', () => {
  const edge = 'src/controllers/a.ts -> src/repositories/b.ts';
  const root = repo({}, layered('layers', { exceptions: [edge, edge] }));
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml rules.layers.exceptions:');
});

test('FR-008 a pattern that does not compile: a rules.<id>.match[<n>] finding', () => {
  const match = [{ pattern: '(', matches: 'x', doesNotMatch: 'y' }];
  const root = repo({}, layered('outbound', { match }));
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml rules.outbound.match[0]:');
});

test('FR-008 a pattern that is not text: a rules.<id>.match[<n>] finding', () => {
  const match = [{ pattern: 5, matches: '5', doesNotMatch: 'x' }];
  const root = repo({}, layered('outbound', { match }));
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml rules.outbound.match[0]:');
});

test('FR-008 an example the pattern does not hold: a rules.<id>.match[<n>] finding', () => {
  const match = [{ pattern: 'axios', matches: 'fetch(url)', doesNotMatch: 'x' }];
  const root = repo({}, layered('outbound', { match }));
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml rules.outbound.match[0]:');
});

test('FR-008 a folder under the root that is not covered: an outside finding', () => {
  const root = repo({ 'src/extra/a.ts': EMPTY }, LAYERED);
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml outside:');
});

test('FR-008 an outside path not a folder (a stale entry): an outside[<n>] finding', () => {
  const blueprint = { ...copy(LAYERED), outside: [{ path: 'src/gone', reason: 'x' }] };
  const root = repo({}, blueprint);
  rmSync(path.join(root, 'src/gone'), { recursive: true, force: true });
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml outside[0]:');
});

test('FR-008 a key the kind does not have (a misspelt key): a rules.<id> finding', () => {
  const root = repo({}, layered('layers', { exceptionNote: 'x' }));
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml rules.layers:');
});

/** Every finding starts `start`, and there is at least one. */
const allFindings = (errors, start) => {
  assert.ok(errors.length > 0, `no finding starting ${start}`);
  for (const error of errors) assert.ok(error.startsWith(start), error);
};

test('format: an empty flow is a rules.<id>.flow finding', () => {
  const root = repo({}, layered('layers', { flow: [] }));
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml rules.layers.flow:');
});

test('format: an empty bans list is a rules.<id>.bans finding', () => {
  const root = repo({}, layered('layers', { bans: [] }));
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml rules.layers.bans:');
});

test('format: an imports rule with none of flow, bans or entries is a rules.<id> finding', () => {
  const blueprint = copy(LAYERED);
  const layers = ruleOf(blueprint, 'layers');
  delete layers.flow;
  delete layers.bans;
  oneFinding(loadBlueprint(repo({}, blueprint)).errors, 'architecture.yaml rules.layers');
});

test('format: an outside path not directly under a root is an outside[<n>] finding', () => {
  const outside = [
    { path: 'src/jobs', reason: 'x' },
    { path: 'src/jobs/nested', reason: 'x' },
  ];
  const root = repo({}, { ...copy(LAYERED), outside });
  allFindings(loadBlueprint(root).errors, 'architecture.yaml outside[1]:');
});

test('format: an outside path equal to an area is an outside[<n>] finding', () => {
  const root = repo({}, { ...copy(LAYERED), outside: [{ path: 'src/services', reason: 'x' }] });
  allFindings(loadBlueprint(root).errors, 'architecture.yaml outside[0]:');
});

test('format: a skipped folder under the root needs no outside entry', () => {
  const root = repo({ 'src/__tests__/a.spec.ts': EMPTY }, LAYERED);
  assert.deepEqual(loadBlueprint(root).errors, []);
});

/** research R2: a blueprint on `roots` with `areas`, `outside` and the outbound rule only. */
const coverage = (roots, areas, outside = []) => ({
  version: 1,
  files: { roots, extensions: ['.ts'], skip: { folders: [], endings: [] } },
  resolve: { packages: {}, aliases: [] },
  areas: Object.fromEntries(
    Object.entries(areas).map(([name, p]) => [name, { path: p, purpose: 'x' }])
  ),
  outside: outside.map((p) => ({ path: p, reason: 'x' })),
  rules: [ruleOf(copy(LAYERED), 'outbound')],
});

test('coverage: an area that equals the root covers no folder under it', () => {
  const root = repo({ 'src/a/b.ts': EMPTY }, coverage(['src'], { app: 'src' }));
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml outside:');
  assert.match(loadBlueprint(root).errors[0], /src\/a is in neither areas nor outside/);
});

test('coverage: an area that holds the root covers no folder under it', () => {
  const root = repo({ 'src/app/a/b.ts': EMPTY }, coverage(['src/app'], { all: 'src' }));
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml outside:');
  assert.match(loadBlueprint(root).errors[0], /src\/app\/a is in neither areas nor outside/);
});

test('coverage: an area equal to the folder, or inside it, covers it beside an area equal to the root', () => {
  const blueprint = coverage(['src'], { app: 'src', jobs: 'src/jobs', deep: 'src/tasks/deep' });
  const root = repo({ 'src/jobs/a.ts': EMPTY, 'src/tasks/deep/a.ts': EMPTY }, blueprint);
  assert.deepEqual(loadBlueprint(root).errors, []);
});

test('coverage: an outside entry covers a folder under a root an area equals', () => {
  const root = repo({ 'src/jobs/a.ts': EMPTY }, coverage(['src'], { app: 'src' }, ['src/jobs']));
  assert.deepEqual(loadBlueprint(root).errors, []);
});

test('coverage: an outside entry whose folder is gone is an outside[<n>] finding', () => {
  const root = repo({}, coverage(['src'], { app: 'src' }, ['src/gone']));
  rmSync(path.join(root, 'src/gone'), { recursive: true, force: true });
  oneFinding(loadBlueprint(root).errors, 'architecture.yaml outside[0]:');
});

test('every other row of the validation table gives one finding naming its field', () => {
  const layers = (blueprint) => ruleOf(blueprint, 'layers');
  const outbound = (blueprint) => ruleOf(blueprint, 'outbound');
  const cases = [
    { row: 'top-level key unknown', change: (b) => (b.extra = 1), field: 'extra' },
    { row: 'top-level key missing', change: (b) => delete b.outside, field: 'outside' },
    {
      row: 'roots not a non-empty list',
      change: (b) => (b.files.roots = []),
      field: 'files.roots',
    },
    {
      row: 'skip.folders not a list of text',
      change: (b) => (b.files.skip.folders = 'x'),
      field: 'files.skip.folders',
    },
    { row: 'files key unknown', change: (b) => (b.files.extra = 1), field: 'files.' },
    {
      row: 'area not a mapping',
      change: (b) => (b.areas.routes = 'src/routes'),
      field: 'areas.routes',
    },
    {
      row: 'two areas on one path',
      change: (b) => (b.areas.routes2 = { path: 'src/routes', purpose: 'x' }),
      field: 'areas.routes2',
    },
    {
      row: 'outside item without reason',
      change: (b) => (b.outside = [{ path: 'src/jobs' }]),
      field: 'outside[0]',
    },
    {
      row: 'outside path listed twice',
      change: (b) =>
        (b.outside = [
          { path: 'src/jobs', reason: 'x' },
          { path: 'src/jobs', reason: 'x' },
        ]),
      field: 'outside[1]',
    },
    { row: 'rules empty', change: (b) => (b.rules = []), field: 'rules' },
    { row: 'id duplicated', change: (b) => b.rules.push(copy(layers(b))), field: 'rules' },
    { row: 'kind unknown', change: (b) => (layers(b).kind = 'other'), field: 'rules.layers' },
    { row: 'common field missing', change: (b) => delete layers(b).fix, field: 'rules.layers' },
    { row: 'label not text', change: (b) => (layers(b).label = 5), field: 'rules.layers.label' },
    {
      row: 'flow name not an area',
      change: (b) => layers(b).flow.push('ghost'),
      field: 'rules.layers.flow',
    },
    {
      row: 'flow name there twice',
      change: (b) => layers(b).flow.push('services'),
      field: 'rules.layers.flow',
    },
    {
      row: 'ban with an extra key',
      change: (b) => (layers(b).bans[0].extra = 1),
      field: 'rules.layers.bans[0]',
    },
    {
      row: 'ban from not an area',
      change: (b) => (layers(b).bans[0].from = 'ghost'),
      field: 'rules.layers.bans[0]',
    },
    {
      row: 'ban to empty',
      change: (b) => (layers(b).bans[0].to = []),
      field: 'rules.layers.bans[0]',
    },
    {
      row: 'ban from inside its own to',
      change: (b) => layers(b).bans[0].to.push(layers(b).bans[0].from),
      field: 'rules.layers.bans[0]',
    },
    {
      row: 'finder not a finder of the script',
      change: (b) => (ruleOf(b, 'pairs').finder = 'other'),
      field: 'rules.pairs.finder',
    },
    {
      row: 'a root that is not a folder',
      change: (b) => (b.files.roots = ['src', 'nope']),
      field: 'files.roots',
    },
    {
      row: 'unless pattern does not compile',
      change: (b) => (outbound(b).unless[0].pattern = '('),
      field: 'rules.outbound.unless[0]',
    },
    {
      row: 'pattern not a mapping of three strings',
      change: (b) => delete outbound(b).match[0].matches,
      field: 'rules.outbound.match[0]',
    },
    {
      row: 'an example does not hold',
      change: (b) => (outbound(b).match[0].doesNotMatch = outbound(b).match[0].matches),
      field: 'rules.outbound.match[0]',
    },
    { row: 'match empty', change: (b) => (outbound(b).match = []), field: 'rules.outbound.match' },
    {
      row: 'unless not a list',
      change: (b) => (outbound(b).unless = 'x'),
      field: 'rules.outbound.unless',
    },
    {
      row: 'an outside path an area inside it already covers',
      change: (b) => {
        b.areas.deep = { path: 'src/jobs/deep', purpose: 'x' };
        b.outside = [{ path: 'src/jobs', reason: 'x' }];
      },
      field: 'outside[0]',
    },
    {
      row: 'an extension that does not start with .',
      change: (b) => (b.files.extensions = ['ts']),
      field: 'files.extensions[0]',
    },
    {
      row: 'an extension that holds a /',
      change: (b) => (b.files.extensions = ['.t/s']),
      field: 'files.extensions[0]',
    },
    {
      row: 'a skipped ending that does not start with .',
      change: (b) => (b.files.skip.endings = ['spec.ts']),
      field: 'files.skip.endings[0]',
    },
    {
      row: 'a skipped folder that holds a /',
      change: (b) => (b.files.skip.folders = ['a/b']),
      field: 'files.skip.folders[0]',
    },
    {
      row: 'a skipped folder that is ..',
      change: (b) => (b.files.skip.folders = ['..']),
      field: 'files.skip.folders[0]',
    },
    { row: 'an absolute root', change: (b) => (b.files.roots = ['/src']), field: 'files.roots[0]' },
    {
      row: 'a root with a .. segment',
      change: (b) => (b.files.roots = ['../src']),
      field: 'files.roots[0]',
    },
    {
      row: 'a root with a leading ./',
      change: (b) => (b.files.roots = ['./src']),
      field: 'files.roots[0]',
    },
    {
      row: 'a root with a trailing /',
      change: (b) => (b.files.roots = ['src/']),
      field: 'files.roots[0]',
    },
    {
      row: 'an area path not in its normalised form',
      change: (b) => (b.areas.routes.path = 'src//routes'),
      field: 'areas.routes.path',
    },
    {
      row: 'an outside path with a .. segment',
      change: (b) => (b.outside = [{ path: 'src/../src/jobs', reason: 'x' }]),
      field: 'outside[0].path',
    },
    { row: 'label empty', change: (b) => (layers(b).label = ''), field: 'rules.layers.label' },
    {
      row: 'label repeated',
      change: (b) => (outbound(b).label = 'layers'),
      field: 'rules.outbound.label',
    },
    {
      row: 'matches empty',
      change: (b) => (outbound(b).match[0] = { pattern: '^$', matches: '', doesNotMatch: 'a' }),
      field: 'rules.outbound.match[0]',
    },
    {
      row: 'doesNotMatch empty',
      change: (b) => (outbound(b).match[0].doesNotMatch = ''),
      field: 'rules.outbound.match[0]',
    },
    {
      row: 'purpose with a line break',
      change: (b) => (b.areas.routes.purpose = 'wires\npaths'),
      field: 'areas.routes.purpose',
    },
    {
      row: 'reason with a line break',
      change: (b) => (b.outside = [{ path: 'src/jobs', reason: 'two\nlines' }]),
      field: 'outside[0].reason',
    },
    {
      row: 'label with a line break',
      change: (b) => (layers(b).label = 'lay\ners'),
      field: 'rules.layers.label',
    },
    {
      row: 'statement with a line break',
      change: (b) => (layers(b).statement = 'one\ntwo'),
      field: 'rules.layers.statement',
    },
    {
      row: 'fix with a line break',
      change: (b) => (layers(b).fix = 'one\ntwo'),
      field: 'rules.layers.fix',
    },
    {
      row: 'exceptionsNote with a line break',
      change: (b) => (layers(b).exceptionsNote = 'one\ntwo'),
      field: 'rules.layers.exceptionsNote',
    },
    {
      row: 'an exception entry with a line break',
      change: (b) => (layers(b).exceptions = ['src/a.ts\n-> src/b.ts']),
      field: 'rules.layers.exceptions',
    },
  ];
  for (const { row, change, field } of cases) {
    const blueprint = copy(LAYERED);
    change(blueprint);
    oneFinding(loadBlueprint(repo({}, blueprint)).errors, `architecture.yaml ${field}`, row);
  }
});

/** FR-005: a blueprint of two areas the script never names, under one rule. */
const ORDER = {
  version: 1,
  files: LAYERED.files,
  resolve: LAYERED.resolve,
  areas: {
    alpha: { path: 'src/alpha', purpose: 'comes first' },
    beta: { path: 'src/beta', purpose: 'comes second' },
  },
  outside: [{ path: 'src/routes', reason: 'not judged here' }],
  rules: [
    {
      id: 'order',
      kind: 'imports',
      label: 'order',
      statement: 'beta never imports alpha.',
      fix: 'Move the logic into alpha.',
      flow: ['alpha', 'beta'],
      exceptionsNote: 'Imports that break the rule today.',
      exceptions: [],
    },
  ],
};

test('the clean line names every rule by its label with its exception count', () => {
  assert.equal(
    summaryLine(layered('layers', { exceptions: ['a -> b', 'c -> d'] })),
    'architecture: no new finding (2 layers, 0 outbound and 0 two-way pair entries left to fix)'
  );
  assert.equal(summaryLine(ORDER), 'architecture: no new finding (0 order entries left to fix)');
});

test('FR-005: a flow of areas the script never names is judged under its own label', () => {
  const back = { 'src/alpha/a.ts': EMPTY, 'src/beta/b.ts': "import '../alpha/a';\n" };
  assert.deepEqual(check(repo(back, ORDER)), [
    'order: src/beta/b.ts -> src/alpha/a.ts\n  Move the logic into alpha.',
  ]);

  const forward = { 'src/beta/y.ts': EMPTY, 'src/alpha/x.ts': "import '../beta/y';\n" };
  assert.deepEqual(check(repo(forward, ORDER)), []);
});

test('a blueprint finding stops the check before any code is judged', () => {
  const root = repo(DOOR_FILES, { ...copy(LAYERED), version: 2 });
  const errors = check(root);
  assert.equal(errors.length, 1);
  assert.deepEqual(errors, loadBlueprint(root).errors);
});

test('a written ban adds a layer finding', () => {
  const files = {
    'src/infrastructure/i.ts': EMPTY,
    'src/repositories/r.ts': "import '../infrastructure/i';\n",
  };
  assert.deepEqual(check(repo(files, LAYERED)), []);

  const bans = [
    ...ruleOf(LAYERED, 'layers').bans,
    { from: 'repositories', to: ['infrastructure'] },
  ];
  const [error, ...rest] = check(repo(files, layered('layers', { bans })));
  assert.match(error, /^layers: src\/repositories\/r\.ts -> src\/infrastructure\/i\.ts/);
  assert.deepEqual(rest, []);
});

test('a nested area keeps every ban of the area that holds it', () => {
  const blueprint = copy(LAYERED);
  blueprint.areas.solanaServices = { path: 'src/services/solana', purpose: 'x' };
  const files = {
    'src/controllers/c.ts': EMPTY,
    'src/services/solana/s.ts': "import '../../controllers/c';\n",
  };
  const [error, ...rest] = check(repo(files, blueprint));
  assert.match(error, /^layers: src\/services\/solana\/s\.ts -> src\/controllers\/c\.ts/);
  assert.deepEqual(rest, []);
});

test('a second imports rule and a second text rule report under their own labels', () => {
  const blueprint = copy(LAYERED);
  const common = { statement: 'x', fix: 'x', exceptionsNote: 'x', exceptions: [] };
  blueprint.rules.push(
    {
      id: 'noConstants',
      kind: 'imports',
      label: 'constants',
      ...common,
      bans: [{ from: 'services', to: ['constants'] }],
    },
    {
      id: 'noConsole',
      kind: 'text',
      label: 'console',
      ...common,
      match: [
        {
          pattern: 'console\\.log\\(',
          matches: 'console.log(x);',
          doesNotMatch: 'console.error(x);',
        },
      ],
    }
  );
  const files = {
    'src/constants/k.ts': EMPTY,
    'src/services/k-service.ts': "import '../constants/k';\n",
    'src/services/log-service.ts': "console.log('x');\n",
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'constants: src/services/k-service.ts -> src/constants/k.ts',
    'console: src/services/log-service.ts',
  ]);
});

test('twoWayPairs: two areas that import each other are one pair, under the rule label', () => {
  const files = {
    'src/controllers/c.ts': "import '../services/s';\n",
    'src/services/s.ts': "import type { C } from '../controllers/c';\n",
  };
  const [pair, ...rest] = firstLines(check(repo(files, LAYERED))).filter((line) =>
    line.startsWith('two-way pair')
  );
  assert.equal(pair, 'two-way pair: controllers <-> services');
  assert.deepEqual(rest, []);
});

const PAGE = 'docs/ARCHITECTURE-RULES.md';
const MISSING = `generated: ${PAGE} is missing.\n  Run pnpm generate:architecture and commit the result.`;
const DIFFERS = `generated: ${PAGE} differs from what architecture.yaml renders.\n  Run pnpm generate:architecture and commit the result. Never edit a generated page by hand.`;

test('the page is the same on every render, with no date and no machine path', () => {
  const root = repo({}, LAYERED);
  const page = renderRules(loadBlueprint(root).blueprint);
  assert.equal(page, renderRules(LAYERED));
  assert.ok(page.endsWith('\n'));
  assert.doesNotMatch(page, /\d{4}-\d{2}-\d{2}/);
  assert.ok(!page.includes(root));
});

test('the page has its sections in order and answers from the blueprint alone', () => {
  const page = renderRules(LAYERED);
  assert.deepEqual(
    page.split('\n').filter((line) => line.startsWith('#')),
    [
      '# Architecture rules',
      '## Areas',
      '## Folders outside the areas',
      '## Files the rules read',
      '## Rules',
      '### layers',
      '### outbound',
      '### two-way pair',
    ]
  );
  assert.ok(page.includes('architecture.yaml'));
  assert.ok(page.includes('pnpm generate:architecture'));
  for (const rule of LAYERED.rules) assert.ok(page.includes(rule.statement), rule.id);
  assert.ok(
    page.includes('`routes` → `controllers` → `services` → `repositories` / `infrastructure`')
  );
  assert.ok(page.includes('Side areas, outside the flow: `resources`, `constants`.'));
  assert.ok(page.includes('| Area | May not import |'));
  const resources = page
    .split('\n')
    .find((line) => line.startsWith('| `resources` |') && line.includes('`routes`'));
  assert.ok(resources?.includes('`services`'), 'the resources row bans services');
  assert.ok(
    page.includes(
      'A step never imports an earlier step, and may import a later one unless the table below bans it.'
    )
  );
  assert.ok(
    page.includes(
      'A new folder under a root, or a new folder of a workspace that holds files the rules read, must join one of the two tables or `files.roots` unless its name is listed under skipped folders below.'
    )
  );
  assert.ok(
    page.includes(
      '- Roots: `src`\n- Extensions: `.ts`\n- Skipped folders: `__tests__`, `__mocks__`\n- Skipped endings: `.spec.ts`'
    )
  );
});

test('the page shows an empty file list as none', () => {
  const blueprint = copy(LAYERED);
  blueprint.files.skip.endings = [];
  assert.ok(renderRules(blueprint).includes('- Skipped endings: none'));
});

test('a | in blueprint text stays inside its table cell', () => {
  const blueprint = copy(LAYERED);
  blueprint.areas.routes.purpose = 'wires paths | middlewares';
  const row = renderRules(blueprint)
    .split('\n')
    .find((line) => line.startsWith('| `routes` |'));
  assert.equal(row, '| `routes` | `src/routes` | wires paths \\| middlewares |');
});

test('the page counts each exception list and lists its entries', () => {
  const empty = renderRules(LAYERED);
  assert.ok(empty.includes('Exceptions (0)'));
  assert.ok(empty.includes('None.'));
  const page = renderRules(layered('layers', { exceptions: ['src/a.ts -> src/b.ts'] }));
  assert.ok(page.includes('Exceptions (1)'));
  assert.ok(
    page.split('\n').some((line) => line.startsWith('- ') && line.includes('src/a.ts -> src/b.ts'))
  );
});

/** A repo whose page was written from its own blueprint. */
const pagedRepo = (files = {}, blueprint = BLUEPRINT) => {
  const dir = repo(files, blueprint);
  mkdirSync(path.join(dir, 'docs'), { recursive: true });
  writeFileSync(path.join(dir, PAGE), renderRules(loadBlueprint(dir).blueprint));
  return dir;
};

test('freshness: a page written from the blueprint has no finding', () => {
  const dir = pagedRepo();
  assert.deepEqual(freshness(dir, loadBlueprint(dir).blueprint), []);
});

test('freshness: a missing page is a generated finding, and check does not judge it', () => {
  const dir = pagedRepo();
  rmSync(path.join(dir, PAGE));
  assert.deepEqual(freshness(dir, loadBlueprint(dir).blueprint), [MISSING]);
  assert.deepEqual(check(dir), []);
});

test('freshness: a blueprint changed without regenerating is a generated finding', () => {
  const dir = pagedRepo();
  const changed = copy();
  changed.areas.shared.purpose = 'logic';
  writeFileSync(path.join(dir, 'architecture.yaml'), dump(changed));
  assert.deepEqual(freshness(dir, loadBlueprint(dir).blueprint), [DIFFERS]);
});

test('freshness: a hand edit of the page is a generated finding', () => {
  const dir = pagedRepo();
  appendFileSync(path.join(dir, PAGE), 'hand edit\n');
  assert.deepEqual(freshness(dir, loadBlueprint(dir).blueprint), [DIFFERS]);
});

const SCRIPT = fileURLToPath(new URL('./check-architecture.mjs', import.meta.url));
const NODE_MODULES = fileURLToPath(new URL('../node_modules', import.meta.url));

/** A copy of the script inside the fixture, so the CLI judges the fixture as its root. */
const cli = (dir, ...args) => {
  mkdirSync(path.join(dir, 'scripts'), { recursive: true });
  copyFileSync(SCRIPT, path.join(dir, 'scripts', 'check-architecture.mjs'));
  if (!existsSync(path.join(dir, 'node_modules')))
    symlinkSync(NODE_MODULES, path.join(dir, 'node_modules'));
  return spawnSync(
    process.execPath,
    [path.join(dir, 'scripts', 'check-architecture.mjs'), ...args],
    {
      encoding: 'utf8',
    }
  );
};

test('CLI --write writes the page even while the code has a finding', () => {
  const dir = repo({ 'apps/mobile/src/gate.ts': 'await fetch(url);\n' });
  const { status, stdout } = cli(dir, '--write');
  assert.equal(status, 0);
  assert.ok(stdout.includes('architecture: wrote docs/ARCHITECTURE-RULES.md.'));
  assert.equal(
    readFileSync(path.join(dir, PAGE), 'utf8'),
    renderRules(loadBlueprint(dir).blueprint)
  );
});

test('CLI on a clean fixture with its page prints the summary line', () => {
  const dir = pagedRepo();
  const { status, stdout } = cli(dir);
  assert.equal(status, 0);
  assert.equal(stdout.trim(), summaryLine(BLUEPRINT));
});

const lists = ({
  outside = [],
  exceptions = [],
  allowed,
  free = [],
  unless = [],
  skip = [],
} = {}) => ({
  files: { skip: { folders: skip, endings: [] } },
  outside: outside.map((item) => ({ path: item, reason: 'a reason' })),
  rules: [
    {
      id: 'outbound',
      label: 'outbound calls',
      exceptions,
      free,
      unless: unless.map((pattern) => ({ pattern })),
      ...(allowed && { allowed: allowed.map((entry) => ({ entry, why: 'a reason' })) }),
    },
  ],
});

test('grownLists: an entry added to any list of exemptions is named with its list', () => {
  const base = lists({ outside: ['src/jobs'], exceptions: ['src/a.ts'], allowed: ['src/b.ts'] });
  const head = lists({
    skip: ['controllers'],
    outside: ['src/jobs', 'src/extra'],
    exceptions: ['src/a.ts', 'src/c.ts'],
    allowed: ['src/b.ts', 'src/d.ts'],
    free: ['helper'],
    unless: ['.'],
  });

  assert.deepEqual(grownLists(base, head), [
    'skipped folders: controllers',
    'outside: src/extra',
    'outbound exceptions: src/c.ts',
    'outbound allowed: src/d.ts',
    'outbound free: helper',
    'outbound unless: .',
  ]);
});

test('grownLists: the same lists, a shorter one, a renamed label, and an entry moved to allowed', () => {
  const base = lists({ outside: ['src/jobs'], exceptions: ['src/a.ts', 'src/b.ts'] });
  const renamed = lists({ outside: ['src/jobs'], exceptions: ['src/a.ts', 'src/b.ts'] });
  renamed.rules[0].label = 'calls out';

  assert.deepEqual(grownLists(base, base), []);
  assert.deepEqual(grownLists(base, renamed), []);
  assert.deepEqual(grownLists(base, lists({ exceptions: ['src/a.ts'] })), []);
  assert.deepEqual(grownLists(base, lists({ exceptions: ['src/a.ts'], allowed: ['src/b.ts'] })), [
    'outbound allowed: src/b.ts',
  ]);
});

test('grownLists: a rule the base does not have brings every entry as new', () => {
  assert.deepEqual(grownLists({ rules: [] }, lists({ exceptions: ['src/a.ts'] })), [
    'outbound exceptions: src/a.ts',
  ]);
});

// T004: one test per validation row the frontend adds (data-model.md "Validation rows the
// frontend adds"), each giving one finding that names its field.

const RULE = { statement: 'x', fix: 'Fix it.', exceptionsNote: 'x', exceptions: [] };
const DOORS = { id: 'doors', kind: 'imports', label: 'door', ...RULE };
const STYLED = {
  id: 'names',
  kind: 'names',
  label: 'name',
  ...RULE,
  styles: { shared: KEBAB },
  free: ['index', 'placeholder'],
};
const BAN_UI = { bans: [{ from: 'ui', to: ['mobile'] }] };

const ROWS = [
  { row: 'resolve not a mapping', change: (b) => (b.resolve = 'x'), field: 'resolve' },
  {
    row: 'area filesOnly not true',
    change: (b) => (b.areas['shared-api'].filesOnly = 'yes'),
    field: 'areas.shared-api.filesOnly',
  },
  {
    row: 'resolve without aliases',
    change: (b) => delete b.resolve.aliases,
    field: 'resolve.aliases',
  },
  {
    row: 'resolve with an unknown key',
    change: (b) => (b.resolve.extra = 1),
    field: 'resolve.extra',
  },
  {
    row: 'a package with no folder',
    change: (b) => (b.resolve.packages['@salmon/ui'] = []),
    field: 'resolve.packages.@salmon/ui',
  },
  {
    row: 'a package folder that is not a clean path',
    change: (b) => (b.resolve.packages['@salmon/ui'] = ['packages/ui/src/', 'packages/ui']),
    field: 'resolve.packages.@salmon/ui',
  },
  {
    row: 'a package folder that is not a folder',
    change: (b) => (b.resolve.packages['@salmon/ui'] = ['packages/ui/nowhere']),
    field: 'resolve.packages.@salmon/ui',
  },
  {
    row: 'an alias with a missing key',
    change: (b) => delete b.resolve.aliases[0].to,
    field: 'resolve.aliases[0]',
  },
  {
    row: 'an alias with an empty prefix',
    change: (b) => (b.resolve.aliases[0].prefix = ''),
    field: 'resolve.aliases[0]',
  },
  {
    row: 'an alias in that is not a folder',
    change: (b) => (b.resolve.aliases[0].in = 'apps/nowhere'),
    field: 'resolve.aliases[0].in',
  },
  {
    row: 'an alias to that is not a folder',
    change: (b) => (b.resolve.aliases[1].to = 'apps/extension/nowhere'),
    field: 'resolve.aliases[1].to',
  },
  {
    row: 'entries not a mapping',
    change: (b) => b.rules.push({ ...DOORS, entries: 'x' }),
    field: 'rules.doors.entries',
  },
  {
    row: 'entries naming no area',
    change: (b) => b.rules.push({ ...DOORS, entries: { ghost: ['index.ts'] } }),
    field: 'rules.doors.entries.ghost',
  },
  {
    row: 'entries with an empty list',
    change: (b) => b.rules.push({ ...DOORS, entries: { shared: [] } }),
    field: 'rules.doors.entries.shared',
  },
  {
    row: 'an entry that is not a file the rules read',
    change: (b) => b.rules.push({ ...DOORS, entries: { shared: ['src/index.test.ts'] } }),
    field: 'rules.doors.entries.shared',
  },
  {
    row: 'imports within naming no area',
    change: (b) => b.rules.push({ ...DOORS, ...BAN_UI, within: ['ghost'] }),
    field: 'rules.doors.within',
  },
  {
    row: 'imports within naming an area twice',
    change: (b) => b.rules.push({ ...DOORS, ...BAN_UI, within: ['ui', 'ui'] }),
    field: 'rules.doors.within',
  },
  {
    row: 'imports except naming no area',
    change: (b) => b.rules.push({ ...DOORS, ...BAN_UI, except: ['ghost'] }),
    field: 'rules.doors.except',
  },
  {
    row: 'text except naming no area',
    change: (b) => (ruleOf(b, 'network-calls').except = ['shared-api', 'ghost']),
    field: 'rules.network-calls.except',
  },
  {
    row: 'text within naming no area',
    change: (b) => (ruleOf(b, 'backend-calls').within = ['ghost']),
    field: 'rules.backend-calls.within',
  },
  {
    row: 'imports within and except naming the same area',
    change: (b) => b.rules.push({ ...DOORS, ...BAN_UI, within: ['ui'], except: ['ui'] }),
    field: 'rules.doors.except',
  },
  {
    row: 'text within and except naming the same area',
    change: (b) => (ruleOf(b, 'backend-calls').within = ['shared-api']),
    field: 'rules.backend-calls.except',
  },
  {
    row: 'valuesFree without entries',
    change: (b) => b.rules.push({ ...DOORS, ...BAN_UI, valuesFree: ['shared'] }),
    field: 'rules.doors.valuesFree',
  },
  {
    row: 'valuesFree naming an area entries does not',
    change: (b) =>
      b.rules.push({ ...DOORS, entries: { shared: ['src/index.ts'] }, valuesFree: ['ui'] }),
    field: 'rules.doors.valuesFree',
  },
  {
    row: 'custom areas naming no area',
    change: (b) => (ruleOf(b, 'powerup-ids').areas = ['ghost']),
    field: 'rules.powerup-ids.areas',
  },
  {
    row: 'custom areas naming an area twice',
    change: (b) => (ruleOf(b, 'powerup-ids').areas = ['shared-powerups', 'shared-powerups']),
    field: 'rules.powerup-ids.areas',
  },
  {
    row: 'trace other than values',
    change: (b) => b.rules.push({ ...DOORS, ...BAN_UI, trace: 'names' }),
    field: 'rules.doors.trace',
  },
  {
    row: 'styles not a mapping',
    change: (b) => b.rules.push({ ...STYLED, styles: 'x' }),
    field: 'rules.names.styles',
  },
  {
    row: 'styles naming no area',
    change: (b) => b.rules.push({ ...STYLED, styles: { ghost: KEBAB } }),
    field: 'rules.names.styles.ghost',
  },
  {
    row: 'a style pattern that fails its examples',
    change: (b) =>
      b.rules.push({
        ...STYLED,
        styles: { shared: { pattern: '^a', matches: 'b', doesNotMatch: 'c' } },
      }),
    field: 'rules.names.styles.shared',
  },
  {
    row: 'a names rule with neither endings nor styles',
    change: (b) => {
      const { styles, ...rule } = STYLED;
      b.rules.push(rule);
    },
    field: 'rules.names',
  },
  {
    row: 'a names unless pattern that does not compile',
    change: (b) =>
      b.rules.push({ ...STYLED, unless: [{ pattern: '(', matches: 'x', doesNotMatch: 'y' }] }),
    field: 'rules.names.unless[0]',
  },
  {
    row: 'skip not a list of { entry, why }',
    change: (b) => (ruleOf(b, 'powerup-ids').skip = ['packages/shared/src/analytics/events.ts']),
    field: 'rules.powerup-ids.skip',
  },
  {
    row: 'a skip entry that is not a file the rules read',
    change: (b) =>
      (ruleOf(b, 'powerup-ids').skip = [
        { entry: 'packages/shared/src/analytics/events.test.ts', why: 'x' },
      ]),
    field: 'rules.powerup-ids.skip',
  },
  {
    row: 'a skip entry repeated',
    change: (b) => ruleOf(b, 'powerup-ids').skip.push(copy(ruleOf(b, 'powerup-ids').skip[0])),
    field: 'rules.powerup-ids.skip',
  },
  {
    row: 'a finder the script does not have',
    change: (b) => (ruleOf(b, 'powerup-ids').finder = 'other'),
    field: 'rules.powerup-ids.finder',
  },
];

for (const { row, change, field } of ROWS) {
  test(`format: ${row} is one ${field} finding`, () => {
    const blueprint = copy();
    change(blueprint);
    oneFinding(loadBlueprint(repo({}, blueprint)).errors, `architecture.yaml ${field}`, row);
  });
}

test('format: the Story 1 blueprint with every new field set has no finding', () => {
  const blueprint = plus(
    [
      { ...DOORS, entries: { shared: ['src/index.ts'] }, valuesFree: ['shared'], within: ['ui'] },
      { ...DOORS, id: 'reach', label: 'reach', ...BAN_UI, trace: 'values' },
      {
        ...STYLED,
        unless: [{ pattern: '\\.native\\.tsx?$', matches: 'a.native.ts', doesNotMatch: 'a.ts' }],
      },
    ],
    {}
  );
  ruleOf(blueprint, 'backend-calls').within = ['shared'];
  assert.deepEqual(loadBlueprint(repo({}, blueprint)).errors, []);
});

// T005: the new rule fields (data-model.md "New rule fields").

const SHARED_A = {
  'packages/shared/src/index.ts': "export * from './utils/a';\n",
  'packages/shared/src/utils/a.ts': 'export const a = 1;\n',
};

test('imports entries: from outside an area, an import reaches only its listed files, however written', () => {
  const blueprint = plus([{ ...DOORS, entries: { shared: ['src/index.ts'] } }]);
  const files = {
    ...SHARED_A,
    'packages/shared/src/utils/b.ts': "import { a } from './a';\n",
    'packages/ui/src/one.ts': "import { a } from '@salmon/shared';\n",
    'packages/ui/src/two.ts': "import { a } from '@salmon/shared/utils/a';\n",
    'apps/mobile/src/three.ts': "import { a } from '../../../packages/shared/src/utils/a';\n",
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'door: apps/mobile/src/three.ts -> packages/shared/src/utils/a.ts',
    'door: packages/ui/src/two.ts -> packages/shared/src/utils/a.ts',
  ]);
});

test('imports within: only files in the listed areas are judged', () => {
  const blueprint = plus([
    { ...DOORS, bans: [{ from: 'shared', to: ['ui'] }], within: ['shared-api'] },
  ]);
  const files = {
    'packages/ui/src/kit.ts': 'export const k = 1;\n',
    'packages/shared/src/api/a.ts': "import { k } from '@salmon/ui/kit';\n",
    'packages/shared/src/utils/b.ts': "import { k } from '@salmon/ui/kit';\n",
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'door: packages/shared/src/api/a.ts -> packages/ui/src/kit.ts',
  ]);
});

test('imports except: files in the listed areas are not judged', () => {
  const blueprint = plus([
    { ...DOORS, bans: [{ from: 'shared', to: ['ui'] }], except: ['shared-api'] },
  ]);
  const files = {
    'packages/ui/src/kit.ts': 'export const k = 1;\n',
    'packages/shared/src/api/a.ts': "import { k } from '@salmon/ui/kit';\n",
    'packages/shared/src/utils/b.ts': "import { k } from '@salmon/ui/kit';\n",
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'door: packages/shared/src/utils/b.ts -> packages/ui/src/kit.ts',
  ]);
});

test('imports except inside within: an import into the excepted area from outside it is still judged', () => {
  const blueprint = plus([
    {
      ...DOORS,
      entries: { 'shared-api': ['index.ts'], 'shared-blockchain': ['index.ts'] },
      within: ['shared'],
      except: ['shared-api'],
    },
  ]);
  const files = {
    'packages/shared/src/api/index.ts': EMPTY,
    'packages/shared/src/api/client.ts': 'export const c = 1;\n',
    'packages/shared/src/api/a.ts': "import { d } from '../blockchain/deep';\n",
    'packages/shared/src/blockchain/index.ts': EMPTY,
    'packages/shared/src/blockchain/deep.ts': 'export const d = 1;\n',
    'packages/shared/src/blockchain/b.ts': "import { c } from '../api/client';\n",
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'door: packages/shared/src/blockchain/b.ts -> packages/shared/src/api/client.ts',
  ]);
});

test('grownLists: an area added to the except of an imports rule is a new exemption', () => {
  assert.deepEqual(
    grownAfter((b) => ruleOf(b, 'folder-index').except.push('shared-kit')),
    ['folder-index except: shared-kit']
  );
});

test('imports valuesFree: a value import into the area is not judged, a type-only one is', () => {
  const blueprint = plus([
    { ...DOORS, entries: { 'shared-api': ['index.ts'] }, valuesFree: ['shared-api'] },
  ]);
  const files = {
    'packages/shared/src/api/client.ts': 'export const c = 1;\nexport type C = number;\n',
    'packages/shared/src/utils/v.ts': "import { c } from '../api/client';\n",
    'packages/shared/src/utils/t.ts': "import type { C } from '../api/client';\n",
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'door: packages/shared/src/utils/t.ts -> packages/shared/src/api/client.ts',
  ]);
});

const TRACED = {
  'packages/shared/src/api/client.ts':
    'export const getRemote = () => 1;\nexport interface Thing {\n  id: string;\n}\n',
  'packages/shared/src/api/index.ts': "export * from './client';\n",
  'packages/shared/src/utils/index.ts':
    "export { getRemote as getThing } from '../api';\nexport const local = 1;\n",
  'packages/ui/src/a.ts': "import { getThing, local } from '@salmon/shared/utils';\n",
  'packages/ui/src/b.ts':
    "import { Thing } from '@salmon/shared/api';\nimport { type Thing as T2 } from '@salmon/shared/api';\n",
  'packages/ui/src/c.ts': "import type { Thing } from '@salmon/shared/api';\n",
};

test('imports trace: values: a value name is judged where it is declared, through export * and export { x as y } from', () => {
  const traced = plus([{ ...DOORS, bans: [{ from: 'ui', to: ['shared-api'] }], trace: 'values' }]);
  assert.deepEqual(firstLines(check(repo(TRACED, traced))), [
    'door: packages/ui/src/a.ts -> packages/shared/src/api/client.ts',
  ]);
  const untraced = plus([{ ...DOORS, bans: [{ from: 'ui', to: ['shared-api'] }] }]);
  assert.deepEqual(firstLines(check(repo(TRACED, untraced))), [
    'door: packages/ui/src/b.ts -> packages/shared/src/api/index.ts',
    'door: packages/ui/src/c.ts -> packages/shared/src/api/index.ts',
  ]);
});

test('importModel: declarers follows re-exports to the declaring file, and a type declares no value', () => {
  const root = repo(TRACED);
  const model = importModel(root, loadBlueprint(root).blueprint);
  assert.deepEqual(model.declarers('packages/shared/src/utils/index.ts', 'getThing'), [
    'packages/shared/src/api/client.ts',
  ]);
  assert.deepEqual(model.declarers('packages/shared/src/utils/index.ts', 'local'), [
    'packages/shared/src/utils/index.ts',
  ]);
  assert.deepEqual(model.declarers('packages/shared/src/api/index.ts', 'Thing'), []);
});

test('a ban never judges an import whose file is inside the ban target', () => {
  const blueprint = plus(
    [{ ...DOORS, bans: [{ from: 'extension', to: ['extension-entrypoints'] }] }],
    {
      'extension-entrypoints': { path: 'apps/extension/src/entrypoints', purpose: 'x' },
    }
  );
  const files = {
    'apps/extension/src/entrypoints/popup/main.tsx': "import { App } from './App';\n",
    'apps/extension/src/entrypoints/popup/App.tsx': 'export const App = 1;\n',
    'apps/extension/src/pages/home.tsx': "import { App } from '../entrypoints/popup/App';\n",
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'door: apps/extension/src/pages/home.tsx -> apps/extension/src/entrypoints/popup/App.tsx',
  ]);
});

const CONSOLE = {
  id: 'console',
  kind: 'text',
  label: 'console',
  ...RULE,
  match: [
    { pattern: 'console\\.log\\(', matches: 'console.log(x);', doesNotMatch: 'console.error(x);' },
  ],
};
const LOGS = {
  'packages/shared/src/api/a.ts': "console.log('a');\n",
  'packages/shared/src/utils/b.ts': "console.log('b');\n",
};

test('text within: only files in the listed areas are judged', () => {
  const blueprint = plus([{ ...CONSOLE, within: ['shared-api'] }]);
  assert.deepEqual(firstLines(check(repo(LOGS, blueprint))), [
    'console: packages/shared/src/api/a.ts',
  ]);
});

test('text except: files in the listed areas are not judged', () => {
  const blueprint = plus([{ ...CONSOLE, except: ['shared-api'] }]);
  assert.deepEqual(firstLines(check(repo(LOGS, blueprint))), [
    'console: packages/shared/src/utils/b.ts',
  ]);
});

const HOOKS_STYLE = {
  pattern: '^use[A-Z][A-Za-z0-9]*\\.tsx?$',
  matches: 'useBalance.ts',
  doesNotMatch: 'persistedStore.ts',
};

test('names styles: the deepest styled area wins, and the item carries the suggested name', () => {
  const blueprint = plus([{ ...STYLED, styles: { shared: KEBAB, 'shared-hooks': HOOKS_STYLE } }], {
    'shared-hooks': { path: 'packages/shared/src/hooks', purpose: 'x' },
  });
  const files = {
    'packages/shared/src/utils/accountFactory.ts': EMPTY,
    'packages/shared/src/utils/TokenList.tsx': EMPTY,
    'packages/shared/src/utils/fine-name.ts': EMPTY,
    'packages/shared/src/hooks/useBalance.ts': EMPTY,
    'packages/shared/src/hooks/persistedStore.ts': EMPTY,
    'packages/shared/src/index.ts': EMPTY,
    'packages/ui/src/AnyName.tsx': EMPTY,
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'name: packages/shared/src/hooks/persistedStore.ts -> persisted-store.ts',
    'name: packages/shared/src/utils/TokenList.tsx -> token-list.tsx',
    'name: packages/shared/src/utils/accountFactory.ts -> account-factory.ts',
  ]);
});

test('names unless: a base name that matches is not judged', () => {
  const blueprint = plus([
    {
      ...STYLED,
      unless: [{ pattern: '\\.native\\.tsx?$', matches: 'a.native.ts', doesNotMatch: 'a.ts' }],
    },
  ]);
  const files = {
    'packages/shared/src/utils/fastCrypto.native.ts': EMPTY,
    'packages/shared/src/utils/fastCrypto.ts': EMPTY,
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'name: packages/shared/src/utils/fastCrypto.ts -> fast-crypto.ts',
  ]);
});

test('the page renders entries, within, except, valuesFree, styles, unless and a custom rule', () => {
  const blueprint = plus(
    [
      { ...DOORS, entries: { shared: ['src/index.ts'] }, valuesFree: ['shared'], within: ['ui'] },
      {
        ...STYLED,
        unless: [{ pattern: '\\.native\\.tsx?$', matches: 'a.native.ts', doesNotMatch: 'a.ts' }],
      },
    ],
    {}
  );
  const page = renderRules(blueprint);
  assert.equal(page, renderRules(copy(blueprint)));
  assert.ok(page.includes('| Area | Entries |'));
  assert.ok(page.includes('| `shared` | `packages/shared/src/index.ts` |'));
  assert.ok(page.includes('| Area | File names match | Matches | Does not match |'));
  assert.ok(page.includes('`\\.native\\.tsx?$`'));
  assert.ok(page.includes("Found by the script's `powerupIds` finder"));
  assert.ok(page.includes('`packages/shared/src/analytics/events.ts`'));
  for (const name of ['`shared-api`', '`ui`']) assert.ok(page.includes(name));
  assert.ok(!page.includes('@salmon/'), 'resolve is not rendered');
});

// T006: the three custom finders.

test('powerupIds reads its directory from areas and its closed-list owner from skip', () => {
  const blueprint = withRule('powerup-ids', {
    areas: ['shared-addons'],
    skip: [
      { entry: 'apps/extension/src/pages/owner.tsx', why: 'A closed list with its own test.' },
    ],
  });
  blueprint.areas['shared-addons'] = { path: 'packages/shared/src/addons', purpose: 'x' };
  const imports =
    "import { POWERUPS_ENABLED } from '../../../../packages/shared/src/addons';\nexport const on = POWERUPS_ENABLED;\n";
  const written = `${imports}export const page = (id: string) => (id === 'payments' ? 1 : 0);\n`;
  const root = repo(
    {
      'packages/shared/tsconfig.json': TSCONFIG,
      'apps/extension/tsconfig.json': TSCONFIG,
      ...manifests('packages/shared/src/addons'),
      'packages/shared/src/addons/index.ts': 'export const POWERUPS_ENABLED = true;\n',
      'apps/extension/src/pages/owner.tsx': written,
      'apps/extension/src/pages/bodies.tsx': written,
    },
    blueprint
  );
  assert.deepEqual(powerupFindings(root), [
    'powerup id: apps/extension/src/pages/bodies.tsx payments (line 3)',
  ]);
});

test('componentFolders reports the missing main file or index of each folder', () => {
  const blueprint = plus(
    [
      {
        id: 'folders',
        kind: 'custom',
        label: 'component folder',
        ...RULE,
        finder: 'componentFolders',
        areas: ['ui-components'],
      },
    ],
    { 'ui-components': { path: 'packages/ui/src/components', purpose: 'x' } }
  );
  const files = {
    'packages/ui/src/components/Button/Button.tsx': EMPTY,
    'packages/ui/src/components/Button/index.ts': EMPTY,
    'packages/ui/src/components/Card/index.ts': EMPTY,
    'packages/ui/src/components/Sheet/Sheet.tsx': EMPTY,
    'packages/ui/src/components/__tests__/x.test.tsx': EMPTY,
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'component folder: packages/ui/src/components/Card: Card.tsx',
    'component folder: packages/ui/src/components/Sheet: index.ts',
  ]);
});

test('twoWayPairs reports each pair once with sorted names, type-only statements counted', () => {
  const blueprint = plus(
    [
      {
        id: 'pairs',
        kind: 'custom',
        label: 'two-way folder pair',
        ...RULE,
        finder: 'twoWayPairs',
        areas: ['shared-utils', 'shared-types', 'shared-api'],
      },
    ],
    {
      'shared-utils': { path: 'packages/shared/src/utils', purpose: 'x' },
      'shared-types': { path: 'packages/shared/src/types', purpose: 'x' },
    }
  );
  const files = {
    'packages/shared/src/utils/a.ts': "import type { T } from '../types/t';\nexport const a = 1;\n",
    'packages/shared/src/types/t.ts': "import { a } from '../utils/a';\nexport type T = number;\n",
    'packages/shared/src/api/x.ts': "import { a } from '../utils/a';\n",
  };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'two-way folder pair: shared-types <-> shared-utils',
  ]);
});

// T007: the resolution table (data-model.md "Resolution").

test('importModel resolves each specifier to a repository file, or to nothing', () => {
  const root = repo({
    'packages/shared/src/index.ts': EMPTY,
    'packages/shared/src/utils/a.ts': EMPTY,
    'apps/mobile/hooks/useC.ts': EMPTY,
    'apps/mobile/src/solana.ts': EMPTY,
    'apps/mobile/src/e.ts': EMPTY,
    'apps/mobile/src/f.ts': EMPTY,
    'apps/mobile/src/g.ts': 'export type G = number;\n',
    'apps/mobile/src/h.ts': EMPTY,
    'apps/extension/src/lib/x.ts': EMPTY,
    'packages/assets/src/fonts/x.ttf': '',
    'apps/mobile/src/n.txt': '',
    'apps/mobile/src/screen.tsx': [
      "import { a } from '../../../packages/shared/src/utils/a';",
      "import { b } from '@salmon/shared';",
      "import { c } from '@/hooks/useC';",
      "import { d } from './solana.js';",
      "const e = require('./e');",
      "const f = await import('./f');",
      "type G = import('./g').G;",
      "// import { h } from './h';",
      "import React from 'react';",
      "import font from '@salmon/assets/src/fonts/x.ttf';",
      'const t = require(`./h`);',
      'type U = import(`./g`).G;',
      "import raw from './n.txt?raw';",
      '',
    ].join('\n'),
    'apps/extension/src/pages/p.tsx': "import { x } from '@/lib/x';\n",
  });
  const model = importModel(root, loadBlueprint(root).blueprint);
  const of = (file) =>
    model.statements
      .filter((statement) => statement.file === file)
      .map(({ line, specifier, target, typeOnly }) => [line, specifier, target, typeOnly]);
  assert.deepEqual(of('apps/mobile/src/screen.tsx'), [
    [1, '../../../packages/shared/src/utils/a', 'packages/shared/src/utils/a.ts', false],
    [2, '@salmon/shared', 'packages/shared/src/index.ts', false],
    [3, '@/hooks/useC', 'apps/mobile/hooks/useC.ts', false],
    [4, './solana.js', 'apps/mobile/src/solana.ts', false],
    [5, './e', 'apps/mobile/src/e.ts', false],
    [6, './f', 'apps/mobile/src/f.ts', false],
    [7, './g', 'apps/mobile/src/g.ts', true],
    [9, 'react', null, false],
    [10, '@salmon/assets/src/fonts/x.ttf', 'packages/assets/src/fonts/x.ttf', false],
    [11, './h', 'apps/mobile/src/h.ts', false],
    [12, './g', 'apps/mobile/src/g.ts', true],
    [13, './n.txt?raw', 'apps/mobile/src/n.txt', false],
  ]);
  assert.deepEqual(of('apps/extension/src/pages/p.tsx'), [
    [1, '@/lib/x', 'apps/extension/src/lib/x.ts', false],
  ]);
  assert.equal(model.resolve('apps/mobile/src/screen.tsx', './h'), 'apps/mobile/src/h.ts');
});

test('a commented import does not count', () => {
  const blueprint = plus([{ ...DOORS, bans: [{ from: 'ui', to: ['mobile'] }] }]);
  const files = {
    'apps/mobile/src/m.ts': EMPTY,
    'packages/ui/src/k.ts':
      "// import { m } from '../../../apps/mobile/src/m';\n/* import '@salmon/mobile/src/m'; */\n",
  };
  assert.deepEqual(check(repo(files, blueprint)), []);
});

// T008: the page and the command line.

test('two renders of the Story 1 blueprint are byte-identical', () => {
  const root = repo();
  assert.equal(renderRules(loadBlueprint(root).blueprint), renderRules(BLUEPRINT));
  assert.equal(renderRules(BLUEPRINT), renderRules(copy()));
});

const namesPage = (stderr) => {
  assert.ok(stderr.includes('docs/ARCHITECTURE-RULES.md'), stderr);
  assert.ok(stderr.includes('pnpm generate:architecture'), stderr);
};

test('CLI: a stale page, a hand-edited page and a missing page each fail naming the page and the command', () => {
  const stale = pagedRepo();
  writeFileSync(
    path.join(stale, 'architecture.yaml'),
    dump(withRule('backend-calls', { fix: 'Other fix.' }))
  );
  const edited = pagedRepo();
  appendFileSync(path.join(edited, PAGE), '\nx\n');
  const missing = pagedRepo();
  rmSync(path.join(missing, PAGE));
  for (const dir of [stale, edited, missing]) {
    const { status, stderr } = cli(dir);
    assert.equal(status, 1);
    namesPage(stderr);
  }
});

test('CLI --write writes nothing while the blueprint has a finding', () => {
  const dir = repo({}, { ...copy(), version: 2 });
  const { status, stderr } = cli(dir, '--write');
  assert.equal(status, 1);
  assert.ok(stderr.trimEnd().endsWith('architecture: 1 finding(s), nothing written.'), stderr);
  assert.ok(!existsSync(path.join(dir, PAGE)));
});

test('the clean summary line lists the rules by label, and --no-types ends with the skipped rule', () => {
  const lists2 = withRule(
    'network-calls',
    { exceptions: ['apps/mobile/src/a.ts', 'apps/mobile/src/b.ts'] },
    withRule('backend-calls', { exceptions: ['packages/ui/src/a.ts', 'packages/ui/src/b.ts'] })
  );
  assert.equal(
    summaryLine(lists2),
    'architecture: no new finding (2 backend call outside api, 2 network call and 0 powerup id entries left to fix)'
  );
  assert.equal(
    summaryLine(lists2, { types: false }),
    'architecture: no new finding (2 backend call outside api, 2 network call and 0 powerup id entries left to fix; the Powerup-id rule was skipped, CI runs it)'
  );
  const dir = pagedRepo();
  const { status, stdout } = cli(dir, '--no-types');
  assert.equal(status, 0);
  assert.equal(stdout.trim(), summaryLine(BLUEPRINT, { types: false }));
});

const GROWN_BASE = () => plus([{ ...DOORS, entries: { shared: ['src/index.ts'] } }, { ...STYLED }]);
const GROWN_HEAD = () => {
  const head = GROWN_BASE();
  ruleOf(head, 'doors').valuesFree = ['shared'];
  ruleOf(head, 'names').unless = [
    { pattern: '\\.native\\.tsx?$', matches: 'a.native.ts', doesNotMatch: 'a.ts' },
  ];
  return head;
};

test('grownLists: valuesFree, a custom skip entry and a names unless pattern are lists of exemptions', () => {
  const base = GROWN_BASE();
  ruleOf(base, 'powerup-ids').skip = [];
  assert.deepEqual(grownLists(base, GROWN_HEAD()), [
    'powerup-ids skip: packages/shared/src/analytics/events.ts',
    'doors valuesFree: shared',
    'names unless: \\.native\\.tsx?$',
  ]);
});

test('CLI --grown-since: 0 on an equal copy, 1 naming <list>: <entry> for each new entry, 1 when it cannot tell', () => {
  const dir = repo({}, GROWN_HEAD());
  const base = path.join(dir, 'base.yaml');
  writeFileSync(base, dump(GROWN_HEAD()));
  const same = cli(dir, '--grown-since', base);
  assert.equal(same.status, 0);
  assert.ok(same.stdout.includes('architecture: no list of exemptions grew.'));

  const earlier = GROWN_BASE();
  ruleOf(earlier, 'powerup-ids').skip = [];
  writeFileSync(base, dump(earlier));
  const grew = cli(dir, '--grown-since', base);
  assert.equal(grew.status, 1);
  for (const line of [
    'powerup-ids skip: packages/shared/src/analytics/events.ts',
    'doors valuesFree: shared',
    'names unless: \\.native\\.tsx?$',
  ])
    assert.ok(grew.stderr.includes(line), grew.stderr);

  writeFileSync(base, 'rules: [unclosed');
  assert.match(cli(dir, '--grown-since', base).stderr, /cannot read the earlier blueprint/);
  writeFileSync(base, '- a list');
  assert.match(cli(dir, '--grown-since', base).stderr, /not a mapping/);
  const unreadable = cli(dir, '--grown-since', path.join(dir, 'missing.yaml'));
  assert.equal(unreadable.status, 1);
  assert.match(unreadable.stderr, /cannot read the earlier blueprint/);
});

// Review fixes.

test('format: a powerupIds rule names exactly one area', () => {
  const none = copy();
  delete ruleOf(none, 'powerup-ids').areas;
  oneFinding(loadBlueprint(repo({}, none)).errors, 'architecture.yaml rules.powerup-ids.areas');
  const two = withRule('powerup-ids', { areas: ['shared-powerups', 'shared-api'] });
  oneFinding(loadBlueprint(repo({}, two)).errors, 'architecture.yaml rules.powerup-ids.areas');
});

test('powerupIds: an area that holds no manifest with an id is a finding naming the rule and the area, with or without types', () => {
  const blueprint = withRule('powerup-ids', { areas: ['shared-api'] });
  const root = repo({ 'packages/shared/src/api/scaffold/manifest.ts': null }, blueprint);
  for (const types of [true, false]) {
    const errors = check(root, loadBlueprint(root), { types });
    assert.equal(errors.length, 1, errors.join('\n'));
    assert.match(errors[0], /^architecture\.yaml rules\.powerup-ids\.areas: .*shared-api/);
  }
});

test('a folder named test inside a root is judged, directly under the root as well as nested', () => {
  const nested = repo({ 'apps/mobile/src/screens/test/x.ts': 'await fetch(url);\n' });
  assert.deepEqual(firstLines(check(nested)), ['network call: apps/mobile/src/screens/test/x.ts']);
  const top = repo({ 'apps/mobile/src/test/x.ts': 'await fetch(url);\n' });
  oneFinding(
    loadBlueprint(top).errors,
    'architecture.yaml outside: apps/mobile/src/test is in neither'
  );
});

test('format: resolve is required', () => {
  const blueprint = copy();
  delete blueprint.resolve;
  oneFinding(loadBlueprint(repo({}, blueprint)).errors, 'architecture.yaml resolve');
});

test('a repository specifier that names no file is a finding; a third-party one is not', () => {
  const root = repo({
    'apps/mobile/src/a.ts':
      "import x from './missing';\nimport y from '@salmon/shared/nowhere';\nimport z from '@/nowhere';\nimport React from 'react';\n",
  });
  assert.deepEqual(firstLines(check(root)), [
    'unresolved import: apps/mobile/src/a.ts -> ./missing',
    'unresolved import: apps/mobile/src/a.ts -> @/nowhere',
    'unresolved import: apps/mobile/src/a.ts -> @salmon/shared/nowhere',
  ]);
});

test('CLI --grown-since: an area added to a text rule except is a new exemption', () => {
  const dir = repo();
  const base = path.join(dir, 'base.yaml');
  writeFileSync(base, dump(withRule('network-calls', { except: ['shared-api'] })));
  const grew = cli(dir, '--grown-since', base);
  assert.equal(grew.status, 1);
  assert.ok(grew.stderr.includes('network-calls except: shared-blockchain'), grew.stderr);
});

test("the repository's own blueprint loads clean, its Powerup area holds manifests, and its page is fresh", () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const loaded = loadBlueprint(root);
  assert.deepEqual(loaded.errors, []);
  const { blueprint } = loaded;
  assert.ok(!blueprint.files.skip.folders.includes('test'));
  const [area, ...more] = ruleOf(blueprint, 'powerup-ids').areas;
  assert.deepEqual(more, []);
  const dir = path.join(root, blueprint.areas[area].path);
  const ids = readdirSync(dir)
    .map((name) => path.join(dir, name, 'manifest.ts'))
    .filter(existsSync)
    .filter((file) => /^\s*id:\s*['"][^'"]+['"]/m.test(readFileSync(file, 'utf8')));
  assert.ok(ids.length > 0);
  assert.deepEqual(freshness(root, blueprint), []);
  const page = readFileSync(path.join(root, PAGE), 'utf8');
  assert.equal(renderRules(blueprint), page);
  assert.equal(renderRules(loadBlueprint(root).blueprint), page);
});

// Story 2: each rule is taken by its id from the repository's architecture.yaml.

const realRule = (id) => {
  const rule = REAL.rules.find((item) => item.id === id);
  assert.ok(rule, `${id} is not a rule of architecture.yaml`);
  return rule;
};

/** Findings of `check` under rule `id` alone, on `files`, with the real rule and none of its lists added to the fixture. */
const findingsOf = (id, files) => {
  const rule = { ...realRule(id), exceptions: [] };
  delete rule.allowed;
  const blueprint = copy();
  const at = blueprint.rules.findIndex((item) => item.id === id);
  if (at === -1) blueprint.rules.push(copy(rule));
  else blueprint.rules[at] = copy(rule);
  return firstLines(check(repo(files, blueprint))).filter((line) =>
    line.startsWith(`${rule.label}: `)
  );
};

test('workspaces: an import across a banned workspace is a finding however the path is written', () => {
  const files = {
    'packages/ui/src/index.ts': EMPTY,
    'packages/ui/src/x.ts': EMPTY,
    'packages/shared/src/rel.ts': "import { x } from '../../ui/src/x';\n",
    'packages/shared/src/pkg.ts': "import { y } from '@salmon/ui';\n",
    'packages/shared/src/utils/mobile.ts':
      "import { m } from '../../../../apps/mobile/src/screens/m';\n",
    'packages/shared/src/utils/extension.ts':
      "import { e } from '../../../../apps/extension/src/pages/e';\n",
    'packages/shared/src/utils/assets.ts': "import { a } from '@salmon/assets';\n",
    'packages/ui/src/utils/mobile.ts':
      "import { m } from '../../../../apps/mobile/src/screens/m';\n",
    'packages/ui/src/utils/extension.ts':
      "import { e } from '../../../../apps/extension/src/pages/e';\n",
    'packages/ui/src/utils/assets.ts': "import { a } from '@salmon/assets';\n",
    'apps/mobile/src/screens/m.ts': EMPTY,
    'apps/mobile/src/screens/ui.ts': "import { x } from '@salmon/ui';\n",
    'apps/mobile/src/screens/extension.ts': "import { e } from '../../../extension/src/pages/e';\n",
    'apps/extension/src/pages/e.ts': EMPTY,
    'apps/extension/src/pages/mobile.ts': "import { m } from '../../../mobile/src/screens/m';\n",
    'packages/assets/src/index.ts': EMPTY,
    'packages/assets/src/fonts/shared.ts': "import { s } from '@salmon/shared';\n",
    'packages/assets/src/fonts/ui.ts': "import { x } from '@salmon/ui';\n",
    'packages/assets/src/fonts/mobile.ts':
      "import { m } from '../../../../apps/mobile/src/screens/m';\n",
    'packages/assets/src/fonts/extension.ts':
      "import { e } from '../../../../apps/extension/src/pages/e';\n",
    'packages/shared/src/index.ts': EMPTY,
  };
  const target = {
    ui: 'packages/ui/src/index.ts',
    mobile: 'apps/mobile/src/screens/m.ts',
    extension: 'apps/extension/src/pages/e.ts',
    assets: 'packages/assets/src/index.ts',
  };
  const edge = (file, to) => `workspace import: ${file} -> ${to}`;
  assert.deepEqual(
    findingsOf('workspaces', files).sort(),
    [
      edge('packages/shared/src/rel.ts', 'packages/ui/src/x.ts'),
      edge('packages/shared/src/pkg.ts', target.ui),
      edge('packages/shared/src/utils/mobile.ts', target.mobile),
      edge('packages/shared/src/utils/extension.ts', target.extension),
      edge('packages/shared/src/utils/assets.ts', target.assets),
      edge('packages/ui/src/utils/mobile.ts', target.mobile),
      edge('packages/ui/src/utils/extension.ts', target.extension),
      edge('packages/ui/src/utils/assets.ts', target.assets),
      edge('apps/mobile/src/screens/ui.ts', target.ui),
      edge('apps/mobile/src/screens/extension.ts', target.extension),
      edge('apps/extension/src/pages/mobile.ts', target.mobile),
      edge('packages/assets/src/fonts/shared.ts', 'packages/shared/src/index.ts'),
      edge('packages/assets/src/fonts/ui.ts', target.ui),
      edge('packages/assets/src/fonts/mobile.ts', target.mobile),
      edge('packages/assets/src/fonts/extension.ts', target.extension),
    ].sort()
  );
});

test('workspaces: imports in the allowed directions pass', () => {
  const files = {
    'packages/shared/src/index.ts': EMPTY,
    'packages/ui/src/index.ts': "import { s } from '@salmon/shared';\n",
    'packages/assets/src/index.ts': EMPTY,
    'apps/mobile/src/screens/m.ts':
      "import { s } from '@salmon/shared';\nimport { a } from '@salmon/assets';\n",
    'apps/extension/src/pages/e.ts':
      "import { x } from '@salmon/ui';\nimport { a } from '@salmon/assets';\n",
  };
  assert.deepEqual(findingsOf('workspaces', files), []);
});

test('entry-folders: a mobile file importing a route file is a finding; an entrypoint importing its own folder passes', () => {
  const files = {
    'apps/mobile/app/(app)/home.tsx': 'export const Home = 1;\n',
    'apps/mobile/src/screens/a.tsx': "import { Home } from '../../app/(app)/home';\n",
    'apps/extension/src/entrypoints/popup/main.tsx': "import { App } from './App';\n",
    'apps/extension/src/entrypoints/popup/App.tsx': 'export const App = 1;\n',
    'apps/extension/src/pages/home.tsx': "import { App } from '../entrypoints/popup/App';\n",
  };
  assert.deepEqual(findingsOf('entry-folders', files), [
    'entry folder import: apps/extension/src/pages/home.tsx -> apps/extension/src/entrypoints/popup/App.tsx',
    'entry folder import: apps/mobile/src/screens/a.tsx -> apps/mobile/app/(app)/home.tsx',
  ]);
});

test('screen-network: fetch in a mobile route is a finding; the same in a shared hook passes', () => {
  const files = {
    'apps/mobile/app/(app)/home.tsx': 'const res = await fetch(url);\n',
    'packages/shared/src/hooks/usePrice.ts': 'const res = await fetch(url);\n',
  };
  assert.deepEqual(findingsOf('screen-network', files), [
    'network call in a screen: apps/mobile/app/(app)/home.tsx',
  ]);
});

test('mobile-context-names: a context file named another way is a finding; a context and the index pass', () => {
  const files = {
    'apps/mobile/src/contexts/sendFlow.ts': EMPTY,
    'apps/mobile/src/contexts/SendFlowContext.tsx': EMPTY,
    'apps/mobile/src/contexts/index.ts': EMPTY,
    'apps/mobile/src/contexts/placeholder.ts': null,
  };
  const found = findingsOf('mobile-context-names', files);
  assert.equal(found.length, 1, found.join('\n'));
  assert.ok(
    found[0].startsWith('mobile context name: apps/mobile/src/contexts/sendFlow.ts'),
    found[0]
  );
});

// Review fixes: every network spelling, in every screen area, against the real rules.

/** One file per spelling of a network call; each spelling hits exactly one match pattern. */
const SPELLINGS = {
  fetch: 'const res = await fetch(url);\n',
  windowFetch: 'const res = await window.fetch(url);\n',
  globalFetch: 'const res = await globalThis.fetch(url);\n',
  selfFetch: 'const res = await self.fetch(url);\n',
  axiosImport: "import axios from 'axios';\n",
  axiosRequire: "const axios = require('axios');\n",
  axiosDynamic: "const axios = await import('axios');\n",
  xhr: 'const request = new XMLHttpRequest();\n',
  xhrSpaced: 'const request = new  XMLHttpRequest();\n',
};
const SCREEN_AREAS = {
  'mobile-routes': 'apps/mobile/app/(app)',
  'mobile-components': 'apps/mobile/src/components/Price',
  'ui-components': 'packages/ui/src/components/Price',
  'extension-pages': 'apps/extension/src/pages',
};

test('screen-network: every network spelling and the backend client is a finding in each screen area', () => {
  const spellings = { ...SPELLINGS, client: 'await apiClient.get(url);\n' };
  const files = {};
  for (const folder of Object.values(SCREEN_AREAS))
    for (const [name, text] of Object.entries(spellings)) files[`${folder}/${name}.ts`] = text;
  files['apps/mobile/app/(app)/method.ts'] =
    'query.refetch(); prefetch(x); store.fetch(url); $fetch(x);\n';
  const expected = Object.keys(files)
    .filter((file) => !file.endsWith('/method.ts'))
    .map((file) => `network call in a screen: ${file}`)
    .sort();
  assert.deepEqual(findingsOf('screen-network', files).sort(), expected);
});

test('network-calls: every network spelling outside api and blockchain is a finding; a method named fetch is not', () => {
  const files = {};
  for (const [name, text] of Object.entries(SPELLINGS))
    files[`packages/shared/src/utils/${name}.ts`] = text;
  files['packages/shared/src/utils/method.ts'] =
    'query.refetch(); prefetch(x); store.fetch(url); $fetch(x);\n';
  files['packages/shared/src/api/inside.ts'] = SPELLINGS.fetch;
  files['packages/shared/src/blockchain/inside.ts'] = SPELLINGS.fetch;
  const expected = Object.keys(SPELLINGS)
    .map((name) => `network call: packages/shared/src/utils/${name}.ts`)
    .sort();
  assert.deepEqual(findingsOf('network-calls', files).sort(), expected);
});

test('network-calls: a network call in shared analytics passes; the same call one folder over is a finding', () => {
  const files = {
    'packages/shared/src/analytics/transport.ts': SPELLINGS.fetch,
    'packages/shared/src/storage/transport.ts': SPELLINGS.fetch,
  };
  assert.deepEqual(findingsOf('network-calls', files), [
    'network call: packages/shared/src/storage/transport.ts',
  ]);
});

test('mobile-context-names: a provider passes, any other name in contexts is a finding, twins are not judged', () => {
  const files = {
    'apps/mobile/src/contexts/SendFlowProvider.tsx': EMPTY,
    'apps/mobile/src/contexts/SendFlowContext.native.tsx': EMPTY,
    'apps/mobile/src/contexts/SendFlowContext.off.tsx': EMPTY,
    'apps/mobile/src/contexts/index.ts': EMPTY,
    'apps/mobile/src/contexts/types.ts': EMPTY,
    'apps/mobile/src/contexts/FooContext.ts': EMPTY,
    'apps/mobile/src/contexts/placeholder.ts': null,
  };
  assert.deepEqual(findingsOf('mobile-context-names', files), [
    'mobile context name: apps/mobile/src/contexts/FooContext.ts',
    'mobile context name: apps/mobile/src/contexts/types.ts',
  ]);
  const [error] = check(repo(files, plus([realRule('mobile-context-names')]))).filter((line) =>
    line.startsWith('mobile context name: ')
  );
  assert.equal(error.split('\n')[1], `  ${realRule('mobile-context-names').fix}`);
});

test('names styles: a suggested name the rule would still refuse is not shown', () => {
  const blueprint = plus([{ ...STYLED, styles: { 'shared-hooks': { ...HOOKS_STYLE } } }]);
  const files = { 'packages/shared/src/hooks/persistedStore.ts': EMPTY };
  assert.deepEqual(firstLines(check(repo(files, blueprint))), [
    'name: packages/shared/src/hooks/persistedStore.ts',
  ]);
});

test('coverage: a new workspace with code and no root is a files.roots finding', () => {
  const root = repo({ 'packages/newpkg/src/a.ts': "import { x } from '@salmon/ui';\n" });
  oneFinding(
    loadBlueprint(root).errors,
    'architecture.yaml files.roots: packages/newpkg holds files the rules read and no root.'
  );
});

test('coverage: a new top-level folder of an app with code is an outside finding', () => {
  for (const [file, text] of [
    ['apps/mobile/lib/a.ts', "import { x } from '@salmon/ui/src/x';\n"],
    ['apps/extension/lib/a.ts', "import { m } from '@salmon/mobile/src/m';\n"],
  ]) {
    const folder = path.posix.dirname(file);
    oneFinding(
      loadBlueprint(repo({ [file]: text })).errors,
      `architecture.yaml outside: ${folder} holds files the rules read and is neither a root nor in outside.`
    );
  }
});

test('coverage: a workspace folder listed in outside, a skipped folder, files directly in a workspace and folders without code pass', () => {
  const blueprint = copy();
  blueprint.outside = [...blueprint.outside, { path: 'apps/mobile/scripts', reason: 'x' }];
  const root = repo(
    {
      'apps/mobile/scripts/build.ts': EMPTY,
      'apps/mobile/__tests__/a.ts': EMPTY,
      'apps/mobile/metro.config.ts': EMPTY,
      'apps/mobile/assets/logo.png': 'x',
      'packages/newpkg/index.ts': EMPTY,
    },
    blueprint
  );
  assert.deepEqual(loadBlueprint(root).errors, []);
});

test('the page says what an outside folder is spared and what still judges it, and states the limits', () => {
  const page = renderRules(REAL);
  assert.ok(!page.includes('No `imports` rule applies inside them'));
  assert.ok(page.includes('a rule that names a narrower area does not reach it'), page);
  for (const limit of [
    'files with other extensions',
    'files directly in a workspace folder',
    'whose argument is not a literal string',
  ])
    assert.ok(page.includes(limit), limit);
  for (const id of ['network-calls', 'screen-network'])
    assert.ok(realRule(id).statement.includes('`const g = fetch`'), id);
});

test('grownLists: a root removed from files.roots is named; equal roots and an added root pass', () => {
  const head = copy();
  head.files.roots = head.files.roots.filter((rel) => rel !== 'packages/ui/src');
  assert.deepEqual(grownLists(copy(), head), ['roots removed: packages/ui/src']);
  assert.deepEqual(grownLists(copy(), copy()), []);
  assert.deepEqual(grownLists(head, copy()), []);
});

test('the page and the header state every limit of what the check reads', () => {
  const page = renderRules(REAL);
  assert.ok(!page.includes('(the tests)'));
  for (const limit of [
    'outside `apps/` and `packages/` is not read',
    'a symlinked folder is not followed',
  ])
    assert.ok(page.includes(limit), limit);
  for (const id of ['network-calls', 'screen-network'])
    assert.ok(realRule(id).statement.includes('with a space before its parenthesis'), id);
  const header = readFileSync(new URL('../architecture.yaml', import.meta.url), 'utf8');
  for (const limit of ['outside apps/ and packages/', 'symlinked folder', 'space before'])
    assert.ok(header.includes(limit), limit);
});

// Story 3: each rule is taken by its id from the repository's architecture.yaml.

/**
 * research.md R3, top first, under the files directly in packages/shared/src (the root barrel);
 * written here so a step or an area dropped from the rule fails.
 */
const SHARED_STEPS = [
  ['kit'],
  ['hooks', 'contexts', 'powerups'],
  ['analytics', 'query', 'settings', 'motion'],
  [
    'api',
    'blockchain',
    'config',
    'core',
    'crypto',
    'factories',
    'storage',
    'theme',
    'types',
    'utils',
    'locales',
  ],
];

test('shared-layers: a types file importing a hooks file is a finding; the reverse passes', () => {
  const files = {
    'packages/shared/src/hooks/useX.ts': 'export const useX = 1;\n',
    'packages/shared/src/types/a.ts': "import { useX } from '../hooks/useX';\n",
    'packages/shared/src/types/b.ts': 'export type B = 1;\n',
    'packages/shared/src/hooks/useY.ts': "import type { B } from '../types/b';\n",
  };
  assert.deepEqual(findingsOf('shared-layers', files), [
    'shared layer: packages/shared/src/types/a.ts -> packages/shared/src/hooks/useX.ts',
  ]);
});

test('shared-layers: a type-only import() upward is a finding; two areas of one step import each other freely', () => {
  const files = {
    'packages/shared/src/hooks/useX.ts': 'export type X = 1;\n',
    'packages/shared/src/utils/c.ts': "export type T = import('../hooks/useX').X;\n",
    'packages/shared/src/utils/d.ts': "import { b } from '../types/b';\nexport const d = 1;\n",
    'packages/shared/src/types/b.ts': "import { d } from '../utils/d';\nexport const b = d;\n",
  };
  assert.deepEqual(findingsOf('shared-layers', files), [
    'shared layer: packages/shared/src/utils/c.ts -> packages/shared/src/hooks/useX.ts',
  ]);
});

test('shared-layers: every area of every step below the top is judged importing the step above', () => {
  const files = {};
  const expected = [];
  SHARED_STEPS.forEach((step, n) => {
    files[`packages/shared/src/${step[0]}/target.ts`] = 'export const t = 1;\n';
    if (!n) return;
    for (const name of step) {
      const file = `packages/shared/src/${name}/up.ts`;
      files[file] = `import { t } from '../${SHARED_STEPS[n - 1][0]}/target';\n`;
      expected.push(
        `shared layer: ${file} -> packages/shared/src/${SHARED_STEPS[n - 1][0]}/target.ts`
      );
    }
  });
  assert.deepEqual(findingsOf('shared-layers', files), expected.sort());
});

test('hook-names: a file in a hooks folder not named use<Name> is a finding; a hook and the index pass', () => {
  const files = {
    'packages/shared/src/hooks/persistedStore.ts': EMPTY,
    'packages/shared/src/hooks/useBalance.ts': EMPTY,
    'packages/shared/src/hooks/index.ts': EMPTY,
    'packages/shared/src/hooks/placeholder.ts': null,
    'apps/mobile/hooks/persistedStore.ts': EMPTY,
    'apps/mobile/hooks/useBalance.tsx': EMPTY,
    'apps/mobile/hooks/index.ts': EMPTY,
    'apps/mobile/hooks/placeholder.ts': null,
  };
  assert.deepEqual(findingsOf('hook-names', files), [
    'hook name: apps/mobile/hooks/persistedStore.ts',
    'hook name: packages/shared/src/hooks/persistedStore.ts',
  ]);
});

test('component-folders: a kit folder without its main file or its index is a finding; a complete one passes', () => {
  const files = {
    'packages/ui/src/components/Card/Card.tsx': EMPTY,
    'packages/ui/src/components/Card/index.ts': EMPTY,
    'packages/ui/src/components/Button/PrimaryButton.tsx': EMPTY,
    'packages/ui/src/components/Button/index.ts': EMPTY,
    'apps/mobile/src/components/Card/Card.tsx': EMPTY,
    'apps/mobile/src/components/Card/index.ts': EMPTY,
    'apps/mobile/src/components/Icon/Glyphs.tsx': EMPTY,
    'apps/mobile/src/components/Icon/index.ts': EMPTY,
    'apps/mobile/src/components/Sheet/Sheet.tsx': EMPTY,
  };
  assert.deepEqual(findingsOf('component-folders', files), [
    'component folder: apps/mobile/src/components/Icon: Icon.tsx',
    'component folder: apps/mobile/src/components/Sheet: index.ts',
    'component folder: packages/ui/src/components/Button: Button.tsx',
  ]);
});

test('public-entries: a deep import into another package is a finding however it is written; its entries pass', () => {
  const files = {
    'packages/shared/src/index.ts': EMPTY,
    'packages/shared/src/powerups/index.ts': EMPTY,
    'packages/shared/src/utils/account.ts': "import { s } from '../index';\n",
    'packages/ui/src/index.ts': EMPTY,
    'packages/ui/src/powerups.ts': EMPTY,
    'packages/ui/src/utils/dom.ts': EMPTY,
    'packages/ui/src/components/Card/Card.tsx':
      "import { a } from '../../../../shared/src/utils/account';\n",
    'packages/ui/src/components/Card/index.ts':
      "import { a } from '@salmon/shared/utils/account';\n",
    'packages/assets/src/index.ts': EMPTY,
    'packages/assets/src/fonts/index.ts': EMPTY,
    'packages/assets/src/images/index.ts': EMPTY,
    'packages/assets/src/images/logo.ts': EMPTY,
    'apps/extension/src/pages/entries.ts': [
      "import { a } from '@salmon/shared';",
      "import { b } from '@salmon/shared/powerups';",
      "import { c } from '@salmon/ui';",
      "import { d } from '@salmon/ui/powerups';",
      "import { e } from '@salmon/assets';",
      "import { f } from '@salmon/assets/src/fonts';",
      "import { g } from '@salmon/assets/src/images';",
      '',
    ].join('\n'),
    'packages/assets/src/fonts/X.ttf': '',
    'apps/extension/src/pages/spellings.ts':
      "const font = require('@salmon/assets/src/fonts/X.ttf');\nexport { a } from '@salmon/shared/utils/account';\n",
    'apps/extension/src/pages/deep.ts':
      "import { u } from '@salmon/ui/utils/dom';\nimport { l } from '@salmon/assets/src/images/logo';\n",
  };
  assert.deepEqual(findingsOf('public-entries', files), [
    'deep import: apps/extension/src/pages/deep.ts -> packages/assets/src/images/logo.ts',
    'deep import: apps/extension/src/pages/deep.ts -> packages/ui/src/utils/dom.ts',
    'deep import: apps/extension/src/pages/spellings.ts -> packages/assets/src/fonts/X.ttf',
    'deep import: apps/extension/src/pages/spellings.ts -> packages/shared/src/utils/account.ts',
    'deep import: packages/ui/src/components/Card/Card.tsx -> packages/shared/src/utils/account.ts',
    'deep import: packages/ui/src/components/Card/index.ts -> packages/shared/src/utils/account.ts',
  ]);
});

test('shared-layers: a folder importing the root barrel is a finding, whatever its step; the barrel re-exporting every folder passes', () => {
  const files = {
    'packages/shared/src/index.ts':
      "export * from './hooks/useAccounts';\nexport * from './utils/y';\nexport * from './kit/k';\n",
    'packages/shared/src/hooks/useAccounts.ts': 'export const useAccounts = 1;\n',
    'packages/shared/src/utils/y.ts': 'export const y = 1;\n',
    'packages/shared/src/kit/k.ts': 'export const k = 1;\n',
    'packages/shared/src/utils/x.ts': "import { useAccounts } from '../index';\n",
    'packages/shared/src/hooks/useX.ts': "import { y } from '..';\n",
    'packages/shared/src/kit/z.ts': "import type { k } from '../index';\n",
  };
  assert.deepEqual(findingsOf('shared-layers', files), [
    'shared layer: packages/shared/src/hooks/useX.ts -> packages/shared/src/index.ts',
    'shared layer: packages/shared/src/kit/z.ts -> packages/shared/src/index.ts',
    'shared layer: packages/shared/src/utils/x.ts -> packages/shared/src/index.ts',
  ]);
});

// Review fixes: an area marked filesOnly gives up its subfolders, so it is watched like a list.

test('grownLists: filesOnly added to an existing area is named; equal sides and a new area pass', () => {
  const head = copy();
  head.areas['ui-components'].filesOnly = true;
  assert.deepEqual(grownLists(copy(), head), ['areas: ui-components filesOnly']);
  assert.deepEqual(grownLists(head, copy(head)), []);
  const added = copy();
  added.areas['ui-extra'] = { path: 'packages/ui/src/extra', purpose: 'x', filesOnly: true };
  assert.deepEqual(grownLists(copy(), added), []);
});

test('coverage: a filesOnly area covers no subfolder, so an unplaced one is named', () => {
  const blueprint = copy();
  blueprint.areas['ui-components'].filesOnly = true;
  oneFinding(
    loadBlueprint(
      repo({ 'packages/ui/src/components/AboutPanel/AboutPanel.tsx': EMPTY }, blueprint)
    ).errors,
    'architecture.yaml areas.ui-components.filesOnly: packages/ui/src/components/AboutPanel is in no area'
  );
});

// Review fixes: a change to how an existing rule judges takes code out of its reach as surely as a
// new list entry, so it is named the same way and needs the same label.

const realCopy = () => copy(REAL);
const grownAfter = (change) => {
  const head = realCopy();
  change(head);
  return grownLists(realCopy(), head);
};

test('grownLists: a removed rule, extension, area or match pattern, a moved area, a ban or a step is named', () => {
  assert.deepEqual(
    grownAfter((b) => (b.rules = b.rules.filter((rule) => rule.id !== 'network-calls'))),
    ['rules removed: network-calls']
  );
  assert.deepEqual(
    grownAfter((b) => (b.files.extensions = ['.ts'])),
    ['extensions removed: .tsx']
  );
  assert.deepEqual(
    grownAfter((b) => ruleOf(b, 'screen-network').within.pop()),
    ['screen-network changed: within']
  );
  assert.deepEqual(
    grownAfter((b) => ruleOf(b, 'component-folders').areas.pop()),
    ['component-folders changed: areas']
  );
  assert.deepEqual(
    grownAfter((b) => (b.areas['ui-components'].path = 'packages/ui/src/elsewhere')),
    ['areas changed: ui-components path']
  );
  assert.deepEqual(
    grownAfter((b) => (ruleOf(b, 'backend-calls').match[0].pattern = '\\bapiClientX\\b')),
    ['backend-calls changed: match']
  );
  assert.deepEqual(
    grownAfter((b) => ruleOf(b, 'workspaces').bans.pop()),
    ['workspaces changed: bans']
  );
  assert.deepEqual(
    grownAfter((b) => ruleOf(b, 'shared-layers').flow.pop()),
    ['shared-layers changed: flow']
  );
  assert.deepEqual(
    grownAfter((b) => ruleOf(b, 'public-entries').entries.shared.push('src/extra.ts')),
    ['public-entries changed: entries']
  );
});

test('grownLists: an added rule, area, root or extension, a prose edit, an example edit and a shorter list pass', () => {
  assert.deepEqual(grownLists(realCopy(), realCopy()), []);
  assert.deepEqual(
    grownAfter((b) =>
      b.rules.push({
        ...ruleOf(b, 'network-calls'),
        id: 'network-calls-2',
        except: [],
        exceptions: [],
      })
    ),
    []
  );
  assert.deepEqual(
    grownAfter((b) => (b.areas['ui-extra'] = { path: 'packages/ui/src/extra', purpose: 'x' })),
    []
  );
  assert.deepEqual(
    grownAfter((b) => b.files.roots.push('packages/extra/src')),
    []
  );
  assert.deepEqual(
    grownAfter((b) => b.files.extensions.push('.mts')),
    []
  );
  assert.deepEqual(
    grownAfter((b) => {
      const rule = ruleOf(b, 'backend-calls');
      Object.assign(rule, { label: 'x', statement: 'x', fix: 'x', exceptionsNote: 'x' });
      rule.match[0].matches = 'apiClient.post(url);';
      rule.match[0].doesNotMatch = 'apiClients.post(url);';
      b.areas['ui-components'].purpose = 'x';
    }),
    []
  );
  assert.deepEqual(
    grownAfter((b) => ruleOf(b, 'backend-calls').exceptions.pop()),
    []
  );
});

test('grownLists: a changed package remap, an added or removed alias are named under resolve; an equal resolve passes', () => {
  assert.deepEqual(
    grownAfter((b) => b.resolve.packages['@salmon/shared'].reverse()),
    ['resolve: package @salmon/shared changed']
  );
  assert.deepEqual(
    grownAfter((b) => (b.resolve.packages['@salmon/extra'] = ['packages/shared/src'])),
    ['resolve: package @salmon/extra added']
  );
  assert.deepEqual(
    grownAfter((b) =>
      b.resolve.aliases.push({ prefix: '~/', in: 'apps/mobile', to: 'apps/mobile/src' })
    ),
    ['resolve: alias added ~/ in apps/mobile -> apps/mobile/src']
  );
  assert.deepEqual(
    grownAfter((b) => b.resolve.aliases.pop()),
    ['resolve: alias removed @/ in apps/extension -> apps/extension/src']
  );
  // The first alias whose folder holds the importer wins, so the order judges too.
  assert.deepEqual(
    grownAfter((b) => b.resolve.aliases.reverse()),
    ['resolve: aliases reordered']
  );
  assert.deepEqual(
    grownAfter((b) => (b.resolve = JSON.parse(JSON.stringify(b.resolve)))),
    []
  );
});

test('grownLists: two aliases whose fields join to the same text are told apart', () => {
  const base = realCopy();
  base.resolve.aliases = [{ prefix: '@/ in a', in: 'b', to: 'c' }];
  const head = realCopy();
  head.resolve.aliases = [{ prefix: '@/', in: 'a in b', to: 'c' }];
  assert.deepEqual(grownLists(base, head), [
    'resolve: alias added @/ in a in b -> c',
    'resolve: alias removed @/ in a in b -> c',
  ]);
});

/** The stale-entry findings of one sparing list, with every sparing list judged. */
const checkAllSparing = (root, list) =>
  check(root, loadBlueprint(root), { sparing: architecture.SPARING }).filter(
    (error) => error.includes(` ${list}: "`) && error.includes('" spares nothing')
  );
const SPARES_NOTHING = (label, list, entry) =>
  `${label} ${list}: "${entry}" spares nothing: the rule reports the same without it. Delete it from the list in architecture.yaml.`;

test('names free: a free name that spares a file passes; one that spares none is a finding', () => {
  const blueprint = withNames({ free: ['index', 'placeholder'] });
  assert.deepEqual(
    checkAllSparing(repo({ 'src/controllers/index.ts': EMPTY }, blueprint), 'free'),
    []
  );
  assert.deepEqual(checkAllSparing(repo({}, blueprint), 'free'), [
    SPARES_NOTHING('name', 'free', 'index'),
  ]);
});

test('names unless: a pattern that spares a file passes; one that spares none is a finding', () => {
  const native = { pattern: '\\.native\\.tsx?$', matches: 'a.native.ts', doesNotMatch: 'a.ts' };
  const blueprint = plus([{ ...STYLED, unless: [native] }]);
  const files = { 'packages/shared/src/index.ts': EMPTY };
  assert.deepEqual(
    checkAllSparing(
      repo({ ...files, 'packages/shared/src/utils/fastCrypto.native.ts': EMPTY }, blueprint),
      'unless'
    ),
    []
  );
  assert.deepEqual(checkAllSparing(repo(files, blueprint), 'unless'), [
    SPARES_NOTHING('name', 'unless', native.pattern),
  ]);
});

test('text unless: a pattern that spares a match passes; one that spares none is a finding', () => {
  const quiet = { pattern: 'quiet', matches: '// quiet', doesNotMatch: 'console.log(x);' };
  const blueprint = plus([{ ...CONSOLE, unless: [quiet] }]);
  const spared = { 'packages/shared/src/utils/b.ts': "console.log('b'); // quiet\n" };
  assert.deepEqual(checkAllSparing(repo(spared, blueprint), 'unless'), []);
  assert.deepEqual(checkAllSparing(repo({}, blueprint), 'unless'), [
    SPARES_NOTHING('console', 'unless', 'quiet'),
  ]);
});

test('imports valuesFree: an area that spares a value import passes; one that spares none is a finding', () => {
  const blueprint = plus([
    { ...DOORS, entries: { 'shared-api': ['index.ts'] }, valuesFree: ['shared-api'] },
  ]);
  const client = { 'packages/shared/src/api/client.ts': 'export const c = 1;\n' };
  assert.deepEqual(
    check(
      repo(
        { ...client, 'packages/shared/src/utils/v.ts': "import { c } from '../api/client';\n" },
        blueprint
      )
    ),
    []
  );
  assert.deepEqual(check(repo(client, blueprint)), [
    SPARES_NOTHING('door', 'valuesFree', 'shared-api'),
  ]);
});

// Story 4: one file-naming style per workspace.

test('file-names: in shared a camelCase file, a PascalCase file that is no context or provider, and a hook without use are findings with the kebab name', () => {
  const files = {
    'packages/shared/src/utils/fooBar.ts': EMPTY,
    'packages/shared/src/utils/Foo.tsx': EMPTY,
    'packages/shared/src/utils/balanceHook.ts': EMPTY,
    'packages/shared/src/contexts/BarContext.ts': EMPTY,
    'packages/shared/src/contexts/FooContext.tsx': EMPTY,
    'packages/shared/src/contexts/FooProvider.tsx': EMPTY,
    'packages/shared/src/hooks/useBalance.ts': EMPTY,
    'packages/shared/src/utils/account-factory.ts': EMPTY,
  };
  assert.deepEqual(findingsOf('file-names', files), [
    'file name: packages/shared/src/contexts/BarContext.ts -> bar-context.ts',
    'file name: packages/shared/src/utils/Foo.tsx -> foo.tsx',
    'file name: packages/shared/src/utils/balanceHook.ts -> balance-hook.ts',
    'file name: packages/shared/src/utils/fooBar.ts -> foo-bar.ts',
  ]);
});

test('file-names: ui, mobile src and the extension accept a PascalCase .tsx component; mobile outside src and the assets do not', () => {
  const files = {
    'packages/ui/src/utils/button.tsx': EMPTY,
    'packages/ui/src/utils/Button.ts': EMPTY,
    'packages/ui/src/components/Card/Card.tsx': EMPTY,
    'packages/ui/src/hooks/useHover.ts': EMPTY,
    'apps/mobile/src/screens/SendScreen.tsx': EMPTY,
    'apps/mobile/src/screens/sendFlow.ts': EMPTY,
    'apps/mobile/app/(app)/SendScreen.tsx': EMPTY,
    'apps/mobile/app/(app)/send-screen.tsx': EMPTY,
    'apps/mobile/utils/fooBar.ts': EMPTY,
    'apps/extension/src/pages/SendPage.tsx': EMPTY,
    'apps/extension/src/lib/SalmonAddress.ts': EMPTY,
    'packages/assets/src/images/fooBar.ts': EMPTY,
    'packages/assets/src/images/foo-bar.ts': EMPTY,
    'packages/assets/src/images/Logo.tsx': EMPTY,
  };
  assert.deepEqual(findingsOf('file-names', files), [
    'file name: apps/extension/src/lib/SalmonAddress.ts -> salmon-address.ts',
    'file name: apps/mobile/app/(app)/SendScreen.tsx -> send-screen.tsx',
    'file name: apps/mobile/src/screens/sendFlow.ts -> send-flow.ts',
    'file name: apps/mobile/utils/fooBar.ts -> foo-bar.ts',
    'file name: packages/assets/src/images/Logo.tsx -> logo.tsx',
    'file name: packages/assets/src/images/fooBar.ts -> foo-bar.ts',
    'file name: packages/ui/src/utils/Button.ts -> button.ts',
  ]);
});

test('file-names: platform and build-flag twins, generated files and Expo Router names are not judged', () => {
  const files = {
    'packages/shared/src/utils/index.ts': EMPTY,
    'packages/shared/src/utils/types.ts': EMPTY,
    'packages/shared/src/crypto/fast-crypto.native.ts': EMPTY,
    'packages/shared/src/utils/x.off.ts': EMPTY,
    'packages/shared/src/theme/wordmark.generated.ts': EMPTY,
    'apps/mobile/app/_layout.tsx': EMPTY,
    'apps/mobile/app/+not-found.tsx': EMPTY,
    'apps/mobile/app/+html.tsx': EMPTY,
    'apps/mobile/app/(app)/[id].tsx': EMPTY,
  };
  assert.deepEqual(findingsOf('file-names', files), []);
});

test('file-names: a .tsx context or provider named in any case gets the fix, never a hyphen suggestion', () => {
  const files = {
    'packages/shared/src/contexts/fooContext.tsx': EMPTY,
    'packages/shared/src/contexts/barProvider.tsx': EMPTY,
    'packages/shared/src/contexts/BazContext.tsx': EMPTY,
  };
  assert.deepEqual(findingsOf('file-names', files), [
    'file name: packages/shared/src/contexts/barProvider.tsx',
    'file name: packages/shared/src/contexts/fooContext.tsx',
  ]);
  const [error] = check(repo(files, plus([realRule('file-names')]))).filter((line) =>
    line.startsWith('file name: packages/shared/src/contexts/fooContext.tsx')
  );
  assert.equal(error.split('\n')[1], `  ${realRule('file-names').fix}`);
});

// Story 8: no two shared folders import each other.

test('shared-pairs: two shared folders importing each other are one pair with sorted names; a one-way import passes', () => {
  const files = {
    'packages/shared/src/utils/a.ts': "import { t } from '../types/t';\nexport const a = t;\n",
    'packages/shared/src/types/t.ts': "import { a } from '../utils/a';\nexport const t = a;\n",
    'packages/shared/src/api/x.ts': "import { a } from '../utils/a';\nexport const x = a;\n",
  };
  assert.deepEqual(findingsOf('shared-pairs', files), [
    'two-way folder pair: shared-types <-> shared-utils',
  ]);
});

test('shared-pairs: a pair made only by type-only statements is a finding', () => {
  const files = {
    'packages/shared/src/core/c.ts': "import type { T } from '../types/t';\nexport type C = T;\n",
    'packages/shared/src/types/t.ts': "import type { C } from '../core/c';\nexport type T = C;\n",
  };
  assert.deepEqual(findingsOf('shared-pairs', files), [
    'two-way folder pair: shared-core <-> shared-types',
  ]);
});

const SHARED_FOLDERS = SHARED_STEPS.flat();

test('shared-pairs: every shared folder is judged, each with its neighbour in a ring', () => {
  const files = {};
  const expected = [];
  SHARED_FOLDERS.forEach((name, n) => {
    const before = SHARED_FOLDERS.at(n - 1);
    const after = SHARED_FOLDERS[(n + 1) % SHARED_FOLDERS.length];
    files[`packages/shared/src/${name}/p.ts`] =
      `import '../${before}/p';\nimport '../${after}/p';\n`;
    expected.push(
      `two-way folder pair: ${[`shared-${name}`, `shared-${after}`].sort().join(' <-> ')}`
    );
  });
  assert.equal(SHARED_FOLDERS.length, 19);
  assert.deepEqual(findingsOf('shared-pairs', files), expected.sort());
});

/** Findings of the real `shared-pairs` rule, with its own lists, on `files`. */
const pairsWithLists = (files, exceptions) => {
  const blueprint = copy();
  blueprint.rules.push({ ...copy(realRule('shared-pairs')), ...(exceptions && { exceptions }) });
  return check(repo(files, blueprint)).filter((error) => error.startsWith('two-way folder pair: '));
};

const allowedValue = (file) =>
  `two-way folder pair: shared-core <-> shared-types is allowed while one of its two directions imports types only: ${file}:1 imports a value. Import a type only there, or move the pair to the owner's list.`;

test('shared-pairs: an allowed pair with a value import in both directions is a finding for the direction with fewer, naming file and line', () => {
  const files = {
    'packages/shared/src/core/c.ts': "import { t } from '../types/t';\nexport const c = t;\n",
    'packages/shared/src/core/d.ts': "import { t } from '../types/t';\nexport const d = t;\n",
    'packages/shared/src/types/t.ts': "import { c } from '../core/c';\nexport const t = c;\n",
  };
  const lines = firstLines(pairsWithLists(files)).filter((line) =>
    line.includes('shared-core <-> shared-types')
  );
  assert.deepEqual(lines, [allowedValue('packages/shared/src/types/t.ts')]);
});

test('shared-pairs: an allowed pair with the same number of value imports each way names both', () => {
  const files = {
    'packages/shared/src/core/c.ts': "import { t } from '../types/t';\nexport const c = t;\n",
    'packages/shared/src/types/t.ts': "import { c } from '../core/c';\nexport const t = c;\n",
  };
  const lines = firstLines(pairsWithLists(files)).filter((line) =>
    line.includes('shared-core <-> shared-types')
  );
  assert.deepEqual(lines, [
    allowedValue('packages/shared/src/core/c.ts'),
    allowedValue('packages/shared/src/types/t.ts'),
  ]);
});

test('shared-pairs: an allowed pair with values one way and types only the other way passes', () => {
  const files = {
    'packages/shared/src/core/c.ts': "import { t } from '../types/t';\nexport const c = t;\n",
    'packages/shared/src/types/t.ts':
      "import type { C } from '../core/c';\nexport const t = 1;\nexport type T = C;\n",
  };
  assert.deepEqual(
    firstLines(pairsWithLists(files)).filter((line) =>
      line.includes('shared-core <-> shared-types')
    ),
    []
  );
});

test('shared-pairs: a type-only import between the folders of an allowed pair passes, export-from included', () => {
  const files = {
    'packages/shared/src/core/c.ts':
      "import { type T } from '../types/t';\nexport type { U } from '../types/t';\nexport type C = T;\n",
    'packages/shared/src/types/t.ts':
      "import type { C } from '../core/c';\nexport type T = C;\nexport type U = 1;\n",
  };
  assert.deepEqual(
    firstLines(pairsWithLists(files)).filter((line) =>
      line.includes('shared-core <-> shared-types')
    ),
    []
  );
});

test('shared-pairs: a debt pair stays silent whatever it imports', () => {
  const files = {
    'packages/shared/src/storage/s.ts': "import { c } from '../crypto/c';\nexport const s = c;\n",
    'packages/shared/src/crypto/c.ts':
      "import { s } from '../storage/s';\nexport const c = 1;\nexport const v = s;\n",
  };
  const about = (lines) =>
    lines.filter((line) => line.includes('shared-crypto <-> shared-storage'));
  assert.deepEqual(about(firstLines(pairsWithLists(files))), [
    'two-way folder pair: shared-crypto <-> shared-storage',
  ]);
  assert.deepEqual(
    about(firstLines(pairsWithLists(files, ['shared-crypto <-> shared-storage']))),
    []
  );
});

test('shared-pairs: the repository passes its own rule', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  assert.deepEqual(
    check(root, loadBlueprint(root), { types: false }).filter((error) =>
      error.startsWith('two-way folder pair: ')
    ),
    []
  );
});

test('shared-pairs: every folder area of packages/shared is one of the rule areas', () => {
  const folders = Object.keys(REAL.areas).filter(
    (name) => name.startsWith('shared-') && !REAL.areas[name].filesOnly
  );
  assert.deepEqual([...realRule('shared-pairs').areas].sort(), folders.sort());
});

// Story 7: imports between shared folders go through the folder's index.

test('folder-index: a deep import from another shared folder is a finding; the index and the same folder pass', () => {
  const files = {
    'packages/shared/src/utils/index.ts': "export * from './decimals';\n",
    'packages/shared/src/utils/decimals.ts': 'export const d = 1;\n',
    'packages/shared/src/utils/other.ts': "import { d } from './decimals';\nexport const o = d;\n",
    'packages/shared/src/api/deep.ts':
      "import { d } from '../utils/decimals';\nexport const a = d;\n",
    'packages/shared/src/api/index-import.ts':
      "import { d } from '../utils';\nexport const b = d;\n",
    'packages/shared/src/api/type-deep.ts':
      "import type { T } from '../utils/decimals';\nexport type A = T;\n",
  };
  assert.deepEqual(findingsOf('folder-index', files), [
    'deep import between shared folders: packages/shared/src/api/deep.ts -> packages/shared/src/utils/decimals.ts',
    'deep import between shared folders: packages/shared/src/api/type-deep.ts -> packages/shared/src/utils/decimals.ts',
  ]);
});

test('folder-index: a file outside shared is not judged', () => {
  const files = {
    'packages/shared/src/index.ts': "export * from './utils';\n",
    'packages/shared/src/utils/index.ts': "export * from './decimals';\n",
    'packages/shared/src/utils/decimals.ts': 'export const d = 1;\n',
    'packages/ui/src/index.ts': EMPTY,
    'packages/ui/src/x.ts':
      "import { d } from '../../shared/src/utils/decimals';\nexport const x = d;\n",
  };
  assert.deepEqual(findingsOf('folder-index', files), []);
});

test('folder-index: every shared folder is reached through its index.ts, and a deep import into each is a finding, except from a Powerup', () => {
  const files = {};
  const expected = [];
  SHARED_FOLDERS.forEach((name, n) => {
    const after = SHARED_FOLDERS[(n + 1) % SHARED_FOLDERS.length];
    files[`packages/shared/src/${name}/index.ts`] = EMPTY;
    files[`packages/shared/src/${name}/deep.ts`] = EMPTY;
    files[`packages/shared/src/${name}/p.ts`] =
      `import '../${after}';\nimport '../${after}/deep';\n`;
    // A Powerup's boundary closes doors by file path, so its files are not judged.
    if (name !== 'powerups')
      expected.push(
        `deep import between shared folders: packages/shared/src/${name}/p.ts -> packages/shared/src/${after}/deep.ts`
      );
  });
  assert.equal(expected.length, SHARED_FOLDERS.length - 1);
  assert.deepEqual(findingsOf('folder-index', files), expected.sort());
});

test('folder-index: every folder area of packages/shared has an entry, and the rule keeps no valuesFree', () => {
  const folders = Object.keys(REAL.areas).filter(
    (name) => name.startsWith('shared-') && !REAL.areas[name].filesOnly
  );
  assert.deepEqual(Object.keys(realRule('folder-index').entries).sort(), folders.sort());
  assert.ok(!('valuesFree' in realRule('folder-index')));
});

const REACH_BARRELS = {
  'packages/shared/src/index.ts':
    "export * from './crypto';\nexport * from './storage';\nexport * from './hooks';\n",
  'packages/shared/src/crypto/index.ts': "export * from './mnemonic';\n",
  'packages/shared/src/crypto/mnemonic.ts': 'export const generateMnemonic = () => 1;\n',
  'packages/shared/src/storage/index.ts': "export * from './types';\n",
  'packages/shared/src/storage/types.ts':
    "export const STASH_KEYS = { A: 'a' };\nexport type StashKey = string;\n",
  'packages/shared/src/hooks/index.ts': "export * from './useNewRecoveryPhrase';\n",
  'packages/shared/src/hooks/useNewRecoveryPhrase.ts':
    'export const useNewRecoveryPhrase = () => 1;\n',
};

test('screen-reach: a route importing the phrase generator from the package root is a finding at the declaring file', () => {
  const files = {
    ...REACH_BARRELS,
    'apps/mobile/app/(auth)/create.tsx': "import { generateMnemonic } from '@salmon/shared';\n",
  };
  assert.deepEqual(findingsOf('screen-reach', files), [
    'screen reaches below the hooks: apps/mobile/app/(auth)/create.tsx -> packages/shared/src/crypto/mnemonic.ts',
  ]);
});

test('screen-reach: a type from storage and a hook pass', () => {
  const files = {
    ...REACH_BARRELS,
    'apps/mobile/app/(auth)/create.tsx':
      "import type { StashKey } from '@salmon/shared/storage';\nimport { useNewRecoveryPhrase } from '@salmon/shared';\n",
  };
  assert.deepEqual(findingsOf('screen-reach', files), []);
});

test('screen-reach: each screen area importing a value from each of the six folders is a finding', () => {
  const screens = {
    'mobile-routes': 'apps/mobile/app/(app)/s.tsx',
    'mobile-components': 'apps/mobile/src/components/S/S.tsx',
    'mobile-mwa': 'apps/mobile/src/mwa/S.tsx',
    'ui-components': 'packages/ui/src/components/S/S.tsx',
    'extension-pages': 'apps/extension/src/pages/s/S.tsx',
  };
  const folders = ['api', 'blockchain', 'core', 'crypto', 'factories', 'storage'];
  const files = {};
  const expected = [];
  for (const name of folders) files[`packages/shared/src/${name}/v.ts`] = 'export const v = 1;\n';
  for (const screen of Object.values(screens)) {
    const up = '../'.repeat(screen.split('/').length - 1);
    files[screen] = folders
      .map((name, n) => `import { v as v${n} } from '${up}packages/shared/src/${name}/v';\n`)
      .join('');
    for (const name of folders)
      expected.push(
        `screen reaches below the hooks: ${screen} -> packages/shared/src/${name}/v.ts`
      );
  }
  assert.deepEqual(findingsOf('screen-reach', files).sort(), expected.sort());
});
