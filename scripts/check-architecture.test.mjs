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

test('the command runs when started through a symlink', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'arch-link-'));
  roots.push(dir);
  const link = path.join(dir, 'check-architecture.mjs');
  symlinkSync(fileURLToPath(new URL('check-architecture.mjs', import.meta.url)), link);
  const { stdout, stderr } = spawnSync(process.execPath, [link], { encoding: 'utf8' });
  assert.match(`${stdout}${stderr}`, /^architecture: /m);
});
