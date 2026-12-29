import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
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

import { dump } from 'js-yaml';

import * as contracts from './check-contracts.mjs';

const { check } = contracts;

const POWERUP = 'packages/shared/src/powerups/demo';
const CONTRACT_PATH = `${POWERUP}/demo.contract.yaml`;

/** A valid Powerup contract for the fixture's `demo`; `overrides` replaces top-level keys (`undefined` removes one). */
const contract = (overrides = {}) =>
  Object.fromEntries(
    Object.entries({
      version: 1,
      owner: 'Ana',
      id: 'demo',
      kind: 'powerup',
      summary: 'Shows a demo.',
      backendRoutes: [],
      networkNode: 'none',
      leavesDevice: [],
      storage: [],
      onFailure: [],
      ...overrides,
    }).filter(([, value]) => value !== undefined)
  );

const MANIFEST =
  "import type { PowerupManifest } from '../manifest';\n\nexport const demoManifest = {\n  id: 'demo',\n  networks: ['solana-mainnet', 'solana-devnet'],\n  permissions: [],\n  endpoints: [],\n  programs: [],\n  locales: 'demo',\n  entries: { tab: 'demo' },\n} as const satisfies PowerupManifest;\n";

const roots = [];
afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const NONE = { networkOf: {}, uncovered: [], notOffered: [] };

/** `sources` reads the files of `architecture.yaml`: the repository's own, with one rule. */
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
  resolve: { packages: {}, aliases: [] },
  areas: {},
  outside: [],
  rules: [
    {
      id: 'console',
      kind: 'text',
      label: 'console',
      statement: 'x',
      fix: 'x',
      match: [{ pattern: 'console\\.log\\(', matches: 'console.log(x);', doesNotMatch: 'x' }],
      exceptionsNote: 'x',
      exceptions: [],
    },
  ],
};

/**
 * One minimal valid repository. `files` adds to it or replaces a file; `contractFiles` maps a
 * path to a contract object (written as YAML with js-yaml's `dump`) or to raw text. When the
 * check has no other finding, `docs/features/` holds what `lists` renders, as after `--write`.
 */
const repo = (files = {}, contractFiles = { [CONTRACT_PATH]: contract() }, lists = NONE) => {
  const root = mkdtempSync(path.join(tmpdir(), 'contracts-'));
  roots.push(root);
  const all = {
    'architecture.yaml': dump(BLUEPRINT),
    'packages/shared/src/powerups/manifest.ts':
      'export interface PowerupManifest {\n  id: string;\n  networks: readonly string[];\n}\n',
    'packages/shared/src/powerups/registry.ts':
      "import { demoManifest } from './demo/manifest';\n\nconst MANIFESTS = [demoManifest] as const;\n\nexport const POWERUPS = MANIFESTS;\n",
    [`${POWERUP}/manifest.ts`]: MANIFEST,
    [`${POWERUP}/useDemo.ts`]: "export const useDemo = () => 'demo';\n",
    [`${POWERUP}/locales/en.json`]: '{ "errors": { "failed": "Failed" } }\n',
    'packages/shared/src/storage/types.ts':
      "export const STORAGE_KEYS = {\n  SETTINGS: 'salmon_settings',\n  POWERUP_STATE: 'salmon_powerup_state',\n} as const;\n",
    'packages/shared/src/types/blockchain.ts':
      "export type SolanaNetworkId = 'solana-mainnet' | 'solana-devnet';\nexport type BitcoinNetworkId = 'bitcoin-mainnet' | 'bitcoin-testnet';\nexport type EthereumNetworkId = 'ethereum-mainnet' | 'ethereum-sepolia';\n",
    'packages/shared/src/locales/en/translation.json': '{ "common": { "retry": "Retry" } }\n',
    'packages/shared/src/api/client.ts':
      "import axios from 'axios';\n\nexport const apiClient = axios.create();\n\nexport async function get<T>(url: string): Promise<T> {\n  const response = await apiClient.get<T>(url);\n  return response.data;\n}\n\nexport { axios };\n",
    'packages/shared/src/api/index.ts': "export { apiClient, get, axios } from './client';\n",
    'packages/shared/src/api/config.ts':
      "export const getApiUrl = () => 'x';\nexport const getAnalyticsUrl = (store: boolean) => (store ? 'a' : 'b');\n",
    ...files,
  };
  for (const [file, value] of Object.entries(contractFiles))
    all[file] = typeof value === 'string' ? value : dump(value);
  for (const [file, content] of Object.entries(all)) {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  contracts.generate?.(root, lists);
  return root;
};

test('the minimal repository has no finding', () => {
  assert.deepEqual(check(repo(), NONE), []);
});

/** The findings of every rule but the uncovered list, which its own tests judge. */
const judged = (root, lists = NONE) =>
  check(root, lists).filter((error) => !error.startsWith('uncovered flow: '));
const findings = (contractFiles, files = {}) => judged(repo(files, contractFiles));
/** One finding starts with `<id> <field>: ` and says `text`. */
const assertFinding = (errors, id, field, text) =>
  assert.ok(
    errors.some((error) => error.startsWith(`${id} ${field}: `) && error.includes(text)),
    `no "${id} ${field}: …${text}…" in:\n${errors.join('\n')}`
  );

test('a file that is not YAML, or not a mapping, is a finding named by its stem', () => {
  const errors = findings({
    [CONTRACT_PATH]: 'summary: [unclosed\n',
    'apps/mobile/app/(app)/listed.contract.yaml': '- a\n- b\n',
  });
  assertFinding(errors, 'demo', 'file', 'is not valid YAML');
  assertFinding(errors, 'listed', 'file', 'is not a mapping');
  assert.equal(errors.length, 2);
});

test('an unknown top-level key and a missing required key are findings', () => {
  const errors = findings({ [CONTRACT_PATH]: contract({ colour: 'red', summary: undefined }) });
  assertFinding(errors, 'demo', 'colour', 'is not a contract key');
  assertFinding(errors, 'demo', 'summary', 'is missing');
});

test('a missing or unknown version names the known versions', () => {
  const missing = findings({ [CONTRACT_PATH]: contract({ version: undefined }) });
  assertFinding(missing, 'demo', 'version', 'Known versions: 1');
  const unknown = findings({ [CONTRACT_PATH]: contract({ version: 2 }) });
  assertFinding(unknown, 'demo', 'version', '2 is not a contract format version');
  assertFinding(unknown, 'demo', 'version', 'Known versions: 1');
});

test('an empty owner is a finding', () => {
  assertFinding(
    findings({ [CONTRACT_PATH]: contract({ owner: ' ' }) }),
    'demo',
    'owner',
    'is empty'
  );
});

test('an unknown kind is the only finding: the file is judged no further', () => {
  const errors = findings({ [CONTRACT_PATH]: contract({ kind: 'page', colour: 1, summary: 3 }) });
  assert.equal(errors.length, 1, errors.join('\n'));
  assertFinding(errors, 'demo', 'kind', 'page is not a kind');
});

test('a value of the wrong type is a finding, and the file is judged no further', () => {
  const errors = findings({ [CONTRACT_PATH]: contract({ summary: 3, id: 'other' }) });
  assert.equal(errors.length, 1, errors.join('\n'));
  assertFinding(errors, 'other', 'summary', 'is not a string');
});

test('every nested mapping allows only its keys, each with its type and the required ones present', () => {
  const errors = findings({
    [CONTRACT_PATH]: contract({
      onFailure: [{ when: 'x', outcome: 'y', colour: 'z' }],
      storage: [{ key: 'SETTINGS', what: 'x', colour: 'z' }],
      networkNode: { reads: ['getBalance'], why: 'x', colour: 'z' },
      handoffs: [{ at: 'a.ts#b', via: 3, colour: 'z' }],
      leavesDevice: ['salmon-backend'],
    }),
  });
  for (const field of ['onFailure', 'storage', 'networkNode', 'handoffs'])
    assertFinding(errors, 'demo', field, `colour is not a key of ${field}`);
  assertFinding(errors, 'demo', 'storage', 'use is missing');
  assertFinding(errors, 'demo', 'handoffs', 'via is not a string');
  assertFinding(errors, 'demo', 'handoffs', 'from is missing');
  assertFinding(errors, 'demo', 'leavesDevice', 'is not a list of mappings');
});

test('a flow contract allows only its keys, each with its type, nested ones included', () => {
  const errors = findings({
    [CONTRACT_PATH]: contract(),
    'packages/shared/src/hooks/zz-flow.contract.yaml': contract({
      id: 'zz-flow',
      kind: 'flow',
      entries: { mobile: { route: '/zz', colour: 'z' }, desktop: {} },
      chains: [{ name: 'solana', steps: [{ at: 'a.ts#b', handoff: { via: 3 } }] }],
      networks: 'solana-mainnet',
      alsoFrom: [1],
    }),
  });
  assertFinding(errors, 'zz-flow', 'entries', 'colour is not a key of entries.mobile');
  assertFinding(errors, 'zz-flow', 'entries', 'file is missing');
  assertFinding(errors, 'zz-flow', 'entries', 'desktop is not a key of entries');
  assertFinding(errors, 'zz-flow', 'chains', 'via is not a string');
  assertFinding(errors, 'zz-flow', 'networks', 'is not a list of strings');
  assertFinding(errors, 'zz-flow', 'alsoFrom', 'is not a list of strings');
  const powerupOnly = findings({ [CONTRACT_PATH]: contract({ chains: [] }) });
  assertFinding(powerupOnly, 'demo', 'chains', 'is not a contract key');
});

test('storage use is read, write or read-write; no written text is empty; a copy key names one text', () => {
  const errors = findings({
    [CONTRACT_PATH]: contract({
      summary: '',
      storage: [{ key: 'SETTINGS', use: 'sometimes', what: 'x' }],
      onFailure: [{ when: 'x', outcome: ' ', copy: ['demo.errors'] }],
    }),
  });
  assertFinding(errors, 'demo', 'summary', 'is empty');
  assertFinding(errors, 'demo', 'onFailure', 'onFailure[0].outcome is empty');
  assertFinding(errors, 'demo', 'storage', 'use is sometimes, not one of read, write, read-write');
  const copy = findings({
    [CONTRACT_PATH]: contract({ onFailure: [{ when: 'x', outcome: 'y', copy: ['demo.errors'] }] }),
  });
  assert.equal(copy.length, 1, copy.join('\n'));
  assertFinding(copy, 'demo', 'onFailure', 'demo.errors is not a text');
});

test('seenBy names a device flow that exists and cites the contract', () => {
  const FLOW = 'apps/mobile/.maestro/flows/faults/demo/failed.yaml';
  const row = (seenBy) => ({
    [CONTRACT_PATH]: contract({ onFailure: [{ when: 'x', outcome: 'y', seenBy }] }),
  });
  assert.deepEqual(findings(row([FLOW]), { [FLOW]: '# Contract demo, onFailure x\n' }), []);
  assertFinding(findings(row([FLOW])), 'demo', 'onFailure', `${FLOW} does not exist`);
  assertFinding(
    findings(row([FLOW]), { [FLOW]: '# another feature\n' }),
    'demo',
    'onFailure',
    `${FLOW} does not name the contract demo`
  );
  assertFinding(
    findings(row(['scripts/x.mjs'])),
    'demo',
    'onFailure',
    'scripts/x.mjs is not a flow of the device suites'
  );
});

test('a secret-shaped string anywhere in a contract is a finding', () => {
  for (const text of [
    'See https://x',
    'Calls api.host.io/path for it.',
    'Token abcdefghij0123456789 here.',
    'Program MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr is used.',
    'Reads user:pass@db.example.test first.',
    'Calls api.example.test?key=abc123 for it.',
  ]) {
    const errors = findings({
      [CONTRACT_PATH]: contract({
        onFailure: [
          { when: 'x', outcome: 'Nothing.' },
          { when: text, outcome: 'Nothing.' },
        ],
      }),
    });
    assertFinding(
      errors,
      'demo',
      'onFailure',
      'onFailure[1].when looks like a URL or a credential'
    );
    assert.ok(!errors.join('\n').includes(text), errors.join('\n'));
  }
});

test('the id equals the file stem and is unique', () => {
  const stem = findings({ [CONTRACT_PATH]: contract({ id: 'other' }) });
  assertFinding(stem, 'other', 'id', `differs from the file name ${CONTRACT_PATH}`);
  const twice = findings({
    [CONTRACT_PATH]: contract(),
    'packages/shared/src/hooks/demo.contract.yaml': contract(),
  });
  assertFinding(twice, 'demo', 'id', 'packages/shared/src/hooks/demo.contract.yaml');
});

test("the helpers shared with the backend behave as the backend's", () => {
  const { finding, looksSecret } = contracts;
  assert.equal(finding('a', 'b', 'c.', 'd.'), 'a b: c.\n  d.');
  for (const [text, secret] of [
    ['https://x', true],
    ['api.host.io/path', true],
    ['abcdefghij0123456789', true],
    ['MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', true],
    ['user:pass@db.example.test', true],
    ['api.example.test?key=abc123', true],
    ['api.ethplorer.io', false],
    ['getSignaturesForAddress', false],
    ['packages/shared/src/hooks/useTransactions.ts#useTransactions', false],
    ['GET /v1/solana-{env}/account/{address}/transactions', false],
    ['Is it paid? Ask again at 10:30.', false],
  ])
    assert.equal(looksSecret(text), secret, text);
  const { cell, label } = contracts;
  for (const [text, escaped] of [
    ['a|b', 'a\\|b'],
    ['a\\|b', 'a\\\\\\|b'],
    ['one\n  two', 'one two'],
    [3, '3'],
  ])
    assert.equal(cell(text), escaped, text);
  for (const [text, quoted] of [
    ['Alpha "fast" (main) {x}', '"Alpha #quot;fast#quot; (main) {x}"'],
    ['a|b', '"a\\|b"'],
  ])
    assert.equal(label(text), quoted, text);
});

test('the command runs when started through a symlink', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'contracts-link-'));
  roots.push(dir);
  const link = path.join(dir, 'check-contracts.mjs');
  symlinkSync(fileURLToPath(new URL('check-contracts.mjs', import.meta.url)), link);
  const { stdout, stderr } = spawnSync(process.execPath, [link], { encoding: 'utf8' });
  assert.match(`${stdout}${stderr}`, /^contracts: /m);
});

const S = 'packages/shared/src';
/** The code model of a fixture repository with `files` added; NETWORK_OF is `networkOf`. */
const modelOf = (files, networkOf = {}) => contracts.codeModel(repo(files), networkOf);
const keysAt = (model, at) =>
  model.calls
    .filter((call) => call.at === at)
    .map((call) => call.key)
    .sort();

test('module resolution: relative, the two packages, @/ per app, index files; bare packages are not followed', () => {
  const model = modelOf({
    [`${S}/a.ts`]: '',
    [`${S}/dir/index.ts`]: '',
    [`${S}/c.tsx`]: '',
    [`${S}/index.ts`]: '',
    'packages/ui/src/index.ts': '',
    'packages/ui/src/Button.tsx': '',
    'apps/extension/src/x.ts': '',
    'apps/extension/src/pages/p.tsx': '',
    'apps/mobile/src/x.ts': '',
    'apps/mobile/app/s.tsx': '',
  });
  const from = `${S}/b.ts`;
  for (const [file, specifier, resolved] of [
    [from, './a', `${S}/a.ts`],
    [from, './a.ts', `${S}/a.ts`],
    [from, './dir', `${S}/dir/index.ts`],
    [from, './c', `${S}/c.tsx`],
    ['apps/mobile/src/y.ts', '@salmon/shared', `${S}/index.ts`],
    ['apps/mobile/src/y.ts', '@salmon/shared/a', `${S}/a.ts`],
    ['apps/extension/src/y.ts', '@salmon/ui', 'packages/ui/src/index.ts'],
    ['apps/extension/src/y.ts', '@salmon/ui/Button', 'packages/ui/src/Button.tsx'],
    ['apps/extension/src/pages/p.tsx', '@/x', 'apps/extension/src/x.ts'],
    ['apps/mobile/app/s.tsx', '@/src/x', 'apps/mobile/src/x.ts'],
    [from, '@/x', null],
    [from, 'react', null],
    [from, './missing', null],
  ])
    assert.equal(model.resolve(file, specifier), resolved, `${file} ${specifier}`);
});

test('the walk follows symbols through barrels, namespaces, this and extends, and nothing else', () => {
  const model = modelOf({
    [`${S}/index.ts`]: "export * from './lib';\nexport { helper as aliased } from './helper';\n",
    [`${S}/lib.ts`]: 'export function libFn() {\n  return 1;\n}\nexport function unused() {}\n',
    [`${S}/helper.ts`]:
      'export const helper = () => other();\nconst other = () => 2;\nexport const lonely = 3;\n',
    [`${S}/ns.ts`]: 'export const a = 1;\nexport const b = 2;\n',
    [`${S}/base.ts`]:
      'export class Base {\n  run() {\n    return baseDep();\n  }\n}\nconst baseDep = () => 1;\n',
    [`${S}/marker.ts`]: 'export class Marker {\n  m() {}\n}\n',
    [`${S}/typed.ts`]: 'export type Typed = number;\nexport const typedValue = 1;\n',
    [`${S}/onlytype.ts`]: 'export class OnlyType {}\n',
    [`${S}/commented.ts`]: 'export const commented = () => 1;\n',
    [`${S}/register.ts`]: 'export const register = () => 1;\n',
    [`${S}/side.ts`]:
      "import { register } from './register';\n\nregister();\n\nexport const sideValue = 1;\n",
    [`${S}/start.ts`]: [
      "import { libFn, aliased } from './index';",
      "import * as ns from './ns';",
      "import { Base } from './base';",
      "import { Marker } from './marker';",
      "import type { Typed } from './typed';",
      "import { OnlyType } from './onlytype';",
      "import { commented } from './commented';",
      "import { sideValue } from './side';",
      '',
      'export class Account extends Base implements Marker {',
      '  go(): Typed {',
      '    return this.helperMember() + ns.a + sideValue;',
      '  }',
      '  helperMember() {',
      "    // commented() is not a call, nor is 'commented()' in a comment",
      '    return libFn() + aliased();',
      '  }',
      '}',
      '',
      'export const start = (x: OnlyType) => new Account().go();',
      '',
    ].join('\n'),
  });
  const reached = model.walk([`${S}/start.ts#Account.go`]);
  for (const node of [
    'start.ts#Account.helperMember',
    'lib.ts#libFn',
    'helper.ts#helper',
    'helper.ts#other',
    'ns.ts#a',
    'side.ts#sideValue',
    'register.ts#register',
  ])
    assert.ok(reached.has(`${S}/${node}`), node);
  for (const node of [
    'start.ts#start',
    'lib.ts#unused',
    'helper.ts#lonely',
    'ns.ts#b',
    'marker.ts#Marker',
    'onlytype.ts#OnlyType',
    'commented.ts#commented',
    'typed.ts#typedValue',
    'base.ts#Base',
  ])
    assert.ok(!reached.has(`${S}/${node}`), node);

  const fromClass = model.walk([`${S}/start.ts#start`]);
  for (const node of ['start.ts#Account', 'base.ts#Base', 'base.ts#Base.run', 'base.ts#baseDep'])
    assert.ok(fromClass.has(`${S}/${node}`), node);
  assert.ok(!fromClass.has(`${S}/marker.ts#Marker`));
});

const SERVICE = `${S}/api/services/thing.ts`;
const service = (body) => ({
  [SERVICE]: [
    "import { apiClient, get } from '../client';",
    "import type { SolanaNetworkId } from '../../types/blockchain';",
    '',
    body,
  ].join('\n'),
});

test('route keys are derived from the code, one example per row of the plan', () => {
  const model = modelOf(
    {
      ...service(
        [
          "export const rates = () => apiClient.get('/v1/exchange-rates');",
          'export const chart = (coinId: string) => apiClient.get(`/v1/chart/${coinId}`);',
          'export const history = (networkId: SolanaNetworkId, address: string) =>',
          '  apiClient.get(`/v1/${networkId}/account/${address}/transactions?limit=${10}`);',
          "export const stake = () => apiClient.get('/v1/solana-mainnet/skr/stake');",
          'export const build = (networkId: string, id: string) =>',
          '  apiClient.post(`/v1/${networkId}/powerups/${id}/build`, {});',
          "export const eth = (networkId: string = 'ethereum-mainnet', a: { address: string }) =>",
          '  get(`/v1/${networkId}/account/${a.address}/tokens`);',
        ].join('\n')
      ),
      [`${S}/analytics/transport.ts`]: [
        "import { getAnalyticsUrl } from '../api/config';",
        "export const EVENTS_ENDPOINT = '/v1/events';",
        'export function createHttpTransport(store: boolean) {',
        '  const url = `${getAnalyticsUrl(store)}${EVENTS_ENDPOINT}`;',
        "  return () => fetch(url, { method: 'POST' });",
        '}',
      ].join('\n'),
    },
    { [`${SERVICE}#build`]: 'solana' }
  );
  for (const [symbol, key] of [
    ['rates', 'GET /v1/exchange-rates'],
    ['chart', 'GET /v1/chart/{coinId}'],
    ['history', 'GET /v1/solana-{env}/account/{address}/transactions'],
    ['stake', 'GET /v1/solana-{env}/skr/stake'],
    ['build', 'POST /v1/solana-{env}/powerups/{id}/build'],
    ['eth', 'GET /v1/ethereum-{env}/account/{address}/tokens'],
  ])
    assert.deepEqual(keysAt(model, `${SERVICE}#${symbol}`), [key], symbol);
  assert.deepEqual(keysAt(model, `${S}/analytics/transport.ts#createHttpTransport`), [
    'POST /v1/events',
  ]);
  assert.deepEqual(model.findings, []);
});

test('an untyped network part is a finding naming NETWORK_OF; a listed entry that resolves or is gone is stale', () => {
  const files = service(
    [
      'export const build = (networkId: string) => apiClient.get(`/v1/${networkId}/x`);',
      'export const typed = (networkId: SolanaNetworkId) => apiClient.get(`/v1/${networkId}/y`);',
    ].join('\n')
  );
  const unlisted = judged(repo(files));
  assert.equal(unlisted.length, 1, unlisted.join('\n'));
  assert.match(unlisted[0], new RegExp(`^network part: ${SERVICE}#build\\n.*NETWORK_OF`));

  const stale = judged(repo(files), {
    uncovered: [],
    notOffered: [],
    networkOf: {
      [`${SERVICE}#build`]: 'solana',
      [`${SERVICE}#typed`]: 'solana',
      [`${SERVICE}#gone`]: 'bitcoin',
    },
  });
  assert.deepEqual(
    stale.map((error) => error.split('\n')[0]).sort(),
    [
      `network part: "${SERVICE}#typed" is fixed. Delete it from the list in scripts/check-contracts.mjs.`,
      `network part: "${SERVICE}#gone" is fixed. Delete it from the list in scripts/check-contracts.mjs.`,
    ].sort()
  );
});

test('a variable first argument is a finding', () => {
  const errors = judged(
    repo(service('export const any = (url: string) => apiClient.get(url);')),
    NONE
  );
  assert.equal(errors.length, 1, errors.join('\n'));
  assert.match(errors[0], new RegExp(`^backend call: ${SERVICE}#any `));
});

test('any use of the API client other than .<verb>(path) is "not a literal", matched by symbol', () => {
  for (const body of [
    "export const a = () => { const c = apiClient; return c.get('/v1/x'); };",
    "export const b = () => { const { post } = apiClient; return post('/v1/x'); };",
    "export const c = () => apiClient.request({ url: '/v1/x' });",
    "export const d = () => (apiClient as any)({ url: '/v1/x' });",
    "import { apiClient as renamed } from '../index';\nexport const e = () => renamed.request({ url: '/v1/x' });",
    "import * as api from '../index';\nexport const f = () => api.apiClient.request({ url: '/v1/x' });",
    'export const g = (k: string) => apiClient.get(`${BASE}/zz/${k}`);\nconst BASE = 1;',
  ]) {
    const errors = judged(repo(service(body)));
    assert.equal(errors.length, 1, `${body}\n${errors.join('\n')}`);
    assert.match(errors[0], /^backend call: .*not a literal/, body);
  }
});

test('the request helpers and the re-exported axios count through a barrel', () => {
  const model = modelOf({
    [SERVICE]: [
      "import { get, axios } from '../index';",
      "export const viaBarrel = () => get('/v1/x');",
      "export const outside = () => axios.get('https://example.test/x');",
    ].join('\n'),
  });
  assert.deepEqual(keysAt(model, `${SERVICE}#viaBarrel`), ['GET /v1/x']);
  assert.deepEqual(keysAt(model, `${SERVICE}#outside`), ['direct example.test']);
  assert.deepEqual(model.findings, []);
});

test('a fetch counts as the backend only when its address comes from the address helpers', () => {
  const file = `${S}/blockchain/thing.ts`;
  const model = modelOf({
    [file]: [
      "import { getApiUrl } from '../api/config';",
      "import { otherUrl } from './other';",
      "export const ours = () => fetch(`${getApiUrl()}/v1/x?a=1`, { method: 'POST' });",
      'export const theirs = () => fetch(`${otherUrl()}/v1/x`);',
    ].join('\n'),
    [`${S}/blockchain/other.ts`]: "export const otherUrl = () => 'https://b.io';\n",
  });
  assert.deepEqual(keysAt(model, `${file}#ours`), ['POST /v1/x']);
  assert.deepEqual(keysAt(model, `${file}#theirs`), [`direct ${file}#theirs`]);
});

test('a dynamic import or require of a literal is a use of the whole module', () => {
  const model = modelOf({
    [`${S}/lazy.ts`]: 'export const zzDyn = () => 1;\nexport const other = () => 2;\n',
    [`${S}/required.ts`]: 'export const req = () => 3;\n',
    [`${S}/start.ts`]: [
      "export const start = async () => (await import('./lazy')).zzDyn();",
      "export const startReq = () => require('./required').req();",
    ].join('\n'),
  });
  assert.ok(model.walk([`${S}/start.ts#start`]).has(`${S}/lazy.ts#zzDyn`));
  assert.ok(model.walk([`${S}/start.ts#startReq`]).has(`${S}/required.ts#req`));
});

test('a platform twin (.native.ts, .web.ts) is walked with the file it shadows', () => {
  const model = modelOf({
    [`${S}/utils/zz.ts`]: '',
    [`${S}/utils/zz.native.ts`]: "export const zz = () => fetch('https://other.test/x');\n",
    [`${S}/start.ts`]: "import { zz } from './utils/zz';\nexport const start = () => zz();\n",
  });
  const reached = model.walk([`${S}/start.ts#start`]);
  assert.ok(reached.has(`${S}/utils/zz.native.ts#zz`));
});

test('node calls, outside origins and the Ethereum provider are keyed', () => {
  const file = `${S}/blockchain/thing.ts`;
  const model = modelOf({
    [file]: [
      "import { fetchMint } from '@solana-program/token';",
      "import { JsonRpcProvider } from 'ethers';",
      "const MEMPOOL = 'https://mempool.space/api';",
      'export const balance = (rpc: any, a: string) => rpc.getBalance(a).send();',
      'export const watch = (subs: any, a: string) => subs.logsNotifications(a).subscribe();',
      'export const mint = (ctx: { rpc: unknown }, a: string) => fetchMint(ctx.rpc, a);',
      'export const notRpc = (a: string) => fetchMint(a);',
      "export const tokens = () => fetch('https://api.ethplorer.io/getTokens');",
      'export const tx = (id: string) => fetch(`${MEMPOOL}/tx/${id}`);',
      'export const anywhere = (url: string) => fetch(url);',
      "export const provider = () => new JsonRpcProvider('x');",
      "import { solanaRpcFor, type SolanaRpc } from './networks';",
      'export const split = (n: any, k: string) => {',
      '  const rpc = solanaRpcFor(n);',
      '  const req = rpc.getAccountInfo(k);',
      '  return req.send();',
      '};',
      'export const helper = (n: any, k: string) => fetchMint(solanaRpcFor(n), k);',
      'export const typed = (client: SolanaRpc) => wait(client.getEpochInfo());',
      'const wait = (x: unknown) => x;',
    ].join('\n'),
    [`${S}/blockchain/networks.ts`]:
      "import { createSolanaRpc } from '@solana/kit';\nexport type SolanaRpc = unknown;\nexport const solanaRpcFor = (n: string) => createSolanaRpc(n);\n",
  });
  for (const [symbol, key] of [
    ['split', 'solana-node getAccountInfo'],
    ['helper', 'solana-node fetchMint'],
    ['typed', 'solana-node getEpochInfo'],
    ['balance', 'solana-node getBalance'],
    ['watch', 'solana-node logsNotifications'],
    ['mint', 'solana-node fetchMint'],
    ['tokens', 'direct api.ethplorer.io'],
    ['tx', 'direct mempool.space'],
    ['anywhere', `direct ${file}#anywhere`],
    ['provider', `ethereum-node ${file}#provider`],
  ])
    assert.deepEqual(keysAt(model, `${file}#${symbol}`), [key], symbol);
  assert.deepEqual(keysAt(model, `${file}#notRpc`), []);
});

test('api/test-backend.ts, test files and test-utils are not production code', () => {
  const model = modelOf({
    [`${S}/api/test-backend.ts`]: "export const up = () => fetch('https://a.io/health');\n",
    [`${S}/api/services/thing.test.ts`]: "export const t = () => fetch('https://a.io/x');\n",
    [`${S}/test-utils/helper.ts`]:
      "import { apiClient } from '../api/client';\nimport { DEMO } from '../powerups/demo/useDemo';\nexport const h = () => apiClient.get(`/v1/${DEMO}`);\n",
  });
  assert.deepEqual(model.calls, []);
  assert.deepEqual(model.findings, []);
});

const USE_DEMO = `${POWERUP}/useDemo.ts`;
/** The fixture's Powerup code is `body`, importing the API client. */
const demoCode = (body) => ({
  [USE_DEMO]: ["import { apiClient } from '../../api/client';", '', body].join('\n'),
});
const ROUTE_CODE = demoCode(
  "export const useDemo = () => apiClient.get('/v1/solana-mainnet/demo');"
);
const ROUTE = 'GET /v1/solana-{env}/demo';
const BACKEND = [{ what: 'The address.', to: 'salmon-backend' }];

test('a registry manifest with no contract is a finding', () => {
  assertFinding(findings({}), 'demo', 'manifest', 'has no contract');
});

test('a Powerup contract in a folder with no registry manifest is a finding', () => {
  const errors = findings({
    [CONTRACT_PATH]: contract(),
    'packages/shared/src/powerups/ghost/ghost.contract.yaml': contract({ id: 'ghost' }),
  });
  assert.equal(errors.length, 1, errors.join('\n'));
  assertFinding(errors, 'ghost', 'id', 'no manifest in the registry');
});

test('a Powerup folder not named by its id is a finding', () => {
  const other = 'packages/shared/src/powerups/other';
  const errors = judged(
    repo(
      {
        'packages/shared/src/powerups/registry.ts':
          "import { demoManifest } from './other/manifest';\n\nconst MANIFESTS = [demoManifest] as const;\n",
        [`${other}/manifest.ts`]: MANIFEST,
      },
      { [`${other}/demo.contract.yaml`]: contract() }
    ),
    NONE
  );
  assert.equal(errors.length, 1, errors.join('\n'));
  assertFinding(errors, 'demo', 'id', `in ${other}`);
});

test('a key the manifest owns is refused in a Powerup contract, naming the manifest', () => {
  for (const key of ['networks', 'permissions', 'endpoints', 'programs', 'requires', 'entries'])
    assertFinding(
      findings({ [CONTRACT_PATH]: contract({ [key]: [] }) }),
      'demo',
      key,
      'is read from the manifest'
    );
});

test('a route the code calls and the contract omits names the Powerup, route, file and fix', () => {
  const errors = findings({ [CONTRACT_PATH]: contract({ leavesDevice: BACKEND }) }, ROUTE_CODE);
  assert.equal(errors.length, 1, errors.join('\n'));
  assert.equal(
    errors[0],
    `demo backendRoutes: the code calls ${ROUTE} in ${USE_DEMO} and the contract omits it.\n  Declare the route or remove the call.`
  );
  assert.deepEqual(
    findings(
      { [CONTRACT_PATH]: contract({ backendRoutes: [ROUTE], leavesDevice: BACKEND }) },
      ROUTE_CODE
    ),
    []
  );
});

test('a declared route, node read or endpoint the code no longer reaches is a finding', () => {
  const errors = findings(
    {
      [CONTRACT_PATH]: contract({
        backendRoutes: [ROUTE],
        networkNode: { reads: ['getBalance'], why: 'x' },
        leavesDevice: [...BACKEND, { what: 'x', to: 'solana-node' }],
      }),
    },
    { [`${POWERUP}/manifest.ts`]: MANIFEST.replace('endpoints: []', "endpoints: ['https://a.io']") }
  );
  assertFinding(errors, 'demo', 'backendRoutes', `${ROUTE} is declared and the code no longer`);
  assertFinding(errors, 'demo', 'networkNode', 'getBalance is declared and the code no longer');
  assertFinding(errors, 'demo', 'endpoints', 'https://a.io is in the manifest');
});

test('programs: a non-empty list needs allowedPrograms from the manifest; an empty one, no signature request', () => {
  const withPrograms = {
    [`${POWERUP}/manifest.ts`]: MANIFEST.replace('programs: []', "programs: ['P']"),
  };
  assertFinding(
    findings({ [CONTRACT_PATH]: contract() }, withPrograms),
    'demo',
    'programs',
    'allowedPrograms'
  );
  const passed = {
    ...withPrograms,
    [USE_DEMO]:
      "import { demoManifest } from './manifest';\n\nexport const useDemo = () => ({ allowedPrograms: demoManifest.programs });\n",
  };
  assert.deepEqual(findings({ [CONTRACT_PATH]: contract() }, passed), []);
  const signs = {
    [USE_DEMO]:
      "import { useRequestSignature } from '../../core/confirmation/SignatureRequestContext';\n\nexport const useDemo = () => useRequestSignature();\n",
    'packages/shared/src/core/confirmation/SignatureRequestContext.ts':
      'export const useRequestSignature = () => 1;\n',
  };
  assertFinding(
    findings({ [CONTRACT_PATH]: contract() }, signs),
    'demo',
    'programs',
    'useRequestSignature'
  );
});

test('a direct origin must be in the manifest endpoints; one the code does not spell out is a finding', () => {
  const host = demoCode("export const useDemo = () => fetch('https://b.io/x');");
  const leaves = { [CONTRACT_PATH]: contract({ leavesDevice: [{ what: 'x', to: 'host:b.io' }] }) };
  assertFinding(findings(leaves, host), 'demo', 'endpoints', 'omit https://b.io');
  const declared = {
    ...host,
    [`${POWERUP}/manifest.ts`]: MANIFEST.replace('endpoints: []', "endpoints: ['https://b.io']"),
  };
  assert.deepEqual(findings(leaves, declared), []);
  assertFinding(
    findings(
      { [CONTRACT_PATH]: contract() },
      demoCode('export const useDemo = (u: string) => fetch(u);')
    ),
    'demo',
    'endpoints',
    `${USE_DEMO}#useDemo fetches an address`
  );
});

test("a route whose chain is not one of the manifest's networks is a finding", () => {
  const code = demoCode(
    "import type { BitcoinNetworkId } from '../../types/blockchain';\nexport const useDemo = (networkId: BitcoinNetworkId) => apiClient.get(`/v1/${networkId}/x`);"
  );
  assertFinding(
    findings(
      {
        [CONTRACT_PATH]: contract({
          backendRoutes: ['GET /v1/bitcoin-{env}/x'],
          leavesDevice: BACKEND,
        }),
      },
      code
    ),
    'demo',
    'backendRoutes',
    'bitcoin is not a network of the manifest'
  );
});

test('a storage key not in STORAGE_KEYS and a copy key in neither locale are findings', () => {
  const errors = findings({
    [CONTRACT_PATH]: contract({
      storage: [
        { key: 'POWERUP_STATE', use: 'read', what: 'x' },
        { key: 'NOPE', use: 'read', what: 'x' },
      ],
      onFailure: [
        {
          when: 'x',
          outcome: 'y',
          copy: ['common.retry', 'demo.errors.failed', 'demo.errors.gone', 'common.gone'],
        },
      ],
    }),
  });
  assert.equal(errors.length, 3, errors.join('\n'));
  assertFinding(errors, 'demo', 'storage', 'NOPE is not a key of STORAGE_KEYS');
  assertFinding(errors, 'demo', 'onFailure', 'demo.errors.gone is not in');
  assertFinding(errors, 'demo', 'onFailure', 'common.gone is not in');
});

test('leavesDevice: a party not reached and a reached party with no entry are findings', () => {
  assertFinding(
    findings({ [CONTRACT_PATH]: contract({ leavesDevice: BACKEND }) }),
    'demo',
    'leavesDevice',
    'salmon-backend is declared and the code does not reach it'
  );
  assertFinding(
    findings({ [CONTRACT_PATH]: contract({ backendRoutes: [ROUTE] }) }, ROUTE_CODE),
    'demo',
    'leavesDevice',
    'the code reaches salmon-backend and no entry'
  );
});

const THING = `${S}/api/services/thing.ts#fetchThing`;
const CALLER = `${S}/utils/caller.ts#callIt`;
const HANDOFF_FILES = {
  [`${S}/api/services/thing.ts`]:
    "import { apiClient } from '../client';\n\nexport const fetchThing = () => apiClient.get('/v1/thing');\n",
  [`${S}/utils/wiring.ts`]:
    "import { fetchThing } from '../api/services/thing';\n\nexport const fns = { fetchThing };\n",
  [`${S}/utils/indirect.ts`]: "import { fns } from './wiring';\n\nexport const more = { fns };\n",
  [`${S}/utils/caller.ts`]:
    'export const callIt = (f: { fetchThing: () => unknown }) => f.fetchThing();\n',
  [USE_DEMO]:
    "import { callIt } from '../../utils/caller';\n\nexport const useDemo = (f: any) => callIt(f);\n",
};
const handoff = (fields) =>
  contract({
    backendRoutes: ['GET /v1/thing'],
    leavesDevice: BACKEND,
    handoffs: [{ from: CALLER, at: THING, via: `${S}/utils/wiring.ts`, ...fields }],
  });

test('a hand-off counts when the Powerup reaches its caller and its wiring file imports it', () => {
  assert.deepEqual(findings({ [CONTRACT_PATH]: handoff() }, HANDOFF_FILES), []);
  assertFinding(
    findings({ [CONTRACT_PATH]: handoff({ via: `${S}/utils/indirect.ts` }) }, HANDOFF_FILES),
    'demo',
    'handoffs',
    `${S}/utils/indirect.ts does not import ${THING}`
  );
  for (const field of ['at', 'from'])
    assertFinding(
      findings(
        { [CONTRACT_PATH]: handoff({ [field]: `${S}/utils/wiring.ts#gone` }) },
        HANDOFF_FILES
      ),
      'demo',
      'handoffs',
      'is not declared in that file'
    );
});

test('a hand-off whose caller the Powerup no longer reaches makes its routes stale', () => {
  const errors = findings(
    { [CONTRACT_PATH]: handoff() },
    { ...HANDOFF_FILES, [USE_DEMO]: "export const useDemo = () => 'demo';\n" }
  );
  assertFinding(errors, 'demo', 'handoffs', `the Powerup no longer reaches ${CALLER}`);
  assertFinding(
    errors,
    'demo',
    'backendRoutes',
    'GET /v1/thing is declared and the code no longer'
  );
});

test('sending an analytics event reaches the events route', () => {
  const files = {
    [`${S}/analytics/transport.ts`]: [
      "import { getAnalyticsUrl } from '../api/config';",
      'export function createHttpTransport(store: boolean) {',
      "  return () => fetch(`${getAnalyticsUrl(store)}/v1/events`, { method: 'POST' });",
      '}',
    ].join('\n'),
    [`${S}/analytics/client.ts`]:
      'let instance: { track: (e: string) => void } | null = null;\nexport function trackEvent(e: string) {\n  instance?.track(e);\n}\n',
    [`${S}/analytics/first-time.ts`]:
      "import { trackEvent } from './client';\nexport const trackFirstTime = (e: string) => trackEvent(e);\n",
    [USE_DEMO]:
      "import { trackFirstTime } from '../../analytics/first-time';\nexport const useDemo = () => trackFirstTime('x');\n",
  };
  assertFinding(
    findings({ [CONTRACT_PATH]: contract({ leavesDevice: BACKEND }) }, files),
    'demo',
    'backendRoutes',
    'the code calls POST /v1/events in packages/shared/src/analytics/client.ts'
  );
});

test('the components an app mounts for a Powerup are walked; a file importing only a constant is no screen', () => {
  const helper = {
    'apps/mobile/src/zz.ts':
      "import { apiClient } from '@salmon/shared/api/client';\nexport const zz = () => apiClient.get('/v1/solana-mainnet/zz/new');\n",
  };
  const mobile = {
    ...helper,
    'apps/mobile/src/powerups/index.ts':
      "import DemoTab from '../screens/DemoTab';\nexport function getPowerupTab(id: string) {\n  if (id === 'demo') return DemoTab;\n  return null;\n}\n",
    'apps/mobile/src/screens/DemoTab.tsx':
      "import { zz } from '../zz';\nexport default function DemoTab() {\n  const onPress = () => zz();\n  return onPress;\n}\n",
  };
  const extension = {
    ...helper,
    'apps/extension/src/pages/home/powerup-bodies.tsx':
      "import { DemoPage } from './DemoPage';\nexport function renderPowerupBody(id: string) {\n  if (id === 'demo' && DemoPage) return <DemoPage />;\n  return null;\n}\n",
    'apps/extension/src/pages/home/DemoPage.tsx':
      "import { zz } from '../../../../mobile/src/zz';\nexport const DemoPage = () => zz();\n",
  };
  for (const files of [mobile, extension])
    assertFinding(
      findings({ [CONTRACT_PATH]: contract({ leavesDevice: BACKEND }) }, files),
      'demo',
      'backendRoutes',
      'GET /v1/solana-{env}/zz/new'
    );
  const constantOnly = {
    ...helper,
    [USE_DEMO]: "export const useDemo = () => 'demo';\nexport const DEMO_MAX = 1;\n",
    'apps/mobile/app/(app)/staking.tsx':
      "import { DEMO_MAX } from '@salmon/shared/powerups/demo/useDemo';\nimport { zz } from '@/src/zz';\nexport default function Staking() {\n  return zz() + DEMO_MAX;\n}\n",
  };
  assert.deepEqual(findings({ [CONTRACT_PATH]: contract() }, constantOnly), []);
});

test('the mobile hooks folder is production code a Powerup screen reaches', () => {
  const files = {
    'apps/mobile/hooks/zzleakHook.ts':
      "export const useZz = () => fetch('https://other.test/x');\n",
    'apps/mobile/app/demo.tsx':
      "import { useDemo } from '@salmon/shared/powerups/demo/useDemo';\nimport { useZz } from '@/hooks/zzleakHook';\nexport default function Demo() {\n  return [useDemo(), useZz()];\n}\n",
  };
  assertFinding(
    findings({ [CONTRACT_PATH]: contract() }, files),
    'demo',
    'endpoints',
    'omit https://other.test'
  );
});

test('a registry whose MANIFESTS is not a literal list of names is one finding', () => {
  const errors = findings(
    { [CONTRACT_PATH]: contract() },
    {
      'packages/shared/src/powerups/registry.ts':
        "import { demoManifest } from './demo/manifest';\n\nconst MANIFESTS = [demoManifest].filter(Boolean);\n",
    }
  );
  assert.equal(errors.length, 1, errors.join('\n'));
  assert.match(errors[0], /^registry: .*MANIFESTS/);
});

test('the screens are the importers outside the folder: their calls count for the Powerup', () => {
  const files = {
    'packages/ui/src/DemoPage.tsx':
      "import { apiClient } from '@salmon/shared/api/client';\nimport { useDemo } from '@salmon/shared/powerups/demo/useDemo';\n\nexport const DemoPage = () => useDemo() + apiClient.get('/v1/page');\n",
  };
  assertFinding(
    findings({ [CONTRACT_PATH]: contract({ leavesDevice: BACKEND }) }, files),
    'demo',
    'backendRoutes',
    'the code calls GET /v1/page in packages/ui/src/DemoPage.tsx'
  );
});

const HOOKS = `${S}/hooks`;
const FLOW_PATH = `${HOOKS}/zz-history.contract.yaml`;
const USE_HIST = `${HOOKS}/useHist.ts#useHist`;
const RECENT = `${S}/blockchain/Acct.ts#Acct.recent`;
const FETCH_HIST = `${S}/api/services/hist.ts#fetchHist`;
const WATCH = `${HOOKS}/useWatch.ts#useWatch`;
const HIST_ROUTE = 'GET /v1/solana-{env}/hist';
const MOBILE_ENTRY = 'apps/mobile/app/(app)/hist.tsx';
const EXTENSION_ENTRY = 'apps/extension/src/pages/home/HomePage.tsx';
const SEND_ENTRY = 'apps/mobile/app/(app)/send/index.tsx';
const useHistIn = (name) =>
  `import { useHist } from '@salmon/shared/hooks/useHist';\nexport default function ${name}() {\n  return useHist({ recent: () => 1 });\n}\n`;
/** A history-like flow: hook → account method (handed over, wired in utils/account.ts) → service. */
const FLOW_FILES = {
  [`${HOOKS}/useHist.ts`]:
    'export const useHist = (account: { recent: () => unknown }) => account.recent();\n',
  [`${S}/blockchain/Acct.ts`]:
    "import { fetchHist } from '../api/services/hist';\n\nexport class Acct {\n  recent() {\n    return fetchHist('solana-mainnet');\n  }\n}\n",
  [`${S}/utils/account.ts`]:
    "import { Acct } from '../blockchain/Acct';\n\nexport const make = () => new Acct();\n",
  [`${S}/api/services/hist.ts`]: [
    "import { apiClient } from '../client';",
    "import type { SolanaNetworkId } from '../../types/blockchain';",
    'export const fetchHist = (networkId: SolanaNetworkId) => apiClient.get(`/v1/${networkId}/hist`);',
  ].join('\n'),
  [`${HOOKS}/useWatch.ts`]:
    'export const useWatch = (subs: any, a: string) => subs.logsNotifications(a).subscribe();\n',
  [MOBILE_ENTRY]: useHistIn('Hist'),
  [SEND_ENTRY]: useHistIn('Send'),
  [EXTENSION_ENTRY]: useHistIn('HomePage'),
  'apps/extension/src/pages/home/pages.ts': "export type PageView = 'home' | 'activity';\n",
};
const STEPS = [{ at: USE_HIST }, { at: RECENT, handoff: { via: `${S}/utils/account.ts` } }];
const flow = (overrides = {}) =>
  contract({
    id: 'zz-history',
    kind: 'flow',
    summary: 'Shows past items.',
    entries: {
      mobile: { route: '/hist', file: MOBILE_ENTRY },
      extension: { file: EXTENSION_ENTRY, page: 'activity' },
    },
    alsoFrom: [SEND_ENTRY],
    chains: [{ name: 'solana', steps: [...STEPS, { at: FETCH_HIST }] }],
    backendRoutes: [HIST_ROUTE],
    networkNode: { reads: ['logsNotifications'], at: WATCH, why: 'Refreshes.' },
    leavesDevice: [
      { what: 'The address.', to: 'salmon-backend' },
      { what: 'The address.', to: 'solana-node' },
    ],
    networks: ['solana-mainnet', 'solana-devnet'],
    ...overrides,
  });
/** Every finding of the fixture with the flow contract `value` and `files` added. */
const flowFindings = (value = flow(), files = {}, lists = NONE) =>
  check(
    repo({ ...FLOW_FILES, ...files }, { [CONTRACT_PATH]: contract(), [FLOW_PATH]: value }, lists),
    lists
  );

test('a flow whose entries, chain, routes, node reads and networks match the code has no finding', () => {
  assert.deepEqual(flowFindings(), []);
});

test("a mobile entry outside apps/mobile/app, or whose route is not the file's Expo Router path, is a finding", () => {
  const outside = flowFindings(
    flow({ entries: { mobile: { route: '/hist', file: `${HOOKS}/useHist.ts` } } })
  );
  assertFinding(
    outside,
    'zz-history',
    'entries',
    `${HOOKS}/useHist.ts is not under apps/mobile/app/`
  );
  const route = flowFindings(
    flow({ entries: { mobile: { route: '/app/hist', file: MOBILE_ENTRY } } })
  );
  assertFinding(route, 'zz-history', 'entries', '/app/hist is not the route of');
  assertFinding(route, 'zz-history', 'entries', 'Write /hist');
  const index = flowFindings(flow({ entries: { mobile: { route: '/send', file: SEND_ENTRY } } }));
  assert.deepEqual(index, []);
});

test('an extension page that is not a member of PageView is a finding', () => {
  assertFinding(
    flowFindings(flow({ entries: { extension: { file: EXTENSION_ENTRY, page: 'history' } } })),
    'zz-history',
    'entries',
    'history is not a member of PageView'
  );
});

test('an entry needs a mobile or an extension screen', () => {
  assertFinding(flowFindings(flow({ entries: {} })), 'zz-history', 'entries', 'names no screen');
});

test('an entry or an alsoFrom file that is missing, or whose walk reaches no first step, is a finding', () => {
  const lonely = { 'apps/mobile/app/(app)/other.tsx': 'export default function Other() {}\n' };
  assertFinding(
    flowFindings(flow({ alsoFrom: ['apps/mobile/app/(app)/other.tsx'] }), lonely),
    'zz-history',
    'alsoFrom',
    `apps/mobile/app/(app)/other.tsx reaches no first step`
  );
  assertFinding(
    flowFindings(
      flow({ entries: { mobile: { route: '/other', file: 'apps/mobile/app/(app)/other.tsx' } } }),
      lonely
    ),
    'zz-history',
    'entries',
    `apps/mobile/app/(app)/other.tsx does not reach ${USE_HIST}`
  );
  assertFinding(
    flowFindings(flow({ alsoFrom: ['apps/mobile/app/(app)/gone.tsx'] })),
    'zz-history',
    'alsoFrom',
    'apps/mobile/app/(app)/gone.tsx does not exist'
  );
});

test('a step whose file is missing, or whose symbol is only re-exported there, is a finding', () => {
  const missing = flowFindings(
    flow({ chains: [{ name: 'solana', steps: [...STEPS, { at: `${S}/api/gone.ts#fetchHist` }] }] })
  );
  assertFinding(
    missing,
    'zz-history',
    'chains',
    `${S}/api/gone.ts#fetchHist is not declared in that file`
  );
  const reexported = flowFindings(
    flow({
      chains: [
        { name: 'solana', steps: [...STEPS, { at: `${S}/api/services/index.ts#fetchHist` }] },
      ],
    }),
    { [`${S}/api/services/index.ts`]: "export { fetchHist } from './hist';\n" }
  );
  assertFinding(
    reexported,
    'zz-history',
    'chains',
    `${S}/api/services/index.ts#fetchHist is not declared`
  );
});

test('a step that reaches neither the next step nor its hand-off proof names the broken link', () => {
  const noHandoff = flowFindings(
    flow({
      chains: [{ name: 'solana', steps: [{ at: USE_HIST }, { at: RECENT }, { at: FETCH_HIST }] }],
    })
  );
  assertFinding(noHandoff, 'zz-history', 'chains', `${USE_HIST} does not reach ${RECENT}`);
  const badVia = flowFindings(
    flow({
      chains: [
        {
          name: 'solana',
          steps: [
            { at: USE_HIST },
            { at: RECENT, handoff: { via: `${HOOKS}/useWatch.ts` } },
            { at: FETCH_HIST },
          ],
        },
      ],
    })
  );
  assertFinding(badVia, 'zz-history', 'chains', `${HOOKS}/useWatch.ts does not import ${RECENT}`);
});

test('modules in the wrong order with every link present pass', () => {
  const files = {
    [`${S}/api/services/hist.ts`]: [
      "import { apiClient } from '../client';",
      "import type { SolanaNetworkId } from '../../types/blockchain';",
      "import { useHist } from '../../hooks/useHist';",
      'export const fetchHist = (networkId: SolanaNetworkId) => useHist({ recent: () => apiClient.get(`/v1/${networkId}/hist`) });',
    ].join('\n'),
    [`${HOOKS}/useHist.ts`]:
      "import { fetchHist } from '../api/services/hist';\nexport const useHist = (account: { recent: () => unknown }) => account.recent() ?? fetchHist('solana-mainnet');\n",
  };
  const reversed = flow({
    chains: [{ name: 'solana', steps: [{ at: FETCH_HIST }, { at: USE_HIST }] }],
  });
  const errors = check(
    repo(
      { ...FLOW_FILES, ...files },
      {
        [CONTRACT_PATH]: contract(),
        [`${S}/api/services/zz-history.contract.yaml`]: reversed,
      }
    ),
    NONE
  );
  assert.deepEqual(errors, []);
});

test("networkNode.at is walked: its node reads count, and without it they are not the flow's", () => {
  const without = flowFindings(flow({ networkNode: { reads: ['logsNotifications'], why: 'x' } }));
  assertFinding(
    without,
    'zz-history',
    'networkNode',
    'logsNotifications is declared and the code no longer'
  );
});

test('an unknown network id, an empty networks, a chain with no network, a network with no chain are findings', () => {
  assertFinding(
    flowFindings(flow({ networks: ['solana-mainnet', 'solana-moon'] })),
    'zz-history',
    'networks',
    'solana-moon is not a network id of the wallet'
  );
  assertFinding(flowFindings(flow({ networks: [] })), 'zz-history', 'networks', 'is empty');
  assertFinding(
    flowFindings(flow({ networks: ['bitcoin-mainnet'] })),
    'zz-history',
    'networks',
    'the chain solana has no network'
  );
  assertFinding(
    flowFindings(flow({ networks: ['solana-mainnet', 'ethereum-mainnet'] })),
    'zz-history',
    'networks',
    'ethereum-mainnet is on no chain of the flow'
  );
  assertFinding(
    flowFindings(flow({ chains: [{ name: 'tron', steps: [...STEPS, { at: FETCH_HIST }] }] })),
    'zz-history',
    'chains',
    'tron is not a chain'
  );
});

test("a flow contract not beside its first step's file is a finding", () => {
  const errors = check(
    repo(FLOW_FILES, {
      [CONTRACT_PATH]: contract(),
      [`${S}/api/zz-history.contract.yaml`]: flow(),
    }),
    NONE
  );
  assertFinding(errors, 'zz-history', 'chains', `placed in ${S}/api; it belongs in ${HOOKS}`);
});

test('a route the chain calls that the flow omits names the feature, the file and the route', () => {
  const errors = flowFindings(flow({ backendRoutes: [] }));
  assertFinding(
    errors,
    'zz-history',
    'backendRoutes',
    `the code calls ${HIST_ROUTE} in ${S}/api/services/hist.ts and the contract omits it`
  );
  const stale = flowFindings(flow({ backendRoutes: [HIST_ROUTE, 'GET /v1/solana-{env}/zz'] }));
  assertFinding(
    stale,
    'zz-history',
    'backendRoutes',
    'GET /v1/solana-{env}/zz is declared and the code no longer'
  );
});

test('a fetch reached through a fallback, (x ?? fetch)(…) or (x || fetch)(…), is keyed as fetch is', () => {
  const file = `${S}/blockchain/merchant.ts`;
  const model = modelOf({
    [file]: [
      'let custom: typeof fetch | null = null;',
      'export const nullish = (link: { url: string }) => (custom ?? fetch)(link.url);',
      'export const or = (link: { url: string }) => (custom || fetch)(link.url);',
      "export const literal = () => (custom ?? fetch)('https://pay.example.io/x');",
      'export const other = (link: { url: string }) => (custom ?? other)(link.url);',
    ].join('\n'),
  });
  for (const [symbol, key] of [
    ['nullish', `direct ${file}#nullish`],
    ['or', `direct ${file}#or`],
    ['literal', 'direct pay.example.io'],
  ])
    assert.deepEqual(keysAt(model, `${file}#${symbol}`), [key], symbol);
  assert.deepEqual(keysAt(model, `${file}#other`), []);
});

const ASK = `${S}/api/services/hist.ts#ask`;
const RUNTIME = 'host-chosen-at-runtime';
/** The history fixture whose service also asks a server whose address arrives at run time. */
const ASK_FILES = (call = '(custom ?? fetch)(link.url)') => ({
  [`${S}/api/services/hist.ts`]: [
    "import { apiClient } from '../client';",
    "import type { SolanaNetworkId } from '../../types/blockchain';",
    'let custom: typeof fetch | null = null;',
    `export const ask = (link: { url: string }) => ${call};`,
    'export const fetchHist = (networkId: SolanaNetworkId, link: { url: string }) => [ask(link), apiClient.get(`/v1/${networkId}/hist`)];',
  ].join('\n'),
});
const runtimeEntry = (fields = {}) => ({
  what: 'The address.',
  to: RUNTIME,
  at: ASK,
  chosenBy: 'the link the user scanned',
  ...fields,
});
const withRuntime = (entry = runtimeEntry()) =>
  flow({ leavesDevice: [...flow().leavesDevice, entry] });

test('a fetch to an address chosen at run time passes only when a contract declares it at its symbol', () => {
  assertFinding(
    flowFindings(flow(), ASK_FILES()),
    'zz-history',
    'leavesDevice',
    `${ASK} fetches an address the code does not spell out`
  );
  assert.deepEqual(flowFindings(withRuntime(), ASK_FILES()), []);
  assertFinding(
    flowFindings(
      withRuntime(runtimeEntry({ at: `${S}/api/services/hist.ts#fetchHist` })),
      ASK_FILES()
    ),
    'zz-history',
    'leavesDevice',
    `${ASK} fetches an address the code does not spell out`
  );
});

test('a server chosen at run time needs at and chosenBy, and only that party takes them', () => {
  const errors = flowFindings(
    withRuntime(runtimeEntry({ at: undefined, chosenBy: undefined })),
    ASK_FILES()
  );
  assertFinding(errors, 'zz-history', 'leavesDevice', `to: ${RUNTIME} needs at`);
  assertFinding(errors, 'zz-history', 'leavesDevice', `to: ${RUNTIME} needs chosenBy`);
  assertFinding(
    flowFindings(
      flow({
        leavesDevice: [
          { what: 'x', to: 'salmon-backend', at: ASK, chosenBy: 'y' },
          flow().leavesDevice[1],
        ],
      })
    ),
    'zz-history',
    'leavesDevice',
    `at and chosenBy belong only to to: ${RUNTIME}`
  );
});

test('a declared run-time server whose symbol is missing, unreached, or has a readable address is a finding', () => {
  assertFinding(
    flowFindings(withRuntime(runtimeEntry({ at: `${S}/api/services/hist.ts#gone` })), ASK_FILES()),
    'zz-history',
    'leavesDevice',
    `${S}/api/services/hist.ts#gone is not declared in that file`
  );
  assertFinding(
    flowFindings(withRuntime(), {
      [`${S}/api/services/elsewhere.ts`]:
        'export const ask = (link: { url: string }) => fetch(link.url);\n',
    }),
    'zz-history',
    'leavesDevice',
    `${ASK} is not declared in that file`
  );
  const unreached = {
    ...ASK_FILES(),
    [`${S}/api/services/hist.ts`]: ASK_FILES()[`${S}/api/services/hist.ts`].replace(
      '[ask(link), ',
      '['
    ),
  };
  assertFinding(
    flowFindings(withRuntime(), unreached),
    'zz-history',
    'leavesDevice',
    `${ASK} is declared as ${RUNTIME} and the code does not reach it`
  );
  const errors = flowFindings(
    withRuntime(),
    ASK_FILES("(custom ?? fetch)('https://pay.example.io/x')")
  );
  assertFinding(
    errors,
    'zz-history',
    'leavesDevice',
    `${ASK} fetches an address the check reads (pay.example.io)`
  );
});

test('a Powerup names its origins in the manifest, never a server chosen at run time', () => {
  const code = demoCode('export const useDemo = (u: string) => fetch(u);');
  const errors = findings(
    {
      [CONTRACT_PATH]: contract({
        leavesDevice: [{ what: 'x', to: RUNTIME, at: `${USE_DEMO}#useDemo`, chosenBy: 'y' }],
      }),
    },
    code
  );
  assertFinding(errors, 'demo', 'leavesDevice', `${RUNTIME} is for flows`);
  assertFinding(errors, 'demo', 'endpoints', `${USE_DEMO}#useDemo fetches an address`);
});

test('a run-time server a flow declares is covered; undeclared, it is an uncovered unit', () => {
  const unit = `direct ${ASK}`;
  assert.deepEqual(
    flowFindings(withRuntime(), ASK_FILES(), NONE).filter((e) => e.startsWith('uncovered')),
    []
  );
  const root = repo(
    { ...FLOW_FILES, ...ASK_FILES() },
    { [CONTRACT_PATH]: contract(), [FLOW_PATH]: flow() },
    NONE
  );
  assert.ok(
    check(root, NONE).some((e) => e.startsWith(`uncovered flow: ${unit}\n`)),
    check(root, NONE).join('\n')
  );
});

test('a flow that sends an analytics event declares the events route', () => {
  const files = {
    [`${S}/analytics/transport.ts`]:
      "import { getAnalyticsUrl } from '../api/config';\nexport function createHttpTransport(store: boolean) {\n  return () => fetch(`${getAnalyticsUrl(store)}/v1/events`, { method: 'POST' });\n}\n",
    [`${S}/analytics/client.ts`]: 'export function trackEvent(e: string) {\n  return e;\n}\n',
    [`${HOOKS}/useHist.ts`]:
      "import { trackEvent } from '../analytics/client';\nexport const useHist = (account: { recent: () => unknown }) => trackEvent('x') ?? account.recent();\n",
  };
  assertFinding(flowFindings(flow(), files), 'zz-history', 'backendRoutes', 'POST /v1/events');
});

const UNIT_FILES = {
  [`${S}/api/services/other.ts`]:
    "import { apiClient } from '../client';\nexport const rates = () => apiClient.get('/v1/zz-rates');\n",
};

test('a unit no flow contract declares and the list omits is a finding', () => {
  const errors = flowFindings(flow(), UNIT_FILES);
  assert.deepEqual(errors, [
    "uncovered flow: GET /v1/zz-rates\n  Add a flow contract that declares it. Adding it to UNCOVERED_FLOWS needs the owner's agreement.",
  ]);
  assert.deepEqual(
    flowFindings(flow(), UNIT_FILES, { ...NONE, uncovered: ['GET /v1/zz-rates'] }),
    []
  );
});

test('UNCOVERED_FLOWS is empty, and a new unit no contract declares fails with it', () => {
  assert.deepEqual(contracts.UNCOVERED_FLOWS, []);
  const lists = { networkOf: {}, notOffered: [] };
  const root = repo(
    { ...FLOW_FILES, ...UNIT_FILES },
    { [CONTRACT_PATH]: contract(), [FLOW_PATH]: flow() },
    lists
  );
  assert.deepEqual(check(root, lists), [
    "uncovered flow: GET /v1/zz-rates\n  Add a flow contract that declares it. Adding it to UNCOVERED_FLOWS needs the owner's agreement.",
  ]);
});

test('an entry a flow contract declares, or whose unit is gone, is a finding', () => {
  const errors = flowFindings(
    flow(),
    {},
    { ...NONE, uncovered: [HIST_ROUTE, 'solana-node getGone'] }
  );
  assert.deepEqual(errors.map((error) => error.split('\n')[0]).sort(), [
    `uncovered flow: "${HIST_ROUTE}" is fixed. Delete it from the list in scripts/check-contracts.mjs.`,
    'uncovered flow: "solana-node getGone" is fixed. Delete it from the list in scripts/check-contracts.mjs.',
  ]);
});

test('a route a Powerup contract declares and no other code reaches is covered', () => {
  const declared = { [CONTRACT_PATH]: contract({ backendRoutes: [ROUTE], leavesDevice: BACKEND }) };
  assert.deepEqual(check(repo(ROUTE_CODE, declared), NONE), []);
  const screen = {
    ...ROUTE_CODE,
    'apps/mobile/app/(app)/demo.tsx':
      "import { useDemo } from '@salmon/shared/powerups/demo/useDemo';\nexport default function Demo() {\n  return useDemo();\n}\n",
  };
  assert.deepEqual(check(repo(screen, declared), NONE), []);
  assert.deepEqual(
    check(repo(ROUTE_CODE, declared), { ...NONE, uncovered: [ROUTE] }).map((e) => e.split('\n')[0]),
    [`uncovered flow: "${ROUTE}" is fixed. Delete it from the list in scripts/check-contracts.mjs.`]
  );
});

test('a route a Powerup declares stays uncovered while app code outside every Powerup reaches it', () => {
  const files = {
    [`${S}/api/services/demo.ts`]:
      "import { apiClient } from '../client';\nexport const fetchDemo = () => apiClient.get('/v1/solana-mainnet/demo');\n",
    [USE_DEMO]:
      "import { fetchDemo } from '../../api/services/demo';\nexport const useDemo = () => fetchDemo();\n",
    [`${S}/hooks/useCore.ts`]:
      "import { fetchDemo } from '../api/services/demo';\nexport const useCore = () => fetchDemo();\n",
    'apps/extension/src/pages/home/CorePage.tsx':
      "import { useCore } from '@salmon/shared/hooks/useCore';\nexport const CorePage = () => useCore();\n",
  };
  const declared = { [CONTRACT_PATH]: contract({ backendRoutes: [ROUTE], leavesDevice: BACKEND }) };
  assert.deepEqual(
    check(repo(files, declared), NONE).map((error) => error.split('\n')[0]),
    [`uncovered flow: ${ROUTE}`]
  );
  const { 'apps/extension/src/pages/home/CorePage.tsx': _, ...noCore } = files;
  assert.deepEqual(check(repo(noCore, declared), NONE), []);
});

const ETH_FILES = {
  [`${S}/api/services/ethereum.ts`]: [
    "import { apiClient } from '../client';",
    "import type { EthereumNetworkId } from '../../types/blockchain';",
    'export const ethBalance = (networkId: EthereumNetworkId) => apiClient.get(`/v1/${networkId}/zz`);',
  ].join('\n'),
  [`${S}/blockchain/ethereum/Eth.ts`]:
    "export const ethTokens = () => fetch('https://api.eth.test/x');\n",
};
const ETH_UNITS = ['GET /v1/ethereum-{env}/zz', 'direct api.eth.test'];

test('a unit of Ethereum code no contract declares belongs on the not-offered list, not the uncovered one', () => {
  const first = (lists) =>
    check(repo(ETH_FILES, undefined, lists), lists)
      .map((error) => error.split('\n')[0])
      .sort();
  assert.deepEqual(first(NONE), ETH_UNITS.map((unit) => `not-offered network: ${unit}`).sort());
  assert.deepEqual(first({ ...NONE, notOffered: ETH_UNITS }), []);
  assert.deepEqual(
    first({ ...NONE, uncovered: ETH_UNITS }),
    [
      ...ETH_UNITS.map((unit) => `not-offered network: ${unit}`),
      ...ETH_UNITS.map(
        (unit) =>
          `uncovered flow: "${unit}" is fixed. Delete it from the list in scripts/check-contracts.mjs.`
      ),
    ].sort()
  );
  assert.deepEqual(first({ ...NONE, notOffered: [...ETH_UNITS, 'direct gone.test'] }), [
    'not-offered network: "direct gone.test" is fixed. Delete it from the list in scripts/check-contracts.mjs.',
  ]);
});

test('a unit that is not only Ethereum code cannot be put on the not-offered list', () => {
  const files = {
    ...ETH_FILES,
    ...service("export const sol = () => apiClient.get('/v1/solana-mainnet/zz');"),
    [`${S}/utils/both.ts`]: "export const both = () => fetch('https://api.eth.test/y');\n",
  };
  const errors = check(repo(files), {
    ...NONE,
    uncovered: ['GET /v1/solana-{env}/zz', 'direct api.eth.test'],
    notOffered: ['GET /v1/ethereum-{env}/zz', 'GET /v1/solana-{env}/zz', 'direct api.eth.test'],
  });
  assert.deepEqual(errors.map((error) => error.split('\n')[0]).sort(), [
    'not-offered network: "GET /v1/solana-{env}/zz" is not code of a network the backend does not offer.',
    'not-offered network: "direct api.eth.test" is not code of a network the backend does not offer.',
  ]);
});

test('an address a config function builds from literals is read: each host is its own unit', () => {
  const file = `${S}/api/services/btc.ts`;
  const model = modelOf({
    [`${S}/config/relays.ts`]: [
      "export const RELAYS = { main: ['https://a.test/api', 'https://b.test/api'] } as const;",
      'export function getRelays(networkId: string): readonly string[] {',
      "  return networkId === 'x' ? RELAYS.main : RELAYS.main;",
      '}',
      'export const getHexUrls = (networkId: string, id: string) =>',
      '  getRelays(networkId).map((relay) => `${relay}/${id}/hex`);',
    ].join('\n'),
    [file]: [
      "import { getRelays, getHexUrls } from '../../config/relays';",
      'export const fetchHex = async (networkId: string, id: string) => {',
      '  for (const url of getHexUrls(networkId, id)) await fetch(url);',
      '};',
      "async function post(url: string) {\n  return fetch(url, { method: 'POST' });\n}",
      'export const broadcast = async (networkId: string) => {',
      '  const [primary, fallback] = getRelays(networkId);',
      '  return (await post(primary)) ?? post(fallback);',
      '};',
      'async function postAnywhere(url: string) {\n  return fetch(url);\n}',
      'export const anywhere = (url: string) => postAnywhere(url);',
    ].join('\n'),
  });
  assert.deepEqual(keysAt(model, `${file}#fetchHex`), ['direct a.test', 'direct b.test']);
  assert.deepEqual(keysAt(model, `${file}#post`), ['direct a.test', 'direct b.test']);
  assert.deepEqual(keysAt(model, `${file}#postAnywhere`), [`direct ${file}#postAnywhere`]);
});

const PROVIDER = `${S}/contexts/ZzProvider.tsx#ZzProvider`;
const APP_PATH = `${S}/contexts/zz-rates.contract.yaml`;
const MOUNT = 'apps/mobile/src/providers/AppProviders.tsx';
const APP_FILES = {
  [`${S}/contexts/ZzProvider.tsx`]:
    "import { fetchRates } from '../api/services/rates';\nexport function ZzProvider() {\n  return fetchRates();\n}\n",
  [`${S}/api/services/rates.ts`]:
    "import { apiClient } from '../client';\nexport const fetchRates = () => apiClient.get('/v1/zz-rates');\n",
  [MOUNT]:
    "import { ZzProvider } from '@salmon/shared/contexts/ZzProvider';\nexport const AppProviders = () => ZzProvider();\n",
  'apps/extension/src/AppProviders.tsx':
    "import { ZzProvider } from '@salmon/shared/contexts/ZzProvider';\nexport const AppProviders = () => ZzProvider();\n",
};
const appFlow = (overrides = {}) =>
  contract({
    id: 'zz-rates',
    kind: 'flow',
    summary: 'Reads rates.',
    entries: {},
    alsoFrom: [MOUNT, 'apps/extension/src/AppProviders.tsx'],
    chains: [{ name: 'app', steps: [{ at: PROVIDER }] }],
    backendRoutes: ['GET /v1/zz-rates'],
    leavesDevice: BACKEND,
    networks: [],
    ...overrides,
  });
const appFindings = (value) =>
  check(repo(APP_FILES, { [CONTRACT_PATH]: contract(), [APP_PATH]: value }, NONE), NONE);

test('an app-wide chain starts at a provider, entered where each app mounts it, and its reach is compared both ways', () => {
  assert.deepEqual(appFindings(appFlow()), []);
  const text = contracts.render(
    repo(APP_FILES, { [CONTRACT_PATH]: contract(), [APP_PATH]: appFlow() }, NONE),
    NONE
  );
  assert.match(
    text.get('docs/features/zz-rates.md'),
    /\| Mobile app \| `[^`]+AppProviders\.tsx`, mounts it \| check \|/
  );
  assertFinding(
    appFindings(appFlow({ backendRoutes: [] })),
    'zz-rates',
    'backendRoutes',
    'the code calls GET /v1/zz-rates'
  );
});

test('an app-wide flow names no screen, serves every network, mounts somewhere and is alone in its contract', () => {
  assertFinding(
    appFindings(appFlow({ entries: { mobile: { route: '/hist', file: MOBILE_ENTRY } } })),
    'zz-rates',
    'entries',
    'an app-wide flow names no screen'
  );
  assertFinding(
    appFindings(appFlow({ networks: ['solana-mainnet'] })),
    'zz-rates',
    'networks',
    'an app-wide flow belongs to no network'
  );
  assertFinding(
    appFindings(appFlow({ alsoFrom: [] })),
    'zz-rates',
    'alsoFrom',
    'names no file that mounts'
  );
  assertFinding(
    appFindings(
      appFlow({
        chains: [
          { name: 'app', steps: [{ at: PROVIDER }] },
          { name: 'solana', steps: [{ at: PROVIDER }] },
        ],
      })
    ),
    'zz-rates',
    'chains',
    'app shares the contract with a network chain'
  );
});

test('while any contract has a shape error, the uncovered list is not compared', () => {
  const errors = flowFindings(flow({ summary: 3 }), UNIT_FILES, {
    ...NONE,
    uncovered: ['zz gone'],
  });
  assert.equal(errors.length, 1, errors.join('\n'));
  assertFinding(errors, 'zz-history', 'summary', 'is not a string');
});

const FEATURES = 'docs/features';
const DEMO_PAGE = `${FEATURES}/demo.md`;
const FLOW_PAGE = `${FEATURES}/zz-history.md`;
const ADDRESS = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
const RENDER_LISTS = { networkOf: {}, uncovered: ['GET /v1/zz-rates'], notOffered: [] };
/** A Powerup with a hand-off, a program, storage and failures, beside the history-like flow. */
const RENDER_FILES = {
  ...FLOW_FILES,
  ...UNIT_FILES,
  ...HANDOFF_FILES,
  [`${POWERUP}/manifest.ts`]: MANIFEST.replace('programs: []', 'programs: [DEMO_PROGRAM]').replace(
    "';\n\nexport",
    "';\nimport { DEMO_PROGRAM } from '../../core/verify';\n\nexport"
  ),
  [`${S}/core/verify.ts`]: `export const DEMO_PROGRAM = '${ADDRESS}';\n`,
  [USE_DEMO]: [
    "import { callIt } from '../../utils/caller';",
    "import { demoManifest } from './manifest';",
    '',
    'export const useDemo = (f: any) => ({ allowedPrograms: demoManifest.programs, r: callIt(f) });',
  ].join('\n'),
  'apps/mobile/src/components/DemoScreen.tsx':
    "import { useDemo } from '@salmon/shared/powerups/demo/useDemo';\n\nexport const DemoScreen = () => useDemo(1);\n",
  'packages/ui/src/components/DemoPage.tsx':
    "import { useDemo } from '@salmon/shared/powerups/demo/useDemo';\n\nexport const DemoPage = () => useDemo(1);\n",
};
const RENDER_CONTRACTS = {
  [FLOW_PATH]: flow(),
  [CONTRACT_PATH]: {
    ...handoff(),
    leavesDevice: [{ what: 'The address a\\|b.', to: 'salmon-backend' }],
    storage: [{ key: 'SETTINGS', field: 'theme', use: 'read', what: 'The theme.' }],
    inMemory: 'The last answer, until the screen closes.',
    onFailure: [
      { when: 'It says "no".', outcome: 'Shown.', copy: ['demo.errors.failed', 'common.retry'] },
    ],
  },
};
const renderRepo = () => repo(RENDER_FILES, RENDER_CONTRACTS, RENDER_LISTS);
const diagramOf = (text) => text.split('```mermaid\n')[1].split('```')[0];
/** Every file under `docs/features/` of `root`, by repository path. */
const generatedFiles = (root) =>
  new Map(
    readdirSync(path.join(root, FEATURES))
      .sort()
      .map((name) => [`${FEATURES}/${name}`, readFileSync(path.join(root, FEATURES, name), 'utf8')])
  );

test('rendering is byte-identical run to run, with no date, no machine path and no carriage return', () => {
  const root = renderRepo();
  assert.deepEqual(check(root, RENDER_LISTS), []);
  const first = contracts.render(root, RENDER_LISTS);
  const second = contracts.render(root, RENDER_LISTS);
  assert.deepEqual([...first.keys()].sort(), [
    `${FEATURES}/README.md`,
    DEMO_PAGE,
    `${FEATURES}/index.json`,
    FLOW_PAGE,
  ]);
  for (const [file, text] of first) {
    assert.equal(text, second.get(file), file);
    assert.ok(!/\d{4}-\d{2}-\d{2}/.test(text), `${file} holds a date`);
    assert.ok(!text.includes(root) && !text.includes(tmpdir()), `${file} holds the temp path`);
    assert.ok(!text.includes('\r') && text.endsWith('\n') && !text.endsWith('\n\n'), file);
  }
});

test('a page has its sections in the order of the data model', () => {
  const files = contracts.render(renderRepo(), RENDER_LISTS);
  for (const [file, source] of [
    [DEMO_PAGE, CONTRACT_PATH],
    [FLOW_PAGE, FLOW_PATH],
  ]) {
    const text = files.get(file);
    const id = path.basename(file, '.md');
    const sections = [
      `# ${id}\n\nGenerated from \`${source}\` by \`pnpm generate:contracts\`. Never edit this page by hand`,
      file === DEMO_PAGE ? 'Shows a demo.' : 'Shows past items.',
      '## Where it starts',
      '## Flow',
      '```mermaid\nflowchart TD\n',
      '## Facts',
      '| Fact | Value | Checked by |',
      '## What leaves the device',
      '| What | To | Checked by |',
      '## On the device',
      '## On failure',
      '## What the check cannot judge',
    ];
    const at = sections.map((part) => text.indexOf(part));
    assert.ok(
      at.every((i, n) => i >= 0 && (n === 0 || i > at[n - 1])),
      `${file} ${at}\n${text}`
    );
    assert.match(text.split('## What the check cannot judge')[1], /\n- \S/);
  }
});

test('the diagram is a Mermaid flowchart: every label quoted, hand-offs dashed and named by their wiring file', () => {
  const files = contracts.render(renderRepo(), RENDER_LISTS);
  const demo = diagramOf(files.get(DEMO_PAGE));
  const history = diagramOf(files.get(FLOW_PAGE));
  for (const diagram of [demo, history]) {
    assert.ok(diagram.startsWith('flowchart TD\n'), diagram);
    const shapes = diagram.split('\n').filter((line) => /^ +\w+[[({]/.test(line));
    assert.ok(shapes.length > 4, diagram);
    for (const line of shapes) assert.match(line, /^ +\w+[[({/]+"[^"]*"[\])}/]+$/, line);
    for (const line of diagram.split('\n').filter((l) => l.includes('-->') || l.includes('-.->')))
      assert.match(line, /^ +\w+ (-->|-\.->)(\|"[^"]*"\|)? \w+$/, line);
    for (const line of diagram.split('\n').filter((l) => l.trim().startsWith('subgraph')))
      assert.match(line, /^ +subgraph \w+\["[^"]*"\]$/, line);
  }
  assert.match(demo, /\n {2}a0\(\["Mobile app"\]\)\n {2}a1\(\["Browser extension"\]\)\n/);
  assert.match(demo, /\n {2}a0 --> n1\n {2}a1 --> n1\n/);
  assert.match(demo, /\[\/"Shown\."\/\]/);
  assert.match(demo, /-\.->\|"It says #quot;no#quot;\."\|/);
  assert.match(demo, /\[\("SETTINGS, field theme"\)\]/);
  assert.match(
    demo,
    new RegExp(`-\\.->\\|"handed over at run time, wired in ${S}/utils/wiring\\.ts"\\|`)
  );
  assert.match(demo, /\{\{"GET \/v1\/thing"\}\}/);
  assert.match(
    history,
    new RegExp(`-\\.->\\|"handed over at run time, wired in ${S}/utils/account\\.ts"\\|`)
  );
  assert.match(history, new RegExp(`\\["${HOOKS}/useHist\\.ts#useHist"\\]`));
  assert.match(history, /\{\{"logsNotifications"\}\}/);
  assert.match(history, /subgraph \w+\["Solana node chosen by the backend"\]/);
  assert.match(history, /subgraph \w+\["Salmon backend"\]/);
});

test('each fact row says check or reviewer', () => {
  const files = contracts.render(renderRepo(), RENDER_LISTS);
  for (const file of [DEMO_PAGE, FLOW_PAGE]) {
    const facts = files.get(file).split('| Fact | Value | Checked by |')[1].split('\n\n')[0];
    const rows = facts.split('\n').slice(2);
    assert.ok(rows.length > 4, facts);
    for (const row of rows) assert.match(row, /\| (check|reviewer) \|$/, row);
    assert.match(facts, /\| Owner \| Ana \| reviewer \|/);
    assert.match(facts, /\| Backend routes \| [^\n]* \| check \|/);
  }
  const demo = files.get(DEMO_PAGE);
  assert.match(demo, /\| Programs \| `DEMO_PROGRAM`, from the manifest \| check \|/);
  assert.match(demo, /\| Hand-off \| [^\n]*wired in [^\n]* \| check \|/);
  assert.match(demo, /\| Hand-offs as calls made at run time \| [^\n]* \| reviewer \|/);
  const history = files.get(FLOW_PAGE);
  assert.match(history, /\| Steps, solana \| [^\n]* → [^\n]* \| check \|/);
  assert.match(history, /\| Order of the steps as the flow \| [^\n]* \| reviewer \|/);
});

test('programs show by constant name, and no generated file holds an address or a secret-shaped value', () => {
  const files = contracts.render(renderRepo(), RENDER_LISTS);
  assert.ok(files.get(DEMO_PAGE).includes('`DEMO_PROGRAM`'));
  for (const [file, text] of files) {
    assert.ok(!text.includes(ADDRESS), file);
    assert.equal(contracts.looksSecret(text), false, file);
  }
});

test('table cells escape backslash and pipe', () => {
  const text = contracts.render(renderRepo(), RENDER_LISTS).get(DEMO_PAGE);
  assert.ok(text.includes('| The address a\\\\\\|b. | Salmon backend |'), text);
});

test('the index has one row per contract sorted by id, each linking its page, and the uncovered count', () => {
  const index = contracts.render(renderRepo(), RENDER_LISTS).get(`${FEATURES}/README.md`);
  assert.match(index, /\| Feature \| Kind \| Starts on \| Networks \| Sends to \| Owner \|/);
  const rows = index.split('\n').filter((line) => line.startsWith('| ['));
  assert.deepEqual(
    rows.map((row) => row.match(/^\| \[([\w-]+)\]\(([\w-]+)\.md\) \| (\w+) \|/).slice(1)),
    [
      ['demo', 'demo', 'powerup'],
      ['zz-history', 'zz-history', 'flow'],
    ]
  );
  assert.ok(
    rows.every((row) => row.endsWith('| Ana |')),
    index
  );
  assert.match(index, /\nFlows without a contract yet: 1\n/);
  assert.match(index, /it only shrinks/);
  const empty = contracts.render(repo(), NONE).get(`${FEATURES}/README.md`);
  assert.match(empty, /\nFlows without a contract yet: 0\n/);
  assert.match(empty, /is empty and stays empty: a unit no contract declares fails the check/);
  assert.doesNotMatch(empty, /only shrinks/);
});

test('the page names a run-time server by who chooses it, in the table and the diagram', () => {
  const root = repo(
    { ...FLOW_FILES, ...ASK_FILES() },
    { [CONTRACT_PATH]: contract(), [FLOW_PATH]: withRuntime() },
    NONE
  );
  const rendered = contracts.render(root, NONE);
  const text = rendered.get(FLOW_PAGE);
  assert.ok(
    text.includes(
      `| The address. | A server chosen by the link the user scanned, called in \`${ASK}\` | reviewer (what, chosen by), check (to, called in) |`
    ),
    text
  );
  assert.ok(
    diagramOf(text).includes('{{"A server chosen by the link the user scanned"}}'),
    diagramOf(text)
  );
  assert.match(text, /\n- Who chooses a server chosen at run time/);
  assert.doesNotMatch(rendered.get(DEMO_PAGE), /Who chooses a server chosen at run time/);
  const index = rendered.get(`${FEATURES}/README.md`);
  assert.ok(index.includes('A server chosen at run time'), index);
  assert.ok(
    JSON.parse(rendered.get(`${FEATURES}/index.json`)).features[1].parties.includes(RUNTIME)
  );
});

test('index.json has the example shape: key order, format 1, sorted lists, one final newline', () => {
  const text = contracts.render(renderRepo(), RENDER_LISTS).get(`${FEATURES}/index.json`);
  assert.ok(text.endsWith('}\n') && !text.endsWith('\n\n'));
  const index = JSON.parse(text);
  assert.deepEqual(Object.keys(index), [
    'format',
    'repository',
    'features',
    'uncovered',
    'notOffered',
  ]);
  assert.deepEqual(index.notOffered, []);
  assert.equal(index.format, 1);
  assert.equal(index.repository, 'salmon-wallet-frontend');
  assert.deepEqual(index.uncovered, ['GET /v1/zz-rates']);
  assert.deepEqual(
    index.features.map((feature) => feature.id),
    ['demo', 'zz-history']
  );
  const sorted = (list) => [...list].sort();
  for (const feature of index.features) {
    assert.deepEqual(Object.keys(feature), [
      'id',
      'kind',
      'version',
      'owner',
      'contract',
      'page',
      'networks',
      'screens',
      'backendRoutes',
      'nodeReads',
      'parties',
    ]);
    assert.deepEqual(Object.keys(feature.screens), ['mobile', 'extension']);
    for (const list of [
      feature.networks,
      feature.screens.mobile,
      feature.screens.extension,
      feature.backendRoutes,
      feature.nodeReads,
      feature.parties,
    ])
      assert.deepEqual(list, sorted(list));
  }
  const [demo, history] = index.features;
  assert.deepEqual(demo.networks, ['solana-devnet', 'solana-mainnet']);
  assert.equal(demo.contract, CONTRACT_PATH);
  assert.equal(demo.page, DEMO_PAGE);
  assert.deepEqual(history.screens, {
    mobile: [MOBILE_ENTRY, SEND_ENTRY],
    extension: [EXTENSION_ENTRY],
  });
  assert.deepEqual(history.backendRoutes, [HIST_ROUTE]);
  assert.deepEqual(history.nodeReads, ['logsNotifications']);
  assert.deepEqual(history.parties, ['salmon-backend', 'solana-node']);
});

/** The findings once `change(root)` has edited the generated minimal repository. */
const afterChange = (change) => {
  const root = repo();
  change(root);
  return check(root, NONE);
};
const assertGenerated = (errors, file, what) =>
  assert.ok(
    errors.some(
      (error) =>
        error.startsWith(`generated: ${file} ${what}`) && error.includes('pnpm generate:contracts')
    ),
    errors.join('\n')
  );
const PAGE = `${FEATURES}/demo.md`;
const writeIn = (root, file, text) => writeFileSync(path.join(root, file), text);

test('a stale page, a hand-edited page and a hand-edited index.json differ from what the contracts render', () => {
  const stale = afterChange((root) =>
    writeIn(root, CONTRACT_PATH, dump(contract({ summary: 'Shows two demos.' })))
  );
  assertGenerated(stale, PAGE, 'differs from what the contracts and the code render');
  const edited = afterChange((root) => appendFileSync(path.join(root, PAGE), 'A note.\n'));
  assertGenerated(edited, PAGE, 'differs from what the contracts and the code render');
  assert.equal(edited.length, 1, edited.join('\n'));
  const json = afterChange((root) =>
    appendFileSync(path.join(root, `${FEATURES}/index.json`), ' ')
  );
  assertGenerated(json, `${FEATURES}/index.json`, 'differs');
});

test('a missing page and a page with no contract behind it are findings', () => {
  const missing = afterChange((root) => rmSync(path.join(root, PAGE)));
  assertGenerated(missing, PAGE, 'is missing');
  const orphan = afterChange((root) => writeIn(root, `${FEATURES}/zz.md`, '# zz\n'));
  assertGenerated(orphan, `${FEATURES}/zz.md`, 'has no contract behind it');
});

test('with a shape error in any contract, --write writes nothing and no page is compared', () => {
  const root = repo();
  const before = generatedFiles(root);
  assert.ok(before.has(PAGE), [...before.keys()].join(', '));
  writeIn(root, CONTRACT_PATH, dump(contract({ summary: 'Shows two demos.', sumary: 'Typo.' })));
  const { errors, written } = contracts.generate(root, NONE);
  assert.equal(written, 0);
  assert.deepEqual(
    errors.map((error) => error.split(':')[0]),
    ['demo sumary']
  );
  assert.deepEqual(generatedFiles(root), before);
  assert.deepEqual(
    check(root, NONE).map((error) => error.split(':')[0]),
    ['demo sumary']
  );
});

test('--write deletes an orphan page and writes what the contracts render', () => {
  const root = repo();
  writeIn(root, `${FEATURES}/zz.md`, '# zz\n');
  writeIn(root, CONTRACT_PATH, dump(contract({ summary: 'Shows two demos.' })));
  const { errors, written } = contracts.generate(root, NONE);
  assert.deepEqual(errors, []);
  assert.equal(written, 3);
  assert.deepEqual(check(root, NONE), []);
  assert.ok(!generatedFiles(root).has(`${FEATURES}/zz.md`));
  assert.ok(generatedFiles(root).get(PAGE).includes('Shows two demos.'));
});

test('the real tree passes', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const errors = check(root);
  assert.deepEqual(errors, []);
  assert.ok(!errors.join('\n').includes(root));
  for (const [file, text] of generatedFiles(root))
    assert.equal(contracts.looksSecret(text), false, file);
});

test('every file the Powerup mounts are read from exists', () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const file of contracts.MOUNTS) assert.ok(existsSync(path.join(repoRoot, file)), file);
});
