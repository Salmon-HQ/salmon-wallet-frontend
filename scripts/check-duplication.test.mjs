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

test('code after a comment opener inside a string, and a name between two statements, stay code', () => {
  assert.equal(withoutImports("const s = '/*'; run(); /* x */"), "const s = '/*'; run(); /* x */");
  assert.equal(withoutImports("export { a }\nfoo\nexport { b } from 'x'"), 'export { a }\nfoo');
});

const OLD_COPY = [
  'export function Sheet({ visible }) {',
  '  const { t } = useTranslation();',
  '  return visible;',
].join('\n');
const before = `import { A, B } from '../Button';\n\n${OLD_COPY}\n}`;
const after = `import { A } from '../A';\nimport { B } from '../B';\n\n${OLD_COPY}\n}`;
const block = `import { B } from '../B';\n\n${OLD_COPY}`;
const file = (path, head, base) => ({ path, head, base });

test('an old copy with an import line added above it is not a new copy', () => {
  assert.equal(
    isNewCopy(block, [file('a.tsx', after, before), file('b.tsx', after, before)]),
    false
  );
});

test('code one of the two files lacked at the base is a new copy', () => {
  const lacked = "import { A } from '../A';";
  assert.equal(
    isNewCopy(block, [file('a.tsx', after, before), file('b.tsx', after, lacked)]),
    true
  );
  assert.equal(isNewCopy(block, [file('a.tsx', after, before), file('b.tsx', after, null)]), true);
});

test('a second copy inside one file is a new copy', () => {
  const twice = `${after}\n${OLD_COPY}\n}`;
  assert.equal(
    isNewCopy(block, [file('a.tsx', twice, before), file('a.tsx', twice, before)]),
    true
  );
  assert.equal(
    isNewCopy(block, [file('a.tsx', twice, before), file('b.tsx', after, before)]),
    true
  );
});

test('code is matched whole, not inside a longer name', () => {
  const code = 'run(a);\nstop(b);';
  const longer = 'prerun(a);\nstop(b);';
  assert.equal(isNewCopy(code, [file('a.ts', code, code), file('b.ts', code, longer)]), true);
  assert.equal(isNewCopy(code, [file('a.ts', code, code), file('b.ts', code, code)]), false);
});

test('a block of import lines alone is not a new copy, even in new files', () => {
  const imports = "import { B } from '../B';\nimport { C } from '../C';";
  assert.equal(
    isNewCopy(imports, [file('a.tsx', imports, null), file('b.tsx', imports, null)]),
    false
  );
});
