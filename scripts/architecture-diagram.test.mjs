import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { arrowsOf, blocksOf, powerupIds, render } from './architecture-diagram.mjs';

const blueprint = {
  areas: {
    mobile: { path: 'apps/mobile' },
    'mobile-routes': { path: 'apps/mobile/app' },
    'extension-pages': { path: 'apps/extension/src/pages' },
    'shared-hooks': { path: 'packages/shared/src/hooks' },
    'shared-contexts': { path: 'packages/shared/src/contexts' },
    'shared-providers': { path: 'packages/shared/src/providers' },
    'shared-kit': { path: 'packages/shared/src/kit' },
    'shared-powerups': { path: 'packages/shared/src/powerups' },
    'shared-core': { path: 'packages/shared/src/core' },
    'shared-utils': { path: 'packages/shared/src/utils' },
  },
  rules: [
    {
      id: 'screen-reach',
      bans: [
        { from: 'mobile-routes', to: ['shared-core'] },
        { from: 'extension-pages', to: ['shared-core'] },
      ],
    },
  ],
};
// `declared` says where a name imported from an index really lives.
const modelOf = (statements, declared = {}) => ({
  statements,
  declarers: (target, name) => declared[`${target}#${name}`] ?? [],
});
const value = (file, target, names = []) => ({
  file,
  target,
  typeOnly: false,
  names: names.map((name) => ({ name, typeOnly: false })),
});

test('the screen rule names the screens and the core', () => {
  const blocks = blocksOf(blueprint);
  assert.deepEqual(blocks.mobile, ['mobile-routes']);
  assert.deepEqual(blocks.extension, ['extension-pages']);
  assert.deepEqual(blocks.core, ['shared-core']);
});

test('a renamed area or a missing screen rule stops the drawing', () => {
  const { 'shared-hooks': gone, ...areas } = blueprint.areas;
  assert.ok(gone);
  assert.throws(() => blocksOf({ ...blueprint, areas }), /no area shared-hooks/);
  assert.throws(() => blocksOf({ ...blueprint, rules: [] }), /screen-reach/);
});

test('a name that declares no value draws nothing, and a namespace reaches the file', () => {
  const core = 'packages/shared/src/core/sign.ts';
  const screen = value('apps/mobile/app/home.tsx', core, ['Shape']);
  assert.deepEqual(arrowsOf(blueprint, modelOf([screen])), []);
  const hook = value('packages/shared/src/hooks/useA.ts', core, ['*']);
  assert.deepEqual(arrowsOf(blueprint, modelOf([hook])), ['logic>core']);
});

test('a Powerup is a folder that holds its own contract', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'diagram-'));
  const folder = path.join(root, 'packages/shared/src/powerups');
  for (const name of ['swap', 'memo', 'backend'])
    mkdirSync(path.join(folder, name), { recursive: true });
  writeFileSync(path.join(folder, 'swap/swap.contract.yaml'), '');
  writeFileSync(path.join(folder, 'memo/memo.contract.yaml'), '');
  assert.deepEqual(powerupIds(root), ['memo', 'swap']);
});

test('an arrow joins two blocks that share an import of a value', () => {
  const model = modelOf([
    value('apps/mobile/app/home.tsx', 'packages/shared/src/hooks/useHome.ts'),
    value('packages/shared/src/hooks/useHome.ts', 'packages/shared/src/core/sign.ts'),
  ]);
  assert.deepEqual(arrowsOf(blueprint, model), ['logic>core', 'mobile>logic']);
});

test('an import through an index counts where the value is declared', () => {
  const index = 'packages/shared/src/index.ts';
  const model = modelOf([value('apps/mobile/app/home.tsx', index, ['useHome'])], {
    [`${index}#useHome`]: ['packages/shared/src/hooks/useHome.ts'],
  });
  assert.deepEqual(arrowsOf(blueprint, model), ['mobile>logic']);
});

test('a type-only import, a file outside the blocks and an import inside one block draw nothing', () => {
  const model = modelOf([
    { ...value('apps/mobile/app/home.tsx', 'packages/shared/src/core/sign.ts'), typeOnly: true },
    value('apps/mobile/src/other.ts', 'packages/shared/src/core/sign.ts'),
    value('apps/mobile/app/home.tsx', 'packages/shared/src/utils/format.ts'),
    value('packages/shared/src/hooks/useA.ts', 'packages/shared/src/hooks/useB.ts'),
  ]);
  assert.deepEqual(arrowsOf(blueprint, model), []);
});

test('the drawing holds the arrows it is given, and always the forbidden path', () => {
  const svg = render(['mobile>logic'], ['swap']);
  assert.match(svg, /M385 132 V256/);
  assert.doesNotMatch(svg, /M695 132 V256/);
  assert.match(svg, /never directly/);
  assert.match(svg, /optional add-ons: swap/);
  assert.doesNotMatch(svg, /never signs/);
  assert.match(render(['powerups>core'], []), /never signs/);
  // Either set of screens draws the one arrow that leaves their frame.
  assert.match(render(['extension>powerups'], []), /M120 156 V256/);
  const long = ['a-long-name', 'another-long-name', 'a-third-long-name', 'one-more-name'];
  assert.throws(() => render([], long), /no room/);
});

test('an arrow with no place in the drawing stops it', () => {
  assert.throws(() => render(['core>logic'], []), /core>logic/);
});
