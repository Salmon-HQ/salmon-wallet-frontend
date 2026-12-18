#!/usr/bin/env node
/**
 * No new copy-pasted block.
 *
 * jscpd scans the source (tests left out) on this branch and on the base
 * branch, and fails when this branch holds a copied block the base does not.
 * The copies already in the base are not counted, so the check never asks
 * for an unrelated cleanup, and removing one copy never pays for adding
 * another. Most of the existing ones are the twin components of
 * `apps/mobile` and `packages/ui`, which repeat each other by design.
 *
 * A block made only of import and re-export statements is not counted: two
 * files that import the same neighbours share no code that could be moved.
 * Nor is a block whose code, imports aside, both files already held at the
 * base.
 *
 * Usage: node scripts/check-duplication.mjs
 *        DUP_BASE_REF=origin/main node scripts/check-duplication.mjs
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const STATEMENT = /(?:import|export)\s+(?:type\s+)?(?:[\w$*\s,{}]+?\s+from\s+)?['"][^'"\n]+['"];?/g;

/** `text` (whole lines) without its comments and its import and re-export statements. */
export function withoutImports(text) {
  return (
    text
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      // A block may begin in the tail of a multi-line statement and end in the head of one.
      .replace(/^[\w$\s,]*\}\s*from\s+['"][^'"\n]+['"];?/, '')
      .replace(STATEMENT, '')
      .replace(/(?:import|export)\s+(?:type\s+)?\{[\w$\s,]*$/, '')
      .trim()
  );
}

const squeezed = (text) => text.replace(/\s+/g, ' ');

/**
 * Whether a block jscpd calls new is a copy the base lacks: it holds code
 * besides imports, and that code is not already in both files at the base
 * (an import line added above an old copy moves its edges, and jscpd then
 * reports the old copy as a new one).
 */
export function isNewCopy(blockText, baseTexts) {
  const code = withoutImports(blockText);
  if (code === '') return false;
  const wanted = squeezed(code);
  return !baseTexts.every(
    (text) => text != null && squeezed(withoutImports(text)).includes(wanted)
  );
}

const repoPath = (file) => ['packages', 'apps'].map((root) => `${root}/${file}`).find(existsSync);

/** The two files of a jscpd block and the text it covers in the first. */
function readBlock(block, base) {
  const ranges = [...block.matchAll(/^ (?:-| ) (\S+) \[(\d+):\d+ - (\d+):(\d+)\]/gm)];
  const paths = ranges.map(([, file]) => repoPath(file));
  if (ranges.length !== 2 || paths.includes(undefined)) return null;
  const [, , from, to, toColumn] = ranges[0];
  const lines = readFileSync(paths[0], 'utf8')
    .split('\n')
    .slice(Number(from) - 1, Number(to));
  // The first line is kept whole so its import statement reads as one; the
  // last ends where the copy ends.
  lines[lines.length - 1] = lines[lines.length - 1].slice(0, Number(toColumn));
  const blockText = lines.join('\n');
  const baseTexts = paths.map((path) => {
    const shown = spawnSync('git', ['show', `${base}:${path}`], { encoding: 'utf8' });
    return shown.status === 0 ? shown.stdout : null;
  });
  return { blockText, baseTexts };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();

function main() {
  const base = process.env.DUP_BASE_REF || 'origin/staging';

  const { status, stdout, stderr } = spawnSync(
    'pnpm',
    [
      'exec',
      'jscpd',
      'packages',
      'apps',
      '--min-lines',
      '5',
      '--min-tokens',
      '50',
      '--format',
      'typescript,javascript,tsx,jsx',
      '--ignore',
      '**/node_modules/**,**/coverage/**,**/dist/**,**/.expo/**,**/.output/**,**/.wxt/**,**/*.test.*,**/*.spec.*,**/__tests__/**,**/__mocks__/**,**/e2e/**',
      '--baseline-from-ref',
      base,
      '--fail-on-new-clones',
      '--reporters',
      'console',
      '--no-colors',
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  );

  const blocks = stdout.split(/\n(?=Clone found)/);
  const fresh = blocks.filter((block) => {
    if (!block.includes('[NEW]')) return false;
    const read = readBlock(block, base);
    return read == null || isNewCopy(read.blockText, read.baseTexts);
  });
  const total = stdout.match(/Found \d+ clones[^\n]*/)?.[0] ?? '';

  if (status === 0 || (fresh.length === 0 && stdout.includes('[NEW]'))) {
    console.log(`duplication: no new copy against ${base}. ${total}`);
  } else if (fresh.length > 0) {
    console.error(fresh.map((block) => block.trimEnd()).join('\n\n'));
    console.error(
      `\nduplication: ${fresh.length} new copied block(s) against ${base}. Share the code instead of copying it.`
    );
    process.exit(1);
  } else {
    console.error(stdout.slice(-2000), stderr);
    console.error(`duplication: jscpd failed against ${base} without naming a new copy.`);
    process.exit(1);
  }
}
