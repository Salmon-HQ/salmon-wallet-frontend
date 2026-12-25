import js from '@eslint/js';
import typescript from '@typescript-eslint/eslint-plugin';
import typescriptParser from '@typescript-eslint/parser';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';

// The ownership table in AGENTS.md, as lint patterns. Flat config replaces a
// same-named rule wholesale, so every block that sets `no-restricted-imports`
// for a package's files has to include that package's patterns.
const SHARED_OWNERSHIP = [
  {
    group: ['react-native', 'react-native/*', 'expo', 'expo-*', 'react-dom', 'react-dom/*'],
    message:
      'packages/shared is imported by mobile and by the extension. Platform code goes in a *.native.* file here, or in the app that owns the platform.',
  },
  {
    group: ['@salmon/ui', '@salmon/ui/*', '@salmon/mobile', '@salmon/extension'],
    message: 'packages/shared sits below the apps and the DOM kit; it imports neither.',
  },
];

const UI_OWNERSHIP = [
  {
    group: ['react-native', 'react-native/*', 'expo', 'expo-*'],
    message: 'packages/ui is the DOM kit. The React Native twin lives in apps/mobile.',
  },
  {
    group: ['@salmon/mobile', '@salmon/extension'],
    message: 'packages/ui sits below the apps; it imports neither.',
  },
];

const MOBILE_OWNERSHIP = [
  {
    group: ['@salmon/ui', '@salmon/ui/*'],
    message:
      '@salmon/ui is DOM-only and breaks the native bundle. Use apps/mobile components or the cross-platform contracts in @salmon/shared/types/ui.',
  },
];

// Every value a file closed by path below exports, which an index carries.
// `packages/shared/src/powerups/boundary.test.ts` derives the list from the
// sources and fails on a name missing here.
const POWERUP_CLOSED_NAMES = [
  'BITCOIN_PATH',
  'BitcoinAccount',
  'COIN_TYPES',
  'DEFAULT_DIGEST',
  'DEFAULT_ITERATIONS',
  'EncryptionMaterialMissingError',
  'EthereumAccount',
  'FALLBACK_RATES',
  'IncorrectPasswordError',
  'InvalidVaultError',
  'KEY_CACHE_TTL',
  'KeyDerivationError',
  'PASSWORD_CONSTRAINTS',
  'ReceivedSignatureContext',
  'SOLANA_PATH',
  'STASH_KEYS',
  'STORAGE_KEYS',
  'SealOpenError',
  'SignatureRequestProvider',
  'SolanaAccount',
  'SolanaReadAccount',
  'StashNotInitializedError',
  'StorageError',
  'StorageNotInitializedError',
  'WalletSignatureRequestProvider',
  'WatchOnlySolanaAccount',
  'approveSolanaSignIn',
  'approveSolanaSignMessage',
  'approveSolanaSignOffchainMessage',
  'approveSolanaTransactionRequest',
  'clearSeedCache',
  'clearStash',
  'clearStorage',
  'createAsyncStorageAdapter',
  'createChromeStorageAdapter',
  'createExtensionStash',
  'createLocalStorageAdapter',
  'createMemoryStash',
  'createSecureStoreAdapter',
  'createStashHandler',
  'createTypedStorage',
  'deriveBitcoinKeypair',
  'deriveChildFromPath',
  'deriveEncryptionKey',
  'deriveSolanaKeypair',
  'encryptMnemonics',
  'ethereum',
  'generateMnemonic',
  'generateValidationPositions',
  'generateWrapKey',
  'getCurrentPlatform',
  'getExchangeRates',
  'getLastActivity',
  'getPasswordIssue',
  'getPasswordStrengthLabel',
  'getPreparedSolanaTransactions',
  'getStash',
  'getStashItem',
  'getStorage',
  'getStorageAdapter',
  'getStorageItem',
  'initStash',
  'initStashWithCustom',
  'initStorage',
  'isKeyCacheValid',
  'isSealedPassword',
  'isSeedVaultCancel',
  'isSessionTimedOut',
  'isStashInitialized',
  'isStorageInitialized',
  'isValidVault',
  'isVaultKeyCached',
  'loadSolanaTransactionApprovalDetails',
  'lock',
  'lockAndGetKey',
  'lockWithKey',
  'mnemonicToSeed',
  'mwaSignAndSend',
  'mwaSignIn',
  'mwaSignMessages',
  'mwaSignTransactions',
  'mwaTransactionsPreview',
  'normalizeMnemonic',
  'openSealedPassword',
  'parseOffchainMessageForApproval',
  'parseSolanaPrivateKey',
  'parseSolanaPublicKey',
  'previewSolanaApprovalEffects',
  'readSolanaBatch',
  'refreshCachedKey',
  'removeStashItem',
  'removeStorageItem',
  'resetStash',
  'resetStorage',
  'sealPassword',
  'sendReceivedSolanaTransaction',
  'setStashItem',
  'setStorageItem',
  'signAndSendPreparedSolanaTransactions',
  'signAndSendSolanaTransaction',
  'signProposal',
  'solanaPaySheetAction',
  'toSignAllTransactionsRequest',
  'toSignAndSendRequest',
  'unlock',
  'unlockAndGetKey',
  'unlockWithKey',
  'updateLastActivity',
  'useCreateWallet',
  'useMwaDeauthorize',
  'useMwaSigner',
  'useNewRecoveryPhrase',
  'useNftBurn',
  'useNftTransfer',
  'usePendingPhrase',
  'useRequestReceivedSignature',
  'useSignatureRequestContext',
  'useSignatureRequestHost',
  'useSolanaDAppSigner',
  'useSolanaPayRequest',
  'useSolanaPayTransactionRequest',
  'useStoredKeyCacheUnlock',
  'validateMnemonic',
  'validateMnemonicWords',
  'validatePassword',
  'withSignature',
];

const POWERUP_DOORS = [
  {
    group: [
      '**/core/signing',
      '**/core/signing/**',
      '**/core/broadcast',
      '**/core/broadcast/**',
      '**/core/prepared-transactions',
      '**/core/prepared-transactions.*',
      // Core's received-transaction door and the flow that uses it
      // sign bytes no declaration describes (spec 043).
      '**/core/confirmation/received',
      '**/core/confirmation/received.*',
      // What answers a dApp's request, in the extension and over MWA.
      '**/core/dapp-approval',
      '**/core/dapp-approval.*',
      '**/core/mwa-sign',
      '**/core/mwa-sign.*',
      '**/core/mwa-wire',
      '**/core/mwa-wire.*',
      '**/hooks/useSolanaPayTransactionRequest',
      '**/hooks/useSolanaPayTransactionRequest.*',
      '**/hooks/useSignatureRequestHost',
      '**/hooks/useSignatureRequestHost.*',
      '**/hooks/useSolanaDAppSigner',
      '**/hooks/useSolanaDAppSigner.*',
      '**/hooks/useMwaSigner',
      '**/hooks/useMwaSigner.*',
      // The wallet's own mount of the signature provider.
      '**/contexts/WalletSignatureRequestProvider',
      '**/contexts/WalletSignatureRequestProvider.*',
      '**/hooks/useNftBurn',
      '**/hooks/useNftBurn.*',
      '**/hooks/useNftTransfer',
      '**/hooks/useNftTransfer.*',
      // The wallet-setup hooks: the new recovery phrase, the phrase kept
      // between setup screens, and the account created from it.
      '**/hooks/useNewRecoveryPhrase',
      '**/hooks/useNewRecoveryPhrase.*',
      '**/hooks/usePendingPhrase',
      '**/hooks/usePendingPhrase.*',
      '**/hooks/useCreateWallet',
      '**/hooks/useCreateWallet.*',
      // Unlocks the wallets through the key cached in the stash.
      '**/hooks/useStoredKeyCacheUnlock',
      '**/hooks/useStoredKeyCacheUnlock.*',
      '**/SolanaPayRequestSheet',
      '**/SolanaPayRequestSheet/**',
      '**/crypto',
      '**/crypto/**',
      '**/storage',
      '**/storage/**',
      '**/utils/session-key-cache',
      '**/utils/session-key-cache.*',
      '**/utils/storage-compat',
      '**/utils/storage-compat.*',
      '**/blockchain/*/*-account',
      '**/blockchain/*/*-account.*',
      // The rates shown when the backend fails: one object every screen reads.
      '**/api/services/exchange-rates',
      '**/api/services/exchange-rates.*',
      '@solana/transaction-confirmation',
    ],
    message:
      'A Powerup never signs, stores or broadcasts: propose through requestSignature() from core/confirmation (spec 027 §2).',
  },
  {
    group: [
      '**/core/confirmation/SignatureRequestContext',
      '**/core/confirmation/SignatureRequestContext.*',
    ],
    importNames: ['SignatureRequestProvider', 'useSignatureRequestContext'],
    message:
      'A Powerup proposes through useRequestSignature(); the apps mount the provider and read the whole context.',
  },
  {
    // The same doors by name, from any module above the importing folder,
    // the package, or a folder named like an index that carries them
    // (`@/hooks`): a specifier can be spelled many ways (spec 043).
    regex:
      '^(\\./(.*/)?)?\\.\\.(/|$)|^@salmon/shared(/|$)|(^|/)(hooks|core|confirmation|api|services|blockchain(/(solana|bitcoin|ethereum))?)(/index(\\.[cm]?[jt]sx?)?)?$',
    importNames: POWERUP_CLOSED_NAMES,
    message:
      'A Powerup never signs bytes it did not declare: propose through requestSignature() from core/confirmation (spec 043).',
  },
  {
    // The merchant flow's twin mounts that door: not through a
    // components barrel (the app's, the kit's, a parent) either.
    regex: '(^|/)components(/index)?$|^@salmon/ui$|^\\.\\.?(/\\.\\.)*(/index)?$',
    importNames: ['SolanaPayRequest', 'SolanaPayRequestSheet'],
    message:
      'A Powerup never signs bytes it did not declare: propose through requestSignature() from core/confirmation (spec 043).',
  },
];

// One Powerups-boundary block per package, because a file gets only the last
// `no-restricted-imports` config that matches it: each block carries the
// Powerup doors plus the ownership patterns of the package its files live in.
// no-restricted-imports does not visit TSImportType, so it misses
// `import('@solana/web3.js').Commitment`.
const WEB3_IMPORT_TYPE = {
  selector: 'TSImportType[source.value="@solana/web3.js"]',
  message: "'@solana/web3.js' import is restricted from being used by a pattern.",
};

const powerupBoundary = (files, ownership = [], ignores = []) => ({
  files,
  ignores: ['**/*.test.{ts,tsx}', ...ignores],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [...ownership, ...POWERUP_DOORS],
        paths: [
          {
            name: '@solana/kit',
            importNames: [
              'partiallySignTransaction',
              'signTransaction',
              'signTransactionMessageWithSigners',
              'partiallySignTransactionMessageWithSigners',
              'createKeyPairSignerFromBytes',
              'createKeyPairSignerFromPrivateKeyBytes',
              'createKeyPairFromBytes',
              'createKeyPairFromPrivateKeyBytes',
              'sendAndConfirmTransactionFactory',
              'sendTransactionWithoutConfirmingFactory',
            ],
            message:
              'A Powerup never signs or sends: propose through requestSignature() from core/confirmation (spec 027 §2).',
          },
        ],
      },
    ],
    'no-restricted-syntax': [
      'error',
      {
        selector:
          'MemberExpression[property.name=/^(signer|keyPair|seed|retrieveSecurePrivateKey|getAccountMnemonic|signTransaction|signMessage|signAllTransactions)$/]',
        message:
          'A Powerup never touches key material or signs: propose through requestSignature() (spec 027 §2).',
      },
      {
        // no-restricted-imports reads import declarations only.
        selector:
          'ImportExpression, CallExpression[callee.name="require"], TSImportEqualsDeclaration[moduleReference.type="TSExternalModuleReference"]',
        message: 'A Powerup imports with import declarations, which the boundary reads.',
      },
      // A file takes one no-restricted-syntax list: this one replaces the general one.
      WEB3_IMPORT_TYPE,
    ],
  },
});

export default [
  js.configs.recommended,
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/.expo/**',
      '**/.wxt/**',
      '**/android/**',
      '**/ios/**',
    ],
  },
  {
    files: [
      'apps/mobile/index.js',
      'apps/mobile/babel.config.js',
      'apps/mobile/jest.config.js',
      'apps/mobile/metro.config.js',
    ],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        module: 'readonly',
        __dirname: 'readonly',
        global: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
        crypto: 'readonly',
        __DEV__: 'readonly',
      },
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: typescriptParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        console: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        FormData: 'readonly',
        Blob: 'readonly',
        File: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        crypto: 'readonly',
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        chrome: 'readonly',
        browser: 'readonly',
        __DEV__: 'readonly',
        Window: 'readonly',
        Document: 'readonly',
        HTMLElement: 'readonly',
        Event: 'readonly',
        CustomEvent: 'readonly',
        MessageEvent: 'readonly',
        EventTarget: 'readonly',
        AbortController: 'readonly',
        AbortSignal: 'readonly',
        Response: 'readonly',
        Request: 'readonly',
        Headers: 'readonly',
        Map: 'readonly',
        Set: 'readonly',
        Promise: 'readonly',
        Uint8Array: 'readonly',
        ArrayBuffer: 'readonly',
        atob: 'readonly',
        btoa: 'readonly',
      },
    },
    plugins: {
      '@typescript-eslint': typescript,
      react,
      'react-hooks': reactHooks,
    },
    rules: {
      ...typescript.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      'no-undef': 'off', // TypeScript handles this
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          args: 'all',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      'react-hooks/exhaustive-deps': 'warn',
      'react-hooks/set-state-in-effect': 'off', // Valid pattern for early returns
      'react/no-unescaped-entities': 'off', // Not needed with modern tooling
      '@typescript-eslint/no-require-imports': 'off', // Required for Expo font loading
      '@typescript-eslint/no-empty-object-type': 'off', // Valid for extending types
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
  },
  {
    files: [
      '**/*.test.ts',
      '**/*.test.tsx',
      '**/*.spec.ts',
      '**/*.spec.tsx',
      '**/__tests__/**/*.ts',
      '**/__tests__/**/*.tsx',
    ],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['**/*.d.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  // @salmon/ui is DOM-only and must never enter the React Native bundle
  // (AGENTS.md ownership rule). Until now this was prose plus the accident
  // that apps/mobile/tsconfig.json has no path mapping for @salmon/ui; this
  // makes the boundary explicit and lint-enforced.
  // Core no-restricted-imports (not the @typescript-eslint one) on purpose:
  // the block below configures @typescript-eslint/no-restricted-imports for
  // every file, and flat config replaces same-named rules wholesale — a
  // second config of that rule here would clobber one restriction or the
  // other for mobile files.
  // The ownership table in AGENTS.md, as lint. `packages/shared` runs on both
  // platforms, so platform code enters it only through a `*.native.*` file;
  // `packages/ui` is the DOM kit.
  {
    files: ['packages/shared/src/**/*.{ts,tsx}'],
    ignores: ['**/*.native.{ts,tsx}', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: SHARED_OWNERSHIP,
        },
      ],
    },
  },
  {
    files: ['packages/ui/src/**/*.{ts,tsx}', 'packages/ui/test/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: UI_OWNERSHIP,
        },
      ],
    },
  },
  {
    files: ['apps/mobile/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: MOBILE_OWNERSHIP,
        },
      ],
    },
  },
  // Shared and mobile code runs on Hermes, while their tests run on Node: an
  // API only Node has passes every test and breaks on the phone. Hermes's Intl
  // has no formatToParts (spec 043 shipped one to a device; the payment failed).
  {
    files: ['packages/shared/**/*.{ts,tsx}', 'apps/mobile/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          property: 'formatToParts',
          message:
            'Hermes has no Intl formatToParts. Derive the part from format() output instead (see decimalSeparator in packages/shared/src/utils/formatting.ts).',
        },
      ],
    },
  },
  // @solana/web3.js is gone from every production path in this repo. This
  // errors when one comes back, instead of drifting back in one import at a
  // time.
  //
  // Escape hatch on purpose: kit is younger than web3.js and does not cover
  // everything it does. Reaching back for a v1 API is a legitimate answer to
  // a gap, and the person doing it knows more about their case than this rule
  // does. When that happens, add an inline eslint-disable with a one-line
  // justification — it happens on purpose and shows up in review.
  // (These were warnings until lint gained --max-warnings 0, which made
  // "warning" mean "broken build" anyway; error + disable-comment keeps the
  // original intent under that regime.)
  //
  // Tests are exempt entirely: the kit code is verified against web3.js
  // fixtures (the OCMS/SIWS/dApp-approval golden vectors are produced by web3.js
  // and reproduced by kit), and a cross-library oracle is stronger evidence than
  // a self-consistent one. web3.js is a devDependency for exactly that reason.
  //
  // Two rules, not one: no-restricted-imports does not visit TSImportType, so it
  // misses `import('@solana/web3.js').Commitment`. The selector covers that form.
  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}', '**/__tests__/**/*.{ts,tsx}'],
    plugins: { '@typescript-eslint': typescript },
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { patterns: ['@solana/web3.js'] }],
      'no-restricted-syntax': ['error', WEB3_IMPORT_TYPE],
    },
  },
  // A mobile test that mocks `@salmon/shared` starts from the real package
  // (`test-utils/sharedWith.ts`) and names only what it controls. A mock that
  // lists the package's exports by hand breaks the day the screen reads one
  // more, and lets a test pass on an export that silently arrives undefined.
  {
    files: ['apps/mobile/**/*.test.{ts,tsx}', 'apps/mobile/__tests__/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.object.name='jest'][callee.property.name='mock'][arguments.0.value='@salmon/shared'] > ArrowFunctionExpression > :matches(ObjectExpression, CallExpression[callee.object.name='jest'])",
          message:
            "Build the mock on the real package: jest.mock('@salmon/shared', () => require('<path>/test-utils/sharedWith').sharedWith({ ... })).",
        },
      ],
    },
  },
  // The Powerups boundary (spec 027 §2): a Powerup proposes, core signs. Nothing
  // under a `powerups/` folder — shared, the kit or an app — may reach key
  // material, the vault, the signing entry point or the RPC send path. The one
  // door is `requestSignature` from core/confirmation, which renders Salmon's
  // confirmation and only then signs and broadcasts. `packages/shared/src/
  // powerups/boundary.test.ts` asserts this block fires on a fixture.
  //
  // A Powerup's screens live outside `powerups/`: each app's Powerups entry
  // registers them (mobile `src/powerups/index.ts`, the kit `src/powerups.ts`,
  // the extension `pages/home/powerup-bodies.tsx`), so they are listed here.
  powerupBoundary([
    '**/powerups/**/*.{ts,tsx}',
    'apps/extension/src/pages/home/powerup-bodies.tsx',
  ]),
  powerupBoundary(['packages/shared/src/**/powerups/**/*.{ts,tsx}'], SHARED_OWNERSHIP, [
    '**/*.native.{ts,tsx}',
  ]),
  powerupBoundary(
    [
      'packages/ui/src/**/powerups/**/*.{ts,tsx}',
      'packages/ui/src/powerups.ts',
      'packages/ui/src/components/{PowerupsPage,MemoPage,SwapPage,SkrPage,PaymentsPage}/**/*.{ts,tsx}',
    ],
    UI_OWNERSHIP
  ),
  powerupBoundary(
    [
      'apps/mobile/**/powerups/**/*.{ts,tsx}',
      'apps/mobile/src/screens/{MemoTab,PaymentsTab,SwapTab,SkrTab}.tsx',
      'apps/mobile/src/components/PowerupsCatalog/**/*.{ts,tsx}',
      'apps/mobile/src/components/{MemoScreen,PaymentsScreen,SkrScreen,SwapScreen}/**/*.{ts,tsx}',
    ],
    MOBILE_OWNERSHIP
  ),
];
