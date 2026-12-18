import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isNewCopy, withoutImports } from './check-duplication.mjs';

const isOnlyImportLines = (text) => withoutImports(text) === '';

test('a block of whole import and re-export statements is only import lines', () => {
  assert.equal(
    isOnlyImportLines(
      [
        "import { Card } from '../Card';",
        "import type { Semantic } from '@salmon/shared';",
        '',
        '// The rows Activity and the detail share.',
        "export { Pill } from './Pill';",
        "export type { PillProps } from './Pill';",
        "export * from './theme';",
        "import './setup';",
      ].join('\n')
    ),
    true
  );
});

test('a block that starts and ends inside a multi-line import is only import lines', () => {
  assert.equal(
    isOnlyImportLines(
      ["} from './TransactionItem';", "import { A } from './A';", 'export {', '  B,', '  C,'].join(
        '\n'
      )
    ),
    true
  );
});

test('a statement of any other kind makes the block code', () => {
  for (const line of [
    'const total = a + b;',
    'export const x = 1;',
    'export function f() {}',
    "const m = await import('./m');",
    'export default Card;',
  ]) {
    assert.equal(isOnlyImportLines(`import { A } from './A';\n${line}`), false, line);
  }
});

const OLD_COPY = [
  'export function Sheet({ visible }) {',
  '  const { t } = useTranslation();',
  '  return visible;',
].join('\n');

test('an old copy with an import line added above it is not a new copy', () => {
  const base = `import { A, B } from '../Button';\n\n${OLD_COPY}\n}`;
  const block = `import { B } from '../B';\n\n${OLD_COPY}`;
  assert.equal(isNewCopy(block, [base, base]), false);
});

test('code one of the two files lacked at the base is a new copy', () => {
  const base = `import { A } from '../A';\n\n${OLD_COPY}\n}`;
  const block = `import { B } from '../B';\n\n${OLD_COPY}`;
  assert.equal(isNewCopy(block, [base, "import { A } from '../A';"]), true);
  assert.equal(isNewCopy(block, [base, null]), true);
});

test('a block of import lines alone is not a new copy, even in new files', () => {
  assert.equal(
    isNewCopy("import { B } from '../B';\nimport { C } from '../C';", [null, null]),
    false
  );
});
