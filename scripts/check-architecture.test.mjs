import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, test } from 'node:test';

import * as architecture from './check-architecture.mjs';

const { check } = architecture;

const NO_DEBT = { apiClient: [], network: [] };

const roots = [];
afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const repo = (files) => {
  const root = mkdtempSync(path.join(tmpdir(), 'arch-'));
  roots.push(root);
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
};

test('apiClient and fetch inside the api folder are where they belong', () => {
  const files = {
    'packages/shared/src/api/services/price.ts':
      "import { apiClient } from '../client';\nawait fetch(url);\n",
    'packages/shared/src/blockchain/bitcoin/relay.ts': 'await fetch(url);\n',
    'packages/shared/src/hooks/usePrice.ts': "import { getPrice } from '../api/services/price';\n",
  };
  assert.deepEqual(check(repo(files), NO_DEBT), []);
});

test('apiClient outside the api folder is a finding', () => {
  const files = {
    'packages/shared/src/hooks/usePrice.ts': "import { apiClient } from '../api/client';\n",
  };
  const errors = check(repo(files), NO_DEBT);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^backend call outside api: packages\/shared\/src\/hooks\/usePrice\.ts/);
});

test('fetch or axios in an app or outside api and blockchain is a finding', () => {
  const files = {
    'apps/mobile/src/updates/gate.ts': 'const res = await fetch(url);\n',
    'apps/mobile/app/(app)/index.tsx': "import axios from 'axios';\n",
    'packages/ui/src/components/List.tsx': 'const refetch = () => query.refetch();\nprefetch(x);\n',
  };
  const errors = check(repo(files), NO_DEBT);
  assert.deepEqual(
    errors.map((e) => e.split('\n')[0]),
    [
      'network call: apps/mobile/app/(app)/index.tsx',
      'network call: apps/mobile/src/updates/gate.ts',
    ]
  );
});

test('tests and fixtures are not production code', () => {
  const files = {
    'packages/shared/src/hooks/usePrice.test.ts': 'await fetch(url);\n',
    'packages/shared/src/hooks/__tests__/helper.ts':
      "import { apiClient } from '../../api/client';\n",
  };
  assert.deepEqual(check(repo(files), NO_DEBT), []);
});

test('sources reads the mobile hooks and utils folders, and skips the shared test-utils', () => {
  const root = repo({
    'apps/mobile/hooks/useX.ts': '',
    'apps/mobile/utils/x.native.ts': '',
    'packages/shared/src/test-utils/helper.ts': "import { apiClient } from '../api/client';\n",
  });
  assert.deepEqual(architecture.sources(root), [
    'apps/mobile/hooks/useX.ts',
    'apps/mobile/utils/x.native.ts',
  ]);
});

test('a listed file passes, and fails once it no longer breaks the rule', () => {
  const file = 'packages/shared/src/analytics/transport.ts';
  assert.deepEqual(
    check(repo({ [file]: 'await fetch(url);\n' }), { ...NO_DEBT, network: [file] }),
    []
  );

  const [error] = check(repo({ [file]: 'export {};\n' }), { ...NO_DEBT, network: [file] });
  assert.match(error, /is fixed\. Delete it from the list/);
});

test('sources and againstList are shared, and the stale message names the given script', () => {
  const root = repo({ 'packages/shared/src/a.ts': '', 'packages/shared/src/a.test.ts': '' });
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

const powerupRepo = (files) =>
  repo({
    'packages/shared/tsconfig.json': TSCONFIG,
    'apps/extension/tsconfig.json': TSCONFIG,
    ...Object.fromEntries(
      ['swap', 'payments', 'memo', 'skr'].map((id) => [
        `packages/shared/src/powerups/${id}/manifest.ts`,
        `export const ${id}Manifest = {\n  id: '${id}',\n  tier: 'core',\n} as const;\n`,
      ])
    ),
    'packages/shared/src/powerups/registry.ts':
      "import { memoManifest } from './memo/manifest';\nimport { paymentsManifest } from './payments/manifest';\nimport { skrManifest } from './skr/manifest';\nimport { swapManifest } from './swap/manifest';\nconst MANIFESTS = [swapManifest, paymentsManifest, memoManifest, skrManifest] as const;\nexport type PowerupId = (typeof MANIFESTS)[number]['id'];\n",
    'packages/shared/src/powerups/index.ts':
      "export type { PowerupId } from './registry';\nexport const POWERUPS_ENABLED = true;\n",
    ...files,
  });

const IMPORTS_POWERUPS =
  "import { POWERUPS_ENABLED, type PowerupId } from '../../../../packages/shared/src/powerups';\nexport const on = POWERUPS_ENABLED;\n";

const powerupFindings = (root, powerupIds = []) =>
  check(root, { ...NO_DEBT, powerupIds }).map((e) => e.split('\n')[0]);

test('a Powerup id compared with or passed to a string, in Powerup code, is a finding', () => {
  const root = powerupRepo({
    'apps/extension/src/home/bodies.tsx': `${IMPORTS_POWERUPS}export const page = (id: string) => (id === 'payments' ? 1 : 0);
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
    'powerup id: apps/extension/src/home/bodies.tsx memo (line 6)',
    'powerup id: apps/extension/src/home/bodies.tsx payments (line 3)',
    'powerup id: apps/extension/src/home/bodies.tsx skr (line 11)',
    'powerup id: apps/extension/src/home/bodies.tsx swap (line 12)',
  ]);
});

test('without the type rule a Powerup id is not judged, and its list is not called stale', () => {
  const root = powerupRepo({
    'apps/extension/src/home/bodies.tsx': `${IMPORTS_POWERUPS}export const page = (id: string) => (id === 'payments' ? 1 : 0);\n`,
  });
  assert.equal(powerupFindings(root).length, 1);
  assert.deepEqual(check(root, { ...NO_DEBT, powerupIds: [], types: false }), []);
  assert.deepEqual(
    check(root, {
      ...NO_DEBT,
      powerupIds: ['apps/extension/src/home/gone.tsx memo'],
      types: false,
    }),
    []
  );
});

test('a Powerup id against a value typed PowerupId, or a union that holds it, is not a finding', () => {
  const root = powerupRepo({
    'apps/extension/src/home/bodies.tsx': `${IMPORTS_POWERUPS}export const page = (id: PowerupId) => (id === 'payments' ? 1 : 0);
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
    'apps/extension/src/home/history.tsx': `${IMPORTS_POWERUPS}type TransactionType = 'memo' | 'transfer';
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
  const file = 'apps/extension/src/home/bodies.tsx';
  const listed = [`${file} payments`];
  const written = `${IMPORTS_POWERUPS}export const page = (id: string) => (id === 'payments' ? 1 : 0);\n`;
  assert.deepEqual(powerupFindings(powerupRepo({ [file]: written }), listed), []);

  const typed = `${IMPORTS_POWERUPS}export const page = (id: PowerupId) => (id === 'payments' ? 1 : 0);\n`;
  const [error] = check(powerupRepo({ [file]: typed }), { ...NO_DEBT, powerupIds: listed });
  assert.match(
    error,
    /^powerup id: "apps\/extension\/src\/home\/bodies\.tsx payments" is fixed\. Delete it/
  );
});

test('the command runs when started through a symlink', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'arch-link-'));
  roots.push(dir);
  const link = path.join(dir, 'check-architecture.mjs');
  symlinkSync(fileURLToPath(new URL('check-architecture.mjs', import.meta.url)), link);
  const { stdout, stderr } = spawnSync(process.execPath, [link], { encoding: 'utf8' });
  assert.match(`${stdout}${stderr}`, /^architecture: /m);
});
