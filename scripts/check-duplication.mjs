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
 * Usage: node scripts/check-duplication.mjs
 *        DUP_BASE_REF=origin/main node scripts/check-duplication.mjs
 */
import { spawnSync } from 'node:child_process';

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
const fresh = blocks.filter((block) => block.includes('[NEW]'));
const total = stdout.match(/Found \d+ clones[^\n]*/)?.[0] ?? '';

if (status === 0) {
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
