# Architecture rules

This page is generated from `architecture.yaml` by `pnpm generate:architecture`. Never edit it by hand: `pnpm check:architecture` fails when it differs.

## Areas

| Area | Folder | Purpose |
| --- | --- | --- |
| `shared` | `packages/shared` | logic both apps run; draws nothing |
| `ui` | `packages/ui` | the extension's React DOM kit, one twin per mobile component |
| `assets` | `packages/assets` | fonts and images both apps load |
| `mobile` | `apps/mobile` | the Expo app |
| `extension` | `apps/extension/src` | the browser extension |
| `mobile-routes` | `apps/mobile/app` | Expo Router screens, one file per route |
| `mobile-hooks` | `apps/mobile/hooks` | hooks only the mobile app needs |
| `mobile-utils` | `apps/mobile/utils` | wrappers around device features, each with its native twin |
| `mobile-src` | `apps/mobile/src` | mobile components, contexts and native integrations |
| `mobile-components` | `apps/mobile/src/components` | the React Native kit, one folder per component |
| `mobile-contexts` | `apps/mobile/src/contexts` | React contexts only the mobile app needs |
| `ui-components` | `packages/ui/src/components` | the DOM kit, one folder per component |
| `extension-pages` | `apps/extension/src/pages` | the extension's screens |
| `extension-entrypoints` | `apps/extension/src/entrypoints` | the pages and scripts the browser starts |
| `shared-analytics` | `packages/shared/src/analytics` | usage events and their transport |
| `shared-api` | `packages/shared/src/api` | the backend client and its services |
| `shared-blockchain` | `packages/shared/src/blockchain` | per-chain accounts, reads and signing |
| `shared-config` | `packages/shared/src/config` | environment and network configuration |
| `shared-contexts` | `packages/shared/src/contexts` | React contexts both apps mount |
| `shared-core` | `packages/shared/src/core` | confirmation, signing, broadcast and verification, the wallet's doors |
| `shared-crypto` | `packages/shared/src/crypto` | key material and vault encryption |
| `shared-factories` | `packages/shared/src/factories` | building accounts from secrets |
| `shared-hooks` | `packages/shared/src/hooks` | screen logic written once, with the account and actions passed in |
| `shared-kit` | `packages/shared/src/kit` | factories that build a screen for either platform |
| `shared-locales` | `packages/shared/src/locales` | English and Spanish copy |
| `shared-motion` | `packages/shared/src/motion` | motion constants and timing both platforms read |
| `shared-powerups` | `packages/shared/src/powerups` | the Powerups, reached only through their entry |
| `shared-query` | `packages/shared/src/query` | the data-fetching cache client |
| `shared-settings` | `packages/shared/src/settings` | the settings registry |
| `shared-storage` | `packages/shared/src/storage` | persistence of the vault and the stash |
| `shared-theme` | `packages/shared/src/theme` | the one source of design tokens |
| `shared-types` | `packages/shared/src/types` | domain types and the twins' prop contracts |
| `shared-utils` | `packages/shared/src/utils` | helpers and derivations with a test each |

A file belongs to every area whose folder holds it.

## Folders outside the areas

| Folder | Reason |
| --- | --- |
| `apps/extension/src/assets` | the font-face declarations the extension loads |
| `apps/extension/src/components` | components only the extension draws |
| `apps/extension/src/i18n` | the extension's language setup |
| `apps/extension/src/lib` | the injected provider the page's dApps talk to |
| `apps/extension/src/polyfills` | runtime shims loaded before the app |
| `apps/extension/src/settings` | the extension's settings panel registry |
| `apps/extension/src/stubs` | web stand-ins the bundler swaps in for native modules |
| `apps/extension/src/utils` | helpers for browser-extension APIs |
| `apps/extension/src/wallet-standard` | the Wallet Standard registration dApps discover |
| `apps/mobile/app/(app)` | Expo Router group of the signed-in screens |
| `apps/mobile/app/(auth)` | Expo Router group of the onboarding screens |
| `apps/mobile/src/analytics` | the app's analytics wiring |
| `apps/mobile/src/debug` | development-only tools |
| `apps/mobile/src/i18n` | the app's language setup |
| `apps/mobile/src/mwa` | Mobile Wallet Adapter, the Android dApp connection |
| `apps/mobile/src/polyfills` | runtime shims loaded before the app |
| `apps/mobile/src/powerups` | the app's Powerups entry and its off twin |
| `apps/mobile/src/providers` | the app's composition root, which mounts the providers |
| `apps/mobile/src/screens` | screen bodies the routes render |
| `apps/mobile/src/security` | biometric unlock storage |
| `apps/mobile/src/seed-vault` | the Seed Vault bridge on Solana phones |
| `apps/mobile/src/settings` | the app's settings panel registry |
| `apps/mobile/src/theme` | native styles built from the shared tokens |
| `apps/mobile/src/updates` | the store and over-the-air update gates |
| `apps/mobile/src/utils` | helpers only the mobile app needs |
| `packages/assets/src/fonts` | font files and their index |
| `packages/assets/src/icons` | SVG icons, no code |
| `packages/assets/src/images` | image files and their index |
| `packages/ui/src/contexts` | the kit's own context |
| `packages/ui/src/hooks` | DOM-only hooks of the kit |
| `packages/ui/src/motion` | DOM animation helpers |
| `packages/ui/src/test` | the kit's test setup and helpers, which the app never loads |
| `packages/ui/src/theme` | CSS variables built from the shared tokens |
| `packages/ui/src/utils` | DOM helpers of the kit |

A folder here belongs to no area of its own, so a rule that names a narrower area does not reach it; the workspace area that holds it and the rules that name no area still judge its files. A folder listed directly under a workspace folder holds no root, so no rule reads it. A new folder under a root, or a new folder of a workspace that holds files the rules read, must join one of the two tables or `files.roots` unless its name is listed under skipped folders below.

## Files the rules read

Every rule reads each file under a root whose name ends with an extension, except inside a skipped folder or with a skipped ending. Not read: files with other extensions, and files directly in a workspace folder (its configuration). A folder outside `apps/` and `packages/` is not read unless it is a root, and a symlinked folder is not followed. In a file that is read, an `import()` or `require()` whose argument is not a literal string is not followed.

- Roots: `apps/extension/src`, `apps/mobile/app`, `apps/mobile/hooks`, `apps/mobile/src`, `apps/mobile/utils`, `packages/assets/src`, `packages/shared/src`, `packages/ui/src`
- Extensions: `.ts`, `.tsx`
- Skipped folders: `__tests__`, `__mocks__`, `fixtures`, `test-utils`, `node_modules`, `dist`, `.output`, `.expo`, `.maestro`, `.playwright`
- Skipped endings: `.test.ts`, `.test.tsx`, `.spec.ts`, `.spec.tsx`, `.d.ts`

## Rules

Each list is checked both ways: a new item fails, and an entry the code no longer has fails until it is deleted. Adding an entry needs the owner's agreement in the pull request.

### backend call outside api

The Salmon API client (`apiClient`) is used only in `packages/shared/src/api`, so every request to the backend is one service function away from its caller. A listed file is judged whole, so a second call added to it is not caught.

Fix: Use apiClient only under packages/shared/src/api: add a service function in api/services and call that.

A file breaks the rule when it matches any of:

- `\bapiClient\b`

Files in `shared-api` are not judged.

Exceptions (2): Files that call the backend client outside api today.

- `packages/shared/src/powerups/backend/api.ts`
- `packages/shared/src/powerups/swap/api.ts`

### network call

`fetch`, axios and `XMLHttpRequest` appear only in `packages/shared/src/api` and `packages/shared/src/blockchain`, so what leaves the device can be read in two folders. A listed file is judged whole, so a second call added to it is not caught. A `fetch` reached through another name (`const g = fetch`) or written with a space before its parenthesis is not seen.

Fix: fetch, axios and XMLHttpRequest live under packages/shared/src/api and packages/shared/src/blockchain. Move the call there.

A file breaks the rule when it matches any of:

- `(?<![\w.$])(?:(?:window|globalThis|self)\.)?fetch\(`
- `(?:from\s*|require\(\s*|import\(\s*)['"]axios['"]`
- `\bnew\s+XMLHttpRequest\b`

Files in `shared-api`, `shared-blockchain` are not judged.

Exceptions (2): Files that open a network call outside api and blockchain today.

- `apps/mobile/src/updates/useStoreUpdateGate.ts`
- `packages/shared/src/analytics/transport.ts`

### powerup id

A Powerup id written outside its manifest is compared with or passed to a value typed `PowerupId` (or a union that holds it), never a plain `string`, so the compiler rejects a misspelt or renamed id.

Fix: Type the value it is compared with or passed to as PowerupId, or a union that holds it such as HomeSubTabKey (type-only import), or write '<id>' satisfies PowerupId.

Found by the script's `powerupIds` finder, which needs the type checker. It reads `shared-powerups`.

Not judged:

- `packages/shared/src/analytics/events.ts`: The closed list of Powerup ids for analytics, guarded by its own test.

Exceptions (0): Powerup ids written against a plain string today.

None.

### workspace import

Shared imports no workspace; the kit imports neither app nor the assets; mobile imports neither the kit nor the extension; the extension imports nothing from mobile; the assets import nothing outside themselves. Judged by the file an import reaches, however the path is written.

Fix: Move the code into packages/shared, or into the workspace that owns it.

| Area | May not import |
| --- | --- |
| `shared` | `ui`, `assets`, `mobile`, `extension` |
| `ui` | `assets`, `mobile`, `extension` |
| `assets` | `shared`, `ui`, `mobile`, `extension` |
| `mobile` | `ui`, `extension` |
| `extension` | `mobile` |

Any other area may be imported. An import whose file is itself inside a banned area is not judged by that ban.

Exceptions (0): Imports across workspaces the rule forbids, today.

None.

### entry folder import

Nothing imports the mobile route files or the extension's entrypoints from outside their own folder; the framework and the browser start them.

Fix: Move what the importer needs out of the route or entrypoint into a component, hook or helper, and import that.

| Area | May not import |
| --- | --- |
| `mobile` | `mobile-routes` |
| `extension` | `extension-entrypoints` |

Any other area may be imported. An import whose file is itself inside a banned area is not judged by that ban.

Exceptions (0): Imports into the route or entrypoint folders today.

None.

### network call in a screen

A screen or a screen component opens no network client; it reaches the network through a hook. A `fetch` reached through another name (`const g = fetch`) or written with a space before its parenthesis is not seen.

Fix: Move the call into a service under packages/shared/src/api/services and reach it through a hook.

A file breaks the rule when it matches any of:

- `(?<![\w.$])(?:(?:window|globalThis|self)\.)?fetch\(`
- `(?:from\s*|require\(\s*|import\(\s*)['"]axios['"]`
- `\bnew\s+XMLHttpRequest\b`
- `\bapiClient\b`

Only files in `mobile-routes`, `mobile-components`, `ui-components`, `extension-pages` are judged.

Exceptions (0): Screens that open a network client today.

None.

### mobile context name

Every file in `apps/mobile/src/contexts` is a context or a provider, named `<Name>Context.tsx` or `<Name>Provider.tsx`. Platform and build-flag twins (`.native`, `.off`) are not judged.

Fix: Name the file <Name>Context.tsx or <Name>Provider.tsx, or move it out of contexts.

A file name, with its extension, matches the pattern of the deepest area that holds it and has one.

| Area | File names match | Matches | Does not match |
| --- | --- | --- | --- |
| `mobile-contexts` | `^[A-Z][A-Za-z0-9]*(Context\|Provider)\.tsx$` | `SendFlowContext.tsx` | `sendFlow.ts` |

Not judged by the patterns: the names `index`.

Not judged at all: a file name matching `\.(native|off)\.tsx?$`.

Exceptions (0): Mobile context files named another way today.

None.

### shared layer

Inside packages/shared a folder never imports a folder above it; folders listed together import each other freely.

Fix: Move the code down to the folder that owns it, or pass the value in from the caller.

Flow: `shared-kit` → `shared-hooks` / `shared-contexts` / `shared-powerups` → `shared-analytics` / `shared-query` / `shared-settings` / `shared-motion` → `shared-api` / `shared-blockchain` / `shared-config` / `shared-core` / `shared-crypto` / `shared-factories` / `shared-storage` / `shared-theme` / `shared-types` / `shared-utils` / `shared-locales`. A step never imports an earlier step, and may import a later one unless the table below bans it.

| Area | May not import |
| --- | --- |
| `shared-analytics` | `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-powerups` |
| `shared-api` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-blockchain` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-config` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-contexts` | `shared-kit` |
| `shared-core` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-crypto` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-factories` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-hooks` | `shared-kit` |
| `shared-locales` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-motion` | `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-powerups` |
| `shared-powerups` | `shared-kit` |
| `shared-query` | `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-powerups` |
| `shared-settings` | `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-powerups` |
| `shared-storage` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-theme` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-types` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-utils` | `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |

Any other area may be imported. An import whose file is itself inside a banned area is not judged by that ban.

Exceptions (8): Imports that go up a layer today.

- `packages/shared/src/core/confirmation/SignatureRequestContext.tsx -> packages/shared/src/contexts/PendingTransactionsContext.tsx`
- `packages/shared/src/core/confirmation/SignatureRequestContext.tsx -> packages/shared/src/contexts/PhraseBackupContext.tsx`
- `packages/shared/src/types/ui/derived-accounts-sheet.ts -> packages/shared/src/hooks/useDerivedAccountsScan.ts`
- `packages/shared/src/types/ui/pending-activity-banner.ts -> packages/shared/src/hooks/usePendingActivity.ts`
- `packages/shared/src/types/ui/settings-panels.ts -> packages/shared/src/hooks/useAddressBookForm.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/hooks/useAvailableNetworks.ts`
- `packages/shared/src/utils/dapp-approval.ts -> packages/shared/src/hooks/useAvailableNetworks.ts`
- `packages/shared/src/utils/derived-accounts.ts -> packages/shared/src/hooks/useAvailableNetworks.ts`

### hook name

Every file in a hooks folder is a hook named `use<Name>`, the folder index aside.

Fix: Rename the file use<Name>, or move it to the folder its contents belong to.

A file name, with its extension, matches the pattern of the deepest area that holds it and has one.

| Area | File names match | Matches | Does not match |
| --- | --- | --- | --- |
| `shared-hooks` | `^use[A-Z][A-Za-z0-9]*\.tsx?$` | `useBalance.ts` | `persistedStore.ts` |
| `mobile-hooks` | `^use[A-Z][A-Za-z0-9]*\.tsx?$` | `useBalance.ts` | `persistedStore.ts` |

Not judged by the patterns: the names `index`.

Exceptions (1): Files in a hooks folder that are not hooks, today.

- `packages/shared/src/hooks/persistedStore.ts`

### component folder

Each folder of the two component kits holds one component, `<Folder>.tsx`, and its `index.ts`.

Fix: Give each component its own folder with <Folder>.tsx and index.ts, or rename the folder's main file to the folder's name.

Found by the script's `componentFolders` finder. It reads `ui-components`, `mobile-components`.

Exceptions (10): Component folders without their main file today.

- `apps/mobile/src/components/Activity: Activity.tsx`
- `apps/mobile/src/components/Button: Button.tsx`
- `apps/mobile/src/components/Icon: Icon.tsx`
- `apps/mobile/src/components/InputAddress: InputAddress.tsx`
- `apps/mobile/src/components/SeedPhrase: SeedPhrase.tsx`
- `apps/mobile/src/components/Send: Send.tsx`
- `packages/ui/src/components/AuthFlow: AuthFlow.tsx`
- `packages/ui/src/components/Button: Button.tsx`
- `packages/ui/src/components/DAppApproval: DAppApproval.tsx`
- `packages/ui/src/components/SeedPhrase: SeedPhrase.tsx`

### deep import

From outside a package, code reaches it only through its entries.

Fix: Import from the package's entry (@salmon/shared, @salmon/shared/powerups, @salmon/ui, @salmon/ui/powerups, or the assets' index files); export the name there if it is missing.

From outside an area, an import reaches only one of its entries:

| Area | Entries |
| --- | --- |
| `shared` | `packages/shared/src/index.ts`, `packages/shared/src/powerups/index.ts` |
| `ui` | `packages/ui/src/index.ts`, `packages/ui/src/powerups.ts` |
| `assets` | `packages/assets/src/index.ts`, `packages/assets/src/fonts/index.ts`, `packages/assets/src/images/index.ts` |

Exceptions (13): Imports that reach inside another package today.

- `apps/extension/src/entrypoints/popup/App.tsx -> packages/shared/src/utils/account.ts`
- `apps/extension/src/pages/dapp/DAppSignInApprovalPage.tsx -> packages/shared/src/utils/account.ts`
- `apps/extension/src/pages/dapp/DAppSignMessageApprovalPage.tsx -> packages/shared/src/utils/account.ts`
- `apps/extension/src/pages/dapp/DAppTransactionApprovalPage.tsx -> packages/shared/src/utils/account.ts`
- `apps/extension/src/pages/home/useHomeNftFlow.ts -> packages/shared/src/utils/account.ts`
- `apps/mobile/src/providers/AppProviders.tsx -> packages/assets/src/fonts/DMSans-Bold.ttf`
- `apps/mobile/src/providers/AppProviders.tsx -> packages/assets/src/fonts/DMSans-Medium.ttf`
- `apps/mobile/src/providers/AppProviders.tsx -> packages/assets/src/fonts/DMSans-Regular.ttf`
- `apps/mobile/src/providers/AppProviders.tsx -> packages/assets/src/fonts/DMSans-SemiBold.ttf`
- `apps/mobile/src/providers/AppProviders.tsx -> packages/assets/src/fonts/GeistMono-Regular.ttf`
- `packages/ui/src/components/AuthFlow/PasswordPage.tsx -> packages/shared/src/utils/account.ts`
- `packages/ui/src/components/PrivateKeyPanel/PrivateKeyPanel.tsx -> packages/shared/src/utils/account.ts`
- `packages/ui/src/test/setup.ts -> packages/shared/src/storage/storage.ts`
