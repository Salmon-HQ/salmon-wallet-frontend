/**
 * The Powerups boundary is a lint property (spec 027 §2): this test runs the
 * repo's ESLint config over fixtures addressed INSIDE `powerups/` and asserts
 * the rule fires for every door a Powerup must not open — and stays quiet
 * for the one it may use.
 *
 * The fixtures are linted as text at a `powerups/__fixtures__/` path, so no
 * violating file lives on disk for `pnpm lint` to trip over.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import ts from 'typescript';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const FIXTURE_PATH = path.join(REPO_ROOT, 'packages/shared/src/powerups/__fixtures__/probe.ts');

async function lint(code: string, filePath = FIXTURE_PATH) {
  const eslint = new ESLint({ cwd: REPO_ROOT });
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.ruleId);
}

describe('powerups boundary', () => {
  it.each([
    ["import { signProposal } from '../core/signing';", 'no-restricted-imports'],
    ["import { signAndSendSolanaTransaction } from '../core/broadcast';", 'no-restricted-imports'],
    ["import { encrypt } from '../crypto';", 'no-restricted-imports'],
    ["import { getStorage } from '../storage';", 'no-restricted-imports'],
    [
      "import { SolanaAccount } from '../blockchain/solana/solana-account';",
      'no-restricted-imports',
    ],
    ["import { partiallySignTransaction } from '@solana/kit';", 'no-restricted-imports'],
    [
      "import { createRecentSignatureConfirmationPromiseFactory } from '@solana/transaction-confirmation';",
      'no-restricted-imports',
    ],
    [
      "import { useRequestReceivedSignature } from '../core/confirmation/received';",
      'no-restricted-imports',
    ],
    [
      "import { useSolanaPayTransactionRequest } from '../hooks/useSolanaPayTransactionRequest';",
      'no-restricted-imports',
    ],
    ["import { useSolanaPayTransactionRequest } from '../hooks';", 'no-restricted-imports'],
    ["import { useSolanaPayRequest } from '../../hooks/index';", 'no-restricted-imports'],
    ["import { useSolanaPayTransactionRequest } from '@salmon/shared';", 'no-restricted-imports'],
    ["import { useSolanaPayRequest } from '../..';", 'no-restricted-imports'],
    [
      "import { useRequestReceivedSignature } from '../core/confirmation';",
      'no-restricted-imports',
    ],
    ["import { ReceivedSignatureContext } from '../core';", 'no-restricted-imports'],
    ["import { SignatureRequestProvider } from '../core/confirmation';", 'no-restricted-imports'],
    ["import { SignatureRequestProvider } from '@salmon/shared';", 'no-restricted-imports'],
    [
      "import { useSignatureRequestContext } from '../core/confirmation/SignatureRequestContext';",
      'no-restricted-imports',
    ],
    ["import { useSignatureRequestContext } from '../core/confirmation';", 'no-restricted-imports'],
    ["import { useSignatureRequestContext } from '@salmon/shared';", 'no-restricted-imports'],
    [
      "import { SignatureRequestProvider } from '../core/confirmation/SignatureRequestContext';",
      'no-restricted-imports',
    ],
    [
      "import { useSignatureRequestHost } from '../hooks/useSignatureRequestHost';",
      'no-restricted-imports',
    ],
    [
      "import { useSignatureRequestHost } from '../hooks/useSignatureRequestHost.js';",
      'no-restricted-imports',
    ],
    ["import { useSignatureRequestHost } from '../hooks';", 'no-restricted-imports'],
    ["import { useSignatureRequestHost } from '@salmon/shared';", 'no-restricted-imports'],
    [
      "import { signAndSendPreparedSolanaTransactions } from '../core/prepared-transactions';",
      'no-restricted-imports',
    ],
    ["import { signAndSendPreparedSolanaTransactions } from '../core';", 'no-restricted-imports'],
    [
      "import { signAndSendPreparedSolanaTransactions } from '@salmon/shared';",
      'no-restricted-imports',
    ],
    [
      "import { signAndSendPreparedSolanaTransactions } from '../core/prepared-transactions.js';",
      'no-restricted-imports',
    ],
    [
      "import { signAndSendPreparedSolanaTransactions } from '../core/index.js';",
      'no-restricted-imports',
    ],
    [
      "import { useSolanaPayTransactionRequest } from '../hooks/useSolanaPayTransactionRequest.js';",
      'no-restricted-imports',
    ],
    [
      "import { useRequestReceivedSignature } from '../core/confirmation/received.js';",
      'no-restricted-imports',
    ],
    ["import { useNftBurn } from '../hooks/useNftBurn';", 'no-restricted-imports'],
    ["import { useNftTransfer } from '../hooks/useNftTransfer.js';", 'no-restricted-imports'],
    ["import { useNftBurn } from '../hooks';", 'no-restricted-imports'],
    ["import { useNftTransfer } from '@salmon/shared';", 'no-restricted-imports'],
    ["import { FALLBACK_RATES } from '../api/services/exchange-rates';", 'no-restricted-imports'],
    [
      "import { FALLBACK_RATES } from '../api/services/exchange-rates.js';",
      'no-restricted-imports',
    ],
    ["import { FALLBACK_RATES } from '../api/services';", 'no-restricted-imports'],
    ["import { FALLBACK_RATES } from '../api';", 'no-restricted-imports'],
    ["import { FALLBACK_RATES } from '@salmon/shared';", 'no-restricted-imports'],
    [
      "import { useNewRecoveryPhrase } from '../hooks/useNewRecoveryPhrase';",
      'no-restricted-imports',
    ],
    [
      "import { useNewRecoveryPhrase } from '../hooks/useNewRecoveryPhrase.js';",
      'no-restricted-imports',
    ],
    ["import { useNewRecoveryPhrase } from '../hooks';", 'no-restricted-imports'],
    ["import { useNewRecoveryPhrase } from '@salmon/shared';", 'no-restricted-imports'],
    ["import { usePendingPhrase } from '../hooks/usePendingPhrase';", 'no-restricted-imports'],
    ["import { usePendingPhrase } from '../hooks/usePendingPhrase.js';", 'no-restricted-imports'],
    ["import { usePendingPhrase } from '../hooks';", 'no-restricted-imports'],
    ["import { usePendingPhrase } from '@salmon/shared';", 'no-restricted-imports'],
    ["import { useCreateWallet } from '../hooks/useCreateWallet';", 'no-restricted-imports'],
    ["import { useCreateWallet } from '../hooks/useCreateWallet.js';", 'no-restricted-imports'],
    ["import { useCreateWallet } from '../hooks';", 'no-restricted-imports'],
    ["import { useCreateWallet } from '@salmon/shared';", 'no-restricted-imports'],
    [
      "import { useStoredKeyCacheUnlock } from '../hooks/useStoredKeyCacheUnlock';",
      'no-restricted-imports',
    ],
    [
      "import { useStoredKeyCacheUnlock } from '../hooks/useStoredKeyCacheUnlock.js';",
      'no-restricted-imports',
    ],
    ["import { useStoredKeyCacheUnlock } from '../hooks';", 'no-restricted-imports'],
    ["import { useStoredKeyCacheUnlock } from '@salmon/shared';", 'no-restricted-imports'],
    [
      "import * as shared from '@salmon/shared';\nexport const s = shared;",
      'no-restricted-imports',
    ],
    ['export const k = (account: { signer: unknown }) => account.signer;', 'no-restricted-syntax'],
    [
      'export const k = (account: { keyPair: unknown }) => account.keyPair;',
      'no-restricted-syntax',
    ],
    ["export const m = () => import('../crypto');", 'no-restricted-syntax'],
    ["export const m = () => import('../hooks/useCreateWallet');", 'no-restricted-syntax'],
    ["export const m = require('../storage');", 'no-restricted-syntax'],
    ["export type C = import('@solana/web3.js').Commitment;", 'no-restricted-syntax'],
  ])('fails on %s', async (code, rule) => {
    const rules = await lint(code.includes('export') ? code : `${code}\nexport {};`);
    expect(rules).toContain(rule);
  });

  it('allows the one door: requestSignature from core/confirmation, and plain kit reads', async () => {
    const rules = await lint(
      [
        "import { useRequestSignature } from '../core/confirmation';",
        "import { address } from '@solana/kit';",
        'export const ok = [useRequestSignature, address];',
      ].join('\n')
    );
    expect(rules).toEqual([]);
  });

  // A Powerup's screens live outside `powerups/` (each app registers them
  // from its Powerups entry), and they hold the same boundary.
  it.each([
    [
      'apps/mobile/src/screens/SwapTab.tsx',
      "import { useSolanaPayRequest } from '@salmon/shared';",
    ],
    [
      'apps/mobile/src/screens/PaymentsTab.tsx',
      "import { SolanaPayRequest } from '../components';",
    ],
    [
      'apps/mobile/src/components/PowerupsCatalog/PowerupsCatalog.tsx',
      "import { signProposal } from '@salmon/shared/core/signing';",
    ],
    [
      'packages/ui/src/components/SwapPage/SwapPage.tsx',
      "import { SolanaPayRequest } from '../SolanaPayRequestSheet';",
    ],
    ['packages/ui/src/components/MemoPage/MemoPage.tsx', "import { SolanaPayRequest } from '..';"],
    ['packages/ui/src/powerups.ts', "import { SolanaPayRequest } from './components';"],
    [
      'apps/extension/src/pages/home/powerup-bodies.tsx',
      "import { SolanaPayRequest } from '@salmon/ui';",
    ],
    [
      'apps/extension/src/pages/home/powerup-bodies.tsx',
      "import { clearSessionKey } from '../../utils/session-key-cache';",
    ],
    [
      'apps/extension/src/pages/home/powerup-bodies.tsx',
      "import { sessionArea } from '../../utils/storage-compat';",
    ],
    [
      'apps/extension/src/pages/home/powerup-bodies.tsx',
      "import { sessionArea } from '../../utils/storage-compat.js';",
    ],
    [
      'apps/extension/src/pages/home/powerup-bodies.tsx',
      "import { clearSessionKey } from '../../utils/session-key-cache.js';",
    ],
    [
      'apps/mobile/src/components/MemoScreen/MemoScreen.tsx',
      "import { signAndSendSolanaTransaction } from '@salmon/shared/src/core/broadcast';",
    ],
    [
      'apps/mobile/src/components/PaymentsScreen/PaymentsScreen.tsx',
      "import { signAndSendSolanaTransaction } from '@salmon/shared/src/core/broadcast';",
    ],
    [
      'apps/mobile/src/components/SkrScreen/SkrScreen.tsx',
      "import { signAndSendSolanaTransaction } from '@salmon/shared/src/core/broadcast';",
    ],
    [
      'apps/mobile/src/components/SwapScreen/SwapScreen.tsx',
      "import { signAndSendSolanaTransaction } from '@salmon/shared/src/core/broadcast';",
    ],
  ])('fails in %s on %s', async (file, code) => {
    // A row naming a file that moved would still lint a path nothing lives at.
    expect(existsSync(path.join(REPO_ROOT, file))).toBe(true);
    const rules = await lint(`${code}\nexport {};`, path.join(REPO_ROOT, file));
    expect(rules).toContain('no-restricted-imports');
  });
});

// The ownership table (which package may import which) is a second
// `no-restricted-imports` config. Flat config keeps only the last one that
// matches a file, so the Powerups block has to carry the table too.
describe('ownership table inside powerups', () => {
  it.each([
    ['packages/shared/src/powerups/__fixtures__/probe.ts', "import { View } from 'react-native';"],
    ['packages/shared/src/powerups/__fixtures__/probe.ts', "import { Button } from '@salmon/ui';"],
    ['packages/ui/src/components/SwapPage/SwapPage.tsx', "import { View } from 'react-native';"],
    ['packages/ui/src/powerups.ts', "import { View } from 'react-native';"],
    ['apps/mobile/src/screens/SwapTab.tsx', "import { Button } from '@salmon/ui';"],
    ['apps/mobile/src/powerups/__fixtures__/probe.ts', "import { Button } from '@salmon/ui';"],
  ])('fails in %s on %s', async (file, code) => {
    const rules = await lint(`${code}\nexport {};`, path.join(REPO_ROOT, file));
    expect(rules).toContain('no-restricted-imports');
  });

  it('still lets a *.native.* file of a shared Powerup import the platform', async () => {
    const rules = await lint(
      "import { View } from 'react-native';\nexport const v = View;",
      path.join(REPO_ROOT, 'packages/shared/src/powerups/__fixtures__/probe.native.ts')
    );
    expect(rules).toEqual([]);
  });
});

// The doors are closed by file path, and an index can re-export what a closed
// file declares. This derives every such value from the sources and asserts
// the by-name rule closes it through each index that carries it, so a new
// export of a closed file cannot stay open by omission.
describe('closed files through an index', () => {
  const SRC = path.join(REPO_ROOT, 'packages/shared/src');
  const FIXTURE_DIR = path.dirname(FIXTURE_PATH);
  const specifier = (file: string) =>
    path
      .relative(FIXTURE_DIR, file)
      .replace(/\.tsx?$/, '')
      .replace(/\/index$/, '');

  async function restrictedLines(lines: string[]) {
    const eslint = new ESLint({ cwd: REPO_ROOT });
    const [result] = await eslint.lintText(lines.join('\n'), { filePath: FIXTURE_PATH });
    return new Set(
      result.messages
        .filter((message) => message.ruleId === 'no-restricted-imports')
        .map((message) => message.line - 1)
    );
  }

  let program: ts.Program;
  let checker: ts.TypeChecker;
  let files: string[];
  let closed: Set<string>;

  beforeAll(async () => {
    const config = ts.getParsedCommandLineOfConfigFile(
      path.join(REPO_ROOT, 'packages/shared/tsconfig.json'),
      {},
      { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} }
    );
    program = ts.createProgram(config!.fileNames, config!.options);
    checker = program.getTypeChecker();
    files = program
      .getSourceFiles()
      .map((source) => source.fileName)
      .filter(
        (file) =>
          file.startsWith(`${SRC}/`) &&
          !file.startsWith(`${SRC}/powerups/`) &&
          !/\.test\.|\.d\.ts$|__fixtures__/.test(file)
      );

    const closedLines = await restrictedLines(
      // A bare import: the by-name rule stays quiet, so only a closed path fires.
      files.map((file) => `import '${specifier(file)}';`)
    );
    closed = new Set(files.filter((_, index) => closedLines.has(index)));
  }, 120_000);

  it('closes by name every value a closed file exports through an index', async () => {
    // The reading holds only if the lint closes what it is known to close.
    expect(closed).toContain(path.join(SRC, 'core/signing/index.ts'));

    // A value declared in a closed file, or a namespace (`export * as x`)
    // that holds one.
    const carries = (symbol: ts.Symbol, seen = new Set<ts.Symbol>()): boolean => {
      const target =
        symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      if (!(target.flags & ts.SymbolFlags.Value) || seen.has(target)) return false;
      seen.add(target);
      const declaredIn = target.declarations?.[0]?.getSourceFile().fileName;
      if (declaredIn && closed.has(declaredIn)) return true;
      return (
        Boolean(target.flags & ts.SymbolFlags.Module) &&
        checker.getExportsOfModule(target).some((member) => carries(member, seen))
      );
    };

    const carried: string[] = [];
    for (const file of files.filter((candidate) => !closed.has(candidate))) {
      const module = checker.getSymbolAtLocation(program.getSourceFile(file)!);
      if (!module) continue;
      for (const exported of checker.getExportsOfModule(module).filter((each) => carries(each))) {
        carried.push(`import { ${exported.name} } from '${specifier(file)}';`);
        if (file === path.join(SRC, 'index.ts')) {
          carried.push(`import { ${exported.name} } from '@salmon/shared';`);
        }
      }
    }
    // The reading holds only if it finds what is known to be carried.
    expect(carried).toEqual(
      expect.arrayContaining([
        "import { signProposal } from '../../core';",
        "import { signProposal } from '@salmon/shared';",
        "import { ethereum } from '../../blockchain';",
      ])
    );

    const stopped = await restrictedLines(carried);
    expect(carried.filter((_, index) => !stopped.has(index))).toEqual([]);
  }, 120_000);

  // A file that calls core's closed modules hands what they do to whoever
  // imports it, under a name of its own that no list holds yet. Each such
  // file is either closed too, or named here with why it may stay open.
  // It reads static imports of a value declared in a closed file of core,
  // by name, by default or as that file's namespace. It does not read a
  // namespace of an open index, `import()` or `require`, nor callers of the
  // closed files outside core (crypto, storage, the account classes, the
  // closed hooks): those are many, and each is closed by its own path.
  const OPEN_CALLERS_OF_CLOSED_CORE: Record<string, string> = {
    'core/confirmation/SignatureRequestContext.tsx':
      'the one door: a Powerup reaches useRequestSignature only; the provider and the whole context are closed by name',
    'hooks/useDAppMessageReading.ts': 'reads a message for display; signs nothing',
    'hooks/useSolanaTransactionApproval.ts': 'reads and simulates for display; signs nothing',
  };

  it('lists every open file that calls a closed module of core', () => {
    const declaredInClosedCore = (name: ts.Identifier) => {
      const symbol = checker.getSymbolAtLocation(name);
      if (!symbol) return false;
      const target =
        symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      const declaredIn = target.declarations?.[0]?.getSourceFile().fileName;
      return (
        Boolean(target.flags & ts.SymbolFlags.Value) &&
        declaredIn !== undefined &&
        closed.has(declaredIn) &&
        declaredIn.startsWith(`${SRC}/core/`)
      );
    };
    // Imports only: a re-export keeps the name, which the test above closes.
    const callers = files
      .filter((file) => !closed.has(file))
      .filter((file) =>
        program.getSourceFile(file)!.statements.some((statement) => {
          if (!ts.isImportDeclaration(statement)) return false;
          const clause = statement.importClause;
          if (!clause || clause.isTypeOnly) return false;
          const bindings = clause.namedBindings;
          const names = [
            ...(clause.name ? [clause.name] : []),
            ...(bindings && ts.isNamespaceImport(bindings) ? [bindings.name] : []),
            ...(bindings && ts.isNamedImports(bindings)
              ? bindings.elements.filter((element) => !element.isTypeOnly).map((e) => e.name)
              : []),
          ];
          return names.some(declaredInClosedCore);
        })
      )
      .map((file) => path.relative(SRC, file));

    expect(callers.sort()).toEqual(Object.keys(OPEN_CALLERS_OF_CLOSED_CORE).sort());
  });

  // One index, the ways a specifier can name it.
  it.each([
    '../../core/',
    '../../core/index',
    '../../core/index.ts',
    './../../core',
    '../../../src',
    '../../../src/core',
    '../../../../shared/src',
    '../../',
    '@salmon/shared/index',
    '@salmon/shared/src',
    '@/core',
    './core',
  ])('closes a carried name from %s', async (from) => {
    expect(await lint(`import { signProposal } from '${from}';\nexport {};`)).toContain(
      'no-restricted-imports'
    );
  });

  it('closes the import-equals form', async () => {
    expect(await lint("import core = require('../core');\nexport const c = core;")).toContain(
      'no-restricted-syntax'
    );
  });
});
