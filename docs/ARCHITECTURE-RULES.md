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
| `shared-root` | `packages/shared/src`, the files directly in it | the package's root barrel, which re-exports every folder, and the files beside it |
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

A file belongs to every area whose folder holds it; an area marked "the files directly in it" holds no file of its subfolders.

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

Inside packages/shared a folder never imports a folder above it, and no folder imports the root barrel (`packages/shared/src/index.ts`), which re-exports them all; folders listed together import each other freely.

Fix: Move the code down to the folder that owns it, or pass the value in from the caller.

Flow: `shared-root` → `shared-kit` → `shared-hooks` / `shared-contexts` / `shared-powerups` → `shared-analytics` / `shared-query` / `shared-settings` / `shared-motion` → `shared-api` / `shared-blockchain` / `shared-config` / `shared-core` / `shared-crypto` / `shared-factories` / `shared-storage` / `shared-theme` / `shared-types` / `shared-utils` / `shared-locales`. A step never imports an earlier step, and may import a later one unless the table below bans it.

| Area | May not import |
| --- | --- |
| `shared-analytics` | `shared-root`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-powerups` |
| `shared-api` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-blockchain` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-config` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-contexts` | `shared-root`, `shared-kit` |
| `shared-core` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-crypto` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-factories` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-hooks` | `shared-root`, `shared-kit` |
| `shared-kit` | `shared-root` |
| `shared-locales` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-motion` | `shared-root`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-powerups` |
| `shared-powerups` | `shared-root`, `shared-kit` |
| `shared-query` | `shared-root`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-powerups` |
| `shared-settings` | `shared-root`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-powerups` |
| `shared-storage` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-theme` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-types` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |
| `shared-utils` | `shared-root`, `shared-analytics`, `shared-contexts`, `shared-hooks`, `shared-kit`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings` |

Any other area may be imported. An import whose file is itself inside a banned area is not judged by that ban.

Exceptions (2): Imports that go up a layer today.

- `packages/shared/src/core/confirmation/SignatureRequestContext.tsx -> packages/shared/src/contexts/PendingTransactionsContext.tsx`
- `packages/shared/src/core/confirmation/SignatureRequestContext.tsx -> packages/shared/src/contexts/PhraseBackupContext.tsx`

### hook name

Every file in `packages/shared/src/hooks` and `apps/mobile/hooks` is a hook named `use<Name>`, the folder index aside.

Fix: Rename the file use<Name>, or move it to the folder its contents belong to.

A file name, with its extension, matches the pattern of the deepest area that holds it and has one.

| Area | File names match | Matches | Does not match |
| --- | --- | --- | --- |
| `shared-hooks` | `^use[A-Z][A-Za-z0-9]*\.tsx?$` | `useBalance.ts` | `persistedStore.ts` |
| `mobile-hooks` | `^use[A-Z][A-Za-z0-9]*\.tsx?$` | `useBalance.ts` | `persistedStore.ts` |

Not judged by the patterns: the names `index`.

Exceptions (0): Files in a hooks folder that are not hooks, today.

None.

### component folder

Each folder of the two component kits holds one component, `<Folder>.tsx`, and its `index.ts`.

Fix: Give each component its own folder with <Folder>.tsx and index.ts, or rename the folder's main file to the folder's name.

Found by the script's `componentFolders` finder. It reads `ui-components`, `mobile-components`.

Exceptions (3): Component folders without their main file today.

- `apps/mobile/src/components/Activity: Activity.tsx`
- `apps/mobile/src/components/Button: Button.tsx`
- `packages/ui/src/components/Button: Button.tsx`

### deep import

From outside a package, code reaches it only through its entries.

Fix: Import from the package's entry (@salmon/shared, @salmon/shared/powerups, @salmon/ui, @salmon/ui/powerups, or the assets' index files); export the name there if it is missing.

From outside an area, an import reaches only one of its entries:

| Area | Entries |
| --- | --- |
| `shared` | `packages/shared/src/index.ts`, `packages/shared/src/powerups/index.ts` |
| `ui` | `packages/ui/src/index.ts`, `packages/ui/src/powerups.ts` |
| `assets` | `packages/assets/src/index.ts`, `packages/assets/src/fonts/index.ts`, `packages/assets/src/images/index.ts` |

Exceptions (1): Imports that reach inside another package today.

- `packages/ui/src/test/setup.ts -> packages/shared/src/storage/storage.ts`

### file name

File names are lower case with hyphens; hooks are `use<Name>`; components, contexts and providers are PascalCase `.tsx`. Shared draws nothing, so its only PascalCase files are contexts and providers. Platform and build-flag twins (`.native`, `.off`), generated files, Expo Router's own file names, test and declaration files (`.test`, `.spec`, `.d.ts`) and the test folders of `files.skip` are not judged.

Fix: Rename the file to the name the finding suggests, and its platform twins and tests with it.

A file name, with its extension, matches the pattern of the deepest area that holds it and has one.

| Area | File names match | Matches | Does not match |
| --- | --- | --- | --- |
| `shared` | `^([A-Z][A-Za-z0-9]*(Context\|Provider)\.tsx\|(use[A-Z][A-Za-z0-9]*\|[a-z0-9]+(-[a-z0-9]+)*)\.tsx?)$` | `account-factory.ts` | `accountFactory.ts` |
| `assets` | `^([A-Z][A-Za-z0-9]*(Context\|Provider)\.tsx\|(use[A-Z][A-Za-z0-9]*\|[a-z0-9]+(-[a-z0-9]+)*)\.tsx?)$` | `account-factory.ts` | `accountFactory.ts` |
| `mobile` | `^([A-Z][A-Za-z0-9]*(Context\|Provider)\.tsx\|(use[A-Z][A-Za-z0-9]*\|[a-z0-9]+(-[a-z0-9]+)*)\.tsx?)$` | `account-factory.ts` | `accountFactory.ts` |
| `mobile-src` | `^([A-Z][A-Za-z0-9]*\.tsx\|(use[A-Z][A-Za-z0-9]*\|[a-z0-9]+(-[a-z0-9]+)*)\.tsx?)$` | `SendScreen.tsx` | `SendScreen.ts` |
| `ui` | `^([A-Z][A-Za-z0-9]*\.tsx\|(use[A-Z][A-Za-z0-9]*\|[a-z0-9]+(-[a-z0-9]+)*)\.tsx?)$` | `SendScreen.tsx` | `SendScreen.ts` |
| `extension` | `^([A-Z][A-Za-z0-9]*\.tsx\|(use[A-Z][A-Za-z0-9]*\|[a-z0-9]+(-[a-z0-9]+)*)\.tsx?)$` | `SendScreen.tsx` | `SendScreen.ts` |

Not judged by the patterns: the names none.

Not judged at all: a file name matching `\.(native|off)\.tsx?$`, `\.generated\.ts$`, `^(_layout|\+not-found|\+html|\[[A-Za-z]+\])\.tsx$`.

Exceptions (0): Files named another way today.

None.

### two-way folder pair

Two folders of packages/shared never import each other, so a reader can tell which one is lower. A pair in the allowed list stays allowed while every import between the two, in both directions, is a type; a value import between them is a finding. The rule sees direct pairs only, so a ring of three folders passes it, and it judges only the folder areas it names.

Fix: Move the code that makes the smaller direction to the lower folder.

Found by the script's `twoWayPairs` finder. It reads `shared-analytics`, `shared-api`, `shared-blockchain`, `shared-config`, `shared-contexts`, `shared-core`, `shared-crypto`, `shared-factories`, `shared-hooks`, `shared-kit`, `shared-locales`, `shared-motion`, `shared-powerups`, `shared-query`, `shared-settings`, `shared-storage`, `shared-theme`, `shared-types`, `shared-utils`.

Exceptions (8): Folder pairs that import each other today.

- `shared-api <-> shared-utils`
- `shared-blockchain <-> shared-types`
- `shared-blockchain <-> shared-utils`
- `shared-contexts <-> shared-hooks`
- `shared-crypto <-> shared-storage`
- `shared-crypto <-> shared-utils`
- `shared-factories <-> shared-utils`
- `shared-hooks <-> shared-powerups`

Allowed by design (1): the rule's finder reports these and they stay.

- `shared-core <-> shared-types`: It imports a type only. The confirmation types name a network id and core/prepared-transactions.ts names the NFT step types of types/nft; the screen contracts in types name confirmation rows and exchange sides.

### deep import between shared folders

A folder of packages/shared is reached from another folder through its index, so what is inside can move without rewriting importers.

Fix: Import from the folder's index (../utils, not ../utils/decimals); export the name there if it is missing.

From outside an area, an import reaches only one of its entries:

| Area | Entries |
| --- | --- |
| `shared-analytics` | `packages/shared/src/analytics/index.ts` |
| `shared-api` | `packages/shared/src/api/index.ts` |
| `shared-blockchain` | `packages/shared/src/blockchain/index.ts` |
| `shared-config` | `packages/shared/src/config/index.ts` |
| `shared-contexts` | `packages/shared/src/contexts/index.ts` |
| `shared-core` | `packages/shared/src/core/index.ts` |
| `shared-crypto` | `packages/shared/src/crypto/index.ts` |
| `shared-factories` | `packages/shared/src/factories/index.ts` |
| `shared-hooks` | `packages/shared/src/hooks/index.ts` |
| `shared-kit` | `packages/shared/src/kit/index.ts` |
| `shared-locales` | `packages/shared/src/locales/index.ts` |
| `shared-motion` | `packages/shared/src/motion/index.ts` |
| `shared-powerups` | `packages/shared/src/powerups/index.ts` |
| `shared-query` | `packages/shared/src/query/index.ts` |
| `shared-settings` | `packages/shared/src/settings/index.ts` |
| `shared-storage` | `packages/shared/src/storage/index.ts` |
| `shared-theme` | `packages/shared/src/theme/index.ts` |
| `shared-types` | `packages/shared/src/types/index.ts` |
| `shared-utils` | `packages/shared/src/utils/index.ts` |

Only files in `shared` are judged.

Exceptions (684): Imports that reach inside another shared folder today.

- `packages/shared/src/analytics/transport.ts -> packages/shared/src/api/config.ts`
- `packages/shared/src/api/services/bitcoin.ts -> packages/shared/src/config/bitcoin-relays.ts`
- `packages/shared/src/api/services/bitcoin.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/api/services/bitcoin.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/api/services/dapp.ts -> packages/shared/src/types/trusted-app.ts`
- `packages/shared/src/api/services/ethereum.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/api/services/ethereum.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/api/services/ethereum.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/api/services/ethereum.ts -> packages/shared/src/utils/tokens.ts`
- `packages/shared/src/api/services/exchange-rates.ts -> packages/shared/src/types/currency.ts`
- `packages/shared/src/api/services/exchange-rates.ts -> packages/shared/src/utils/cache.ts`
- `packages/shared/src/api/services/network.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/api/services/nft-burn.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/api/services/nft-burn.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/api/services/nft-transfer.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/api/services/nft-transfer.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/api/services/price.ts -> packages/shared/src/types/price.ts`
- `packages/shared/src/api/services/solana-nft.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/api/services/solana-nft.ts -> packages/shared/src/utils/url.ts`
- `packages/shared/src/api/services/solana.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/api/services/solana.ts -> packages/shared/src/types/transaction.ts`
- `packages/shared/src/api/services/solana.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/api/services/solana.ts -> packages/shared/src/utils/balance.ts`
- `packages/shared/src/api/services/solana.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/api/services/tokens.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/api/services/tokens.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/api/services/tokens.ts -> packages/shared/src/utils/cache.ts`
- `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts -> packages/shared/src/types/balance.ts`
- `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts -> packages/shared/src/types/send.ts`
- `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts -> packages/shared/src/types/validation.ts`
- `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts -> packages/shared/src/utils/address.ts`
- `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/blockchain/bitcoin/factory.ts -> packages/shared/src/crypto/mnemonic.ts`
- `packages/shared/src/blockchain/bitcoin/factory.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/bitcoin/factory.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/blockchain/bitcoin/networks.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/bitcoin/transfer.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/bitcoin/transfer.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/blockchain/bitcoin/transfer.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/blockchain/ethereum/balance.ts -> packages/shared/src/types/balance.ts`
- `packages/shared/src/blockchain/ethereum/balance.ts -> packages/shared/src/utils/formatting.ts`
- `packages/shared/src/blockchain/ethereum/balance.ts -> packages/shared/src/utils/tokens.ts`
- `packages/shared/src/blockchain/ethereum/ethereum-account.ts -> packages/shared/src/types/balance.ts`
- `packages/shared/src/blockchain/ethereum/ethereum-account.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/ethereum/ethereum-account.ts -> packages/shared/src/types/send.ts`
- `packages/shared/src/blockchain/ethereum/ethereum-account.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/blockchain/ethereum/ethereum-account.ts -> packages/shared/src/types/validation.ts`
- `packages/shared/src/blockchain/ethereum/ethereum-account.ts -> packages/shared/src/utils/address.ts`
- `packages/shared/src/blockchain/ethereum/ethereum-account.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/blockchain/ethereum/ethereum-account.ts -> packages/shared/src/utils/tokens.ts`
- `packages/shared/src/blockchain/ethereum/factory.ts -> packages/shared/src/crypto/mnemonic.ts`
- `packages/shared/src/blockchain/ethereum/factory.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/ethereum/factory.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/blockchain/ethereum/networks.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/ethereum/tokens.ts -> packages/shared/src/api/services/ethereum.ts`
- `packages/shared/src/blockchain/ethereum/tokens.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/ethereum/tokens.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/blockchain/ethereum/transfer.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/blockchain/ethereum/transfer.ts -> packages/shared/src/utils/tokens.ts`
- `packages/shared/src/blockchain/ethereum/validation.ts -> packages/shared/src/types/validation.ts`
- `packages/shared/src/blockchain/network-configs.ts -> packages/shared/src/api/config.ts`
- `packages/shared/src/blockchain/network-configs.ts -> packages/shared/src/api/services/network.ts`
- `packages/shared/src/blockchain/solana/factory.ts -> packages/shared/src/crypto/mnemonic.ts`
- `packages/shared/src/blockchain/solana/factory.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/solana/factory.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/blockchain/solana/known-mints.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/solana/networks.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/solana/nft.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/solana/nft.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/blockchain/solana/solana-account.ts -> packages/shared/src/types/balance.ts`
- `packages/shared/src/blockchain/solana/solana-account.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/solana/solana-account.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/blockchain/solana/solana-account.ts -> packages/shared/src/types/send.ts`
- `packages/shared/src/blockchain/solana/solana-account.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/blockchain/solana/solana-account.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/blockchain/solana/solana-read-account.ts -> packages/shared/src/types/balance.ts`
- `packages/shared/src/blockchain/solana/solana-read-account.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/solana/solana-read-account.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/blockchain/solana/solana-read-account.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/blockchain/solana/solana-read-account.ts -> packages/shared/src/utils/balance.ts`
- `packages/shared/src/blockchain/solana/transaction-request.ts -> packages/shared/src/utils/platform.ts`
- `packages/shared/src/blockchain/solana/transactions.ts -> packages/shared/src/api/services/solana.ts`
- `packages/shared/src/blockchain/solana/transactions.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/solana/transactions.ts -> packages/shared/src/types/transaction.ts`
- `packages/shared/src/blockchain/solana/transactions.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/blockchain/solana/transactions.ts -> packages/shared/src/utils/date.ts`
- `packages/shared/src/blockchain/solana/transfer.ts -> packages/shared/src/utils/balance.ts`
- `packages/shared/src/blockchain/solana/transfer.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/blockchain/solana/transfer.ts -> packages/shared/src/utils/tokens.ts`
- `packages/shared/src/blockchain/solana/validation.ts -> packages/shared/src/types/validation.ts`
- `packages/shared/src/blockchain/solana/watch-only-solana-account.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/blockchain/solana/watch-only-solana-account.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/blockchain/solana/watch-only-solana-account.ts -> packages/shared/src/types/transfer.ts`
- `packages/shared/src/contexts/AccountsContext.tsx -> packages/shared/src/hooks/useAccounts.ts`
- `packages/shared/src/contexts/CurrencyContext.tsx -> packages/shared/src/api/services/exchange-rates.ts`
- `packages/shared/src/contexts/CurrencyContext.tsx -> packages/shared/src/types/currency.ts`
- `packages/shared/src/contexts/CurrencyContext.tsx -> packages/shared/src/utils/currency-formatting.ts`
- `packages/shared/src/contexts/DeveloperModeContext.tsx -> packages/shared/src/hooks/useEnsureMirrorNetworks.ts`
- `packages/shared/src/contexts/DeveloperModeContext.tsx -> packages/shared/src/hooks/useUserConfig.ts`
- `packages/shared/src/contexts/DeveloperModeContext.tsx -> packages/shared/src/utils/network.ts`
- `packages/shared/src/contexts/DeveloperModeContext.tsx -> packages/shared/src/utils/token-list-fold.ts`
- `packages/shared/src/contexts/PendingTransactionsContext.tsx -> packages/shared/src/blockchain/solana/signature-status.ts`
- `packages/shared/src/contexts/PendingTransactionsContext.tsx -> packages/shared/src/query/invalidation.ts`
- `packages/shared/src/contexts/PendingTransactionsContext.tsx -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/contexts/PhraseBackupContext.tsx -> packages/shared/src/hooks/useAccountsMutationHelpers.ts`
- `packages/shared/src/contexts/PhraseBackupContext.tsx -> packages/shared/src/types/account.ts`
- `packages/shared/src/contexts/PhraseBackupContext.tsx -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/contexts/SheetHeightContext.tsx -> packages/shared/src/types/ui/sheet-turn.ts`
- `packages/shared/src/contexts/ThemeContext.tsx -> packages/shared/src/theme/semantic.ts`
- `packages/shared/src/contexts/ThemeContext.tsx -> packages/shared/src/theme/shadows.ts`
- `packages/shared/src/contexts/useSheetTurn.ts -> packages/shared/src/theme/durations.ts`
- `packages/shared/src/contexts/useSheetTurn.ts -> packages/shared/src/types/ui/sheet-turn.ts`
- `packages/shared/src/core/broadcast/solana.ts -> packages/shared/src/blockchain/solana/confirm.ts`
- `packages/shared/src/core/broadcast/solana.ts -> packages/shared/src/blockchain/solana/networks.ts`
- `packages/shared/src/core/broadcast/solana.ts -> packages/shared/src/blockchain/solana/signing.ts`
- `packages/shared/src/core/broadcast/solana.ts -> packages/shared/src/blockchain/solana/transaction-request-checks.ts`
- `packages/shared/src/core/broadcast/solana.ts -> packages/shared/src/blockchain/solana/transaction-request.ts`
- `packages/shared/src/core/confirmation/SignatureRequestContext.tsx -> packages/shared/src/blockchain/solana/confirm.ts`
- `packages/shared/src/core/confirmation/SignatureRequestContext.tsx -> packages/shared/src/contexts/PendingTransactionsContext.tsx`
- `packages/shared/src/core/confirmation/SignatureRequestContext.tsx -> packages/shared/src/contexts/PhraseBackupContext.tsx`
- `packages/shared/src/core/confirmation/receipt.ts -> packages/shared/src/config/explorers.ts`
- `packages/shared/src/core/confirmation/types.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/core/prepared-transactions.ts -> packages/shared/src/blockchain/solana/confirm.ts`
- `packages/shared/src/core/prepared-transactions.ts -> packages/shared/src/blockchain/solana/networks.ts`
- `packages/shared/src/core/prepared-transactions.ts -> packages/shared/src/blockchain/solana/solana-account.ts`
- `packages/shared/src/core/prepared-transactions.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/core/verify/swap-effects.ts -> packages/shared/src/blockchain/solana/networks.ts`
- `packages/shared/src/core/verify/swap-effects.ts -> packages/shared/src/blockchain/solana/simulation.ts`
- `packages/shared/src/crypto/encrypt-mnemonics.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/factories/account-factory.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/factories/account-factory.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/factories/account-factory.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/factories/account-factory.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/factories/account-factory.ts -> packages/shared/src/utils/avatar.ts`
- `packages/shared/src/hooks/index.ts -> packages/shared/src/contexts/CurrencyContext.tsx`
- `packages/shared/src/hooks/useAccountActivity.ts -> packages/shared/src/query/invalidation.ts`
- `packages/shared/src/hooks/useAccountActivity.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useAccountActivity.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/analytics/client.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/blockchain/solana/seed-vault-signer.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/contexts/DeveloperModeContext.tsx`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/crypto/encrypt-mnemonics.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/crypto/mnemonic.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/factories/account-factory.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/types/ui/account-add.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/utils/avatar.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/utils/derived-accounts.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/utils/network.ts`
- `packages/shared/src/hooks/useAccountAddFlow.ts -> packages/shared/src/utils/seed-phrase.ts`
- `packages/shared/src/hooks/useAccountRemoval.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/hooks/useAccountRemoval.ts -> packages/shared/src/crypto/encrypt-mnemonics.ts`
- `packages/shared/src/hooks/useAccountRemoval.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useAccounts.ts -> packages/shared/src/crypto/encryption.ts`
- `packages/shared/src/hooks/useAccounts.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useAccounts.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useAccounts.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/hooks/useAccounts.ts -> packages/shared/src/types/trusted-app.ts`
- `packages/shared/src/hooks/useAccounts.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/useAccounts.ts -> packages/shared/src/utils/avatar.ts`
- `packages/shared/src/hooks/useAccountsConnection.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useAccountsConnection.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useAccountsLoader.ts -> packages/shared/src/crypto/mnemonic.ts`
- `packages/shared/src/hooks/useAccountsLoader.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useAccountsLoader.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/hooks/useAccountsLoader.ts -> packages/shared/src/types/trusted-app.ts`
- `packages/shared/src/hooks/useAccountsLoader.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/useAccountsLoader.ts -> packages/shared/src/utils/network.ts`
- `packages/shared/src/hooks/useAccountsMutationHelpers.ts -> packages/shared/src/crypto/encrypt-mnemonics.ts`
- `packages/shared/src/hooks/useAccountsMutationHelpers.ts -> packages/shared/src/crypto/encryption.ts`
- `packages/shared/src/hooks/useAccountsMutationHelpers.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useAccountsMutationHelpers.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/useAccountsMutationHelpers.ts -> packages/shared/src/utils/active-selection.ts`
- `packages/shared/src/hooks/useAccountsMutationHelpers.ts -> packages/shared/src/utils/stored-clash.ts`
- `packages/shared/src/hooks/useAccountsMutationHelpers.ts -> packages/shared/src/utils/unlock-throttle.ts`
- `packages/shared/src/hooks/useAccountsMutations.ts -> packages/shared/src/blockchain/solana/seed-vault-signer.ts`
- `packages/shared/src/hooks/useAccountsMutations.ts -> packages/shared/src/crypto/encrypt-mnemonics.ts`
- `packages/shared/src/hooks/useAccountsMutations.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useAccountsMutations.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/hooks/useAccountsMutations.ts -> packages/shared/src/types/trusted-app.ts`
- `packages/shared/src/hooks/useAccountsMutations.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/useAccountsMutations.ts -> packages/shared/src/utils/active-selection.ts`
- `packages/shared/src/hooks/useAccountsMutations.ts -> packages/shared/src/utils/stored-clash.ts`
- `packages/shared/src/hooks/useAccountsNetworkPreferences.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/hooks/useAccountsNetworkPreferences.ts -> packages/shared/src/types/trusted-app.ts`
- `packages/shared/src/hooks/useAccountsSecurity.ts -> packages/shared/src/crypto/encryption.ts`
- `packages/shared/src/hooks/useAccountsSecurity.ts -> packages/shared/src/crypto/password.ts`
- `packages/shared/src/hooks/useAccountsSecurity.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useAccountsSecurity.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/useAccountsSecurity.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useAccountsSecurity.ts -> packages/shared/src/utils/legacy-migration.ts`
- `packages/shared/src/hooks/useAccountsSecurity.ts -> packages/shared/src/utils/unlock-throttle.ts`
- `packages/shared/src/hooks/useAccountsSecurityHelpers.ts -> packages/shared/src/crypto/encryption.ts`
- `packages/shared/src/hooks/useAccountsSecurityHelpers.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/useAccountsSelection.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useAccountsSelection.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useAccountsSelection.ts -> packages/shared/src/utils/active-selection.ts`
- `packages/shared/src/hooks/useAddressBookForm.ts -> packages/shared/src/types/address.ts`
- `packages/shared/src/hooks/useAddressBookForm.ts -> packages/shared/src/types/ui/settings-panels.ts`
- `packages/shared/src/hooks/useAddressBookForm.ts -> packages/shared/src/types/validation.ts`
- `packages/shared/src/hooks/useAddressBookNetworkAdapter.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/hooks/useAddressBookNetworkAdapter.ts -> packages/shared/src/types/address.ts`
- `packages/shared/src/hooks/useAddressBookPanel.ts -> packages/shared/src/types/address.ts`
- `packages/shared/src/hooks/useAddressBookPanel.ts -> packages/shared/src/types/settings.ts`
- `packages/shared/src/hooks/useAddressBookPanel.ts -> packages/shared/src/types/ui/settings-panels.ts`
- `packages/shared/src/hooks/useAddressValidation.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useAddressValidation.ts -> packages/shared/src/types/validation.ts`
- `packages/shared/src/hooks/useAddressValidation.ts -> packages/shared/src/utils/validation.ts`
- `packages/shared/src/hooks/useAddressbook.ts -> packages/shared/src/types/address.ts`
- `packages/shared/src/hooks/useAmountShortcuts.ts -> packages/shared/src/types/ui/chip.ts`
- `packages/shared/src/hooks/useAmountShortcuts.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/hooks/useAvailableNetworks.ts -> packages/shared/src/api/services/network.ts`
- `packages/shared/src/hooks/useAvailableNetworks.ts -> packages/shared/src/blockchain/bitcoin/networks.ts`
- `packages/shared/src/hooks/useAvailableNetworks.ts -> packages/shared/src/blockchain/ethereum/networks.ts`
- `packages/shared/src/hooks/useAvailableNetworks.ts -> packages/shared/src/blockchain/network-configs.ts`
- `packages/shared/src/hooks/useAvailableNetworks.ts -> packages/shared/src/blockchain/solana/networks.ts`
- `packages/shared/src/hooks/useAvailableNetworks.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useAvailableNetworks.ts -> packages/shared/src/utils/network.ts`
- `packages/shared/src/hooks/useAvatarNfts.ts -> packages/shared/src/query/keys.ts`
- `packages/shared/src/hooks/useAvatarNfts.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useAvatarNfts.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/hooks/useAvatarNfts.ts -> packages/shared/src/types/ui/avatar-picker.ts`
- `packages/shared/src/hooks/useAvatarNfts.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useBackupPanelLogic.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useBackupPanelLogic.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/useBalance.ts -> packages/shared/src/blockchain/bitcoin/index.ts`
- `packages/shared/src/hooks/useBalance.ts -> packages/shared/src/blockchain/ethereum/index.ts`
- `packages/shared/src/hooks/useBalance.ts -> packages/shared/src/blockchain/solana/index.ts`
- `packages/shared/src/hooks/useBalance.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/hooks/useBalance.ts -> packages/shared/src/query/keys.ts`
- `packages/shared/src/hooks/useBalance.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useBalance.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useBalance.ts -> packages/shared/src/utils/balance.ts`
- `packages/shared/src/hooks/useBalance.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/hooks/useBalance.ts -> packages/shared/src/utils/network.ts`
- `packages/shared/src/hooks/useChangePassword.ts -> packages/shared/src/crypto/password.ts`
- `packages/shared/src/hooks/useChangePassword.ts -> packages/shared/src/utils/unlock-throttle.ts`
- `packages/shared/src/hooks/useCheckDerivables.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/hooks/useCheckDerivables.ts -> packages/shared/src/types/ui/derived-accounts-sheet.ts`
- `packages/shared/src/hooks/useCoinMarketData.ts -> packages/shared/src/api/services/index.ts`
- `packages/shared/src/hooks/useCoinMarketData.ts -> packages/shared/src/query/keys.ts`
- `packages/shared/src/hooks/useCoinMarketData.ts -> packages/shared/src/types/price.ts`
- `packages/shared/src/hooks/useCoinMarketData.ts -> packages/shared/src/utils/network.ts`
- `packages/shared/src/hooks/useCopyFeedback.ts -> packages/shared/src/theme/durations.ts`
- `packages/shared/src/hooks/useDAppMetadata.ts -> packages/shared/src/analytics/client.ts`
- `packages/shared/src/hooks/useDAppMetadata.ts -> packages/shared/src/api/services/index.ts`
- `packages/shared/src/hooks/useDAppMetadata.ts -> packages/shared/src/query/keys.ts`
- `packages/shared/src/hooks/useDAppMetadata.ts -> packages/shared/src/types/trusted-app.ts`
- `packages/shared/src/hooks/useDataAttribution.ts -> packages/shared/src/api/services/network.ts`
- `packages/shared/src/hooks/useDataAttribution.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useDeferredFeeEstimate.ts -> packages/shared/src/theme/durations.ts`
- `packages/shared/src/hooks/useDerivedAccountsScan.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/hooks/useDerivedAccountsScan.ts -> packages/shared/src/factories/account-factory.ts`
- `packages/shared/src/hooks/useDerivedAccountsScan.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useDerivedAccountsScan.ts -> packages/shared/src/types/ui/derived-accounts-sheet.ts`
- `packages/shared/src/hooks/useDerivedAccountsScan.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/useDerivedAccountsScan.ts -> packages/shared/src/utils/derived-accounts.ts`
- `packages/shared/src/hooks/useDerivedAccountsScan.ts -> packages/shared/src/utils/network.ts`
- `packages/shared/src/hooks/useDerivedFindRows.ts -> packages/shared/src/types/ui/derived-accounts-sheet.ts`
- `packages/shared/src/hooks/useDeveloperModeToggles.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/hooks/useDeveloperModeToggles.ts -> packages/shared/src/contexts/DeveloperModeContext.tsx`
- `packages/shared/src/hooks/useDeveloperModeToggles.ts -> packages/shared/src/types/ui/settings-panels.ts`
- `packages/shared/src/hooks/useEnsureMirrorNetworks.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/hooks/useEnsureMirrorNetworks.ts -> packages/shared/src/utils/derived-accounts.ts`
- `packages/shared/src/hooks/useEnsureMirrorNetworks.ts -> packages/shared/src/utils/network.ts`
- `packages/shared/src/hooks/useExplorerLink.ts -> packages/shared/src/config/explorers.ts`
- `packages/shared/src/hooks/useFiatLine.ts -> packages/shared/src/contexts/CurrencyContext.tsx`
- `packages/shared/src/hooks/useHomePowerups.ts -> packages/shared/src/powerups/catalog.ts`
- `packages/shared/src/hooks/useHomePowerups.ts -> packages/shared/src/powerups/registry.ts`
- `packages/shared/src/hooks/useHomePowerups.ts -> packages/shared/src/types/ui/index.ts`
- `packages/shared/src/hooks/useHomePowerups.ts -> packages/shared/src/utils/powerup-switches.ts`
- `packages/shared/src/hooks/useHomeShell.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/hooks/useHomeShell.ts -> packages/shared/src/powerups/registry.ts`
- `packages/shared/src/hooks/useHomeShell.ts -> packages/shared/src/theme/colors.ts`
- `packages/shared/src/hooks/useHomeShell.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useHomeShell.ts -> packages/shared/src/types/price.ts`
- `packages/shared/src/hooks/useHomeShell.ts -> packages/shared/src/types/ui.ts`
- `packages/shared/src/hooks/useHomeShell.ts -> packages/shared/src/types/ui/balance-card.ts`
- `packages/shared/src/hooks/useImportPrivateKey.ts -> packages/shared/src/crypto/private-key.ts`
- `packages/shared/src/hooks/useImportPrivateKey.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useImportPrivateKey.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useImportWatchOnly.ts -> packages/shared/src/crypto/public-key.ts`
- `packages/shared/src/hooks/useImportWatchOnly.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useImportWatchOnly.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useInactivityTimeout.ts -> packages/shared/src/storage/stash.ts`
- `packages/shared/src/hooks/useInactivityTimeout.ts -> packages/shared/src/utils/platform.ts`
- `packages/shared/src/hooks/useInstalledPowerups.ts -> packages/shared/src/utils/persisted-store.ts`
- `packages/shared/src/hooks/useMultiChainTokens.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/hooks/useMultiChainTokens.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useMultiChainTokens.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useMultiChainTokens.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/hooks/useMultiChainTokens.ts -> packages/shared/src/utils/network.ts`
- `packages/shared/src/hooks/useNetworkPowerups.ts -> packages/shared/src/api/services/powerups.ts`
- `packages/shared/src/hooks/useNetworkPowerups.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/hooks/useNetworkPowerups.ts -> packages/shared/src/utils/powerup-switches.ts`
- `packages/shared/src/hooks/useNftBurn.ts -> packages/shared/src/blockchain/solana/confirm.ts`
- `packages/shared/src/hooks/useNftBurn.ts -> packages/shared/src/blockchain/solana/solana-account.ts`
- `packages/shared/src/hooks/useNftBurn.ts -> packages/shared/src/contexts/PendingTransactionsContext.tsx`
- `packages/shared/src/hooks/useNftBurn.ts -> packages/shared/src/core/prepared-transactions.ts`
- `packages/shared/src/hooks/useNftBurn.ts -> packages/shared/src/query/invalidation.ts`
- `packages/shared/src/hooks/useNftBurn.ts -> packages/shared/src/utils/transaction-errors.ts`
- `packages/shared/src/hooks/useNftFlowState.ts -> packages/shared/src/api/services/nft-burn.ts`
- `packages/shared/src/hooks/useNftFlowState.ts -> packages/shared/src/blockchain/solana/solana-account.ts`
- `packages/shared/src/hooks/useNftFlowState.ts -> packages/shared/src/config/explorers.ts`
- `packages/shared/src/hooks/useNftFlowState.ts -> packages/shared/src/contexts/PhraseBackupContext.tsx`
- `packages/shared/src/hooks/useNftFlowState.ts -> packages/shared/src/query/invalidation.ts`
- `packages/shared/src/hooks/useNftFlowState.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useNftFlowState.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/hooks/useNftFlowState.ts -> packages/shared/src/utils/transaction-errors.ts`
- `packages/shared/src/hooks/useNftTransfer.ts -> packages/shared/src/api/services/nft-transfer.ts`
- `packages/shared/src/hooks/useNftTransfer.ts -> packages/shared/src/blockchain/solana/confirm.ts`
- `packages/shared/src/hooks/useNftTransfer.ts -> packages/shared/src/blockchain/solana/index.ts`
- `packages/shared/src/hooks/useNftTransfer.ts -> packages/shared/src/contexts/PendingTransactionsContext.tsx`
- `packages/shared/src/hooks/useNftTransfer.ts -> packages/shared/src/core/prepared-transactions.ts`
- `packages/shared/src/hooks/useNftTransfer.ts -> packages/shared/src/query/invalidation.ts`
- `packages/shared/src/hooks/useNftTransfer.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useNftTransfer.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/hooks/useNftTransfer.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useNftTransfer.ts -> packages/shared/src/utils/transaction-errors.ts`
- `packages/shared/src/hooks/useNftsGrid.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/hooks/useNftsGrid.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useNftsGrid.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/hooks/useNftsGrid.ts -> packages/shared/src/utils/nft.ts`
- `packages/shared/src/hooks/usePasswordConfirm.ts -> packages/shared/src/utils/unlock-throttle.ts`
- `packages/shared/src/hooks/usePendingActivity.ts -> packages/shared/src/contexts/PendingTransactionsContext.tsx`
- `packages/shared/src/hooks/usePendingActivity.ts -> packages/shared/src/types/ui/pending-activity-banner.ts`
- `packages/shared/src/hooks/usePhraseBackupSheet.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/hooks/usePhraseBackupSheet.ts -> packages/shared/src/contexts/PhraseBackupContext.tsx`
- `packages/shared/src/hooks/usePhraseBackupSheet.ts -> packages/shared/src/types/ui/phrase-backup-sheet.ts`
- `packages/shared/src/hooks/usePhraseBackupSheet.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/usePhraseBackupSheet.ts -> packages/shared/src/utils/phrase-quiz.ts`
- `packages/shared/src/hooks/usePowerupState.ts -> packages/shared/src/utils/persisted-store.ts`
- `packages/shared/src/hooks/usePrefetchBalances.ts -> packages/shared/src/query/keys.ts`
- `packages/shared/src/hooks/usePrefetchBalances.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/usePrefetchBalances.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useRecipientOptions.ts -> packages/shared/src/types/transaction.ts`
- `packages/shared/src/hooks/useRecipientOptions.ts -> packages/shared/src/types/ui/send-sheet.ts`
- `packages/shared/src/hooks/useRecipientOptions.ts -> packages/shared/src/utils/recipient-options.ts`
- `packages/shared/src/hooks/useRecipientWarning.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useRecipientWarning.ts -> packages/shared/src/utils/validation.ts`
- `packages/shared/src/hooks/useRecoveryPhraseEntry.ts -> packages/shared/src/crypto/mnemonic.ts`
- `packages/shared/src/hooks/useRecoveryPhraseEntry.ts -> packages/shared/src/utils/seed-phrase.ts`
- `packages/shared/src/hooks/useSecretCopied.ts -> packages/shared/src/utils/secret-clipboard.ts`
- `packages/shared/src/hooks/useSeedPhraseEntryLogic.ts -> packages/shared/src/utils/seed-phrase.ts`
- `packages/shared/src/hooks/useSendCommitState.ts -> packages/shared/src/utils/send-failure-report.ts`
- `packages/shared/src/hooks/useSendContacts.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/hooks/useSendContacts.ts -> packages/shared/src/types/ui/send-sheet.ts`
- `packages/shared/src/hooks/useSendFlowState.ts -> packages/shared/src/blockchain/solana/transfer-request.ts`
- `packages/shared/src/hooks/useSendFlowState.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/hooks/useSendFlowState.ts -> packages/shared/src/contexts/PhraseBackupContext.tsx`
- `packages/shared/src/hooks/useSendFlowState.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useSendFlowState.ts -> packages/shared/src/types/ui/send-sheet.ts`
- `packages/shared/src/hooks/useSendFlowState.ts -> packages/shared/src/utils/balance.ts`
- `packages/shared/src/hooks/useSendFlowState.ts -> packages/shared/src/utils/decimals.ts`
- `packages/shared/src/hooks/useSendTransaction.ts -> packages/shared/src/blockchain/solana/confirm.ts`
- `packages/shared/src/hooks/useSendTransaction.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/hooks/useSendTransaction.ts -> packages/shared/src/contexts/PendingTransactionsContext.tsx`
- `packages/shared/src/hooks/useSendTransaction.ts -> packages/shared/src/query/invalidation.ts`
- `packages/shared/src/hooks/useSendTransaction.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useSendTransaction.ts -> packages/shared/src/types/send.ts`
- `packages/shared/src/hooks/useSendTransaction.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useSendTransaction.ts -> packages/shared/src/utils/transaction-errors.ts`
- `packages/shared/src/hooks/useSettingsPanelData.ts -> packages/shared/src/settings/items.ts`
- `packages/shared/src/hooks/useSettingsPanelData.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useSettingsPanelData.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useSettingsPanelData.ts -> packages/shared/src/types/settings.ts`
- `packages/shared/src/hooks/useSettingsPanelStack.ts -> packages/shared/src/types/settings.ts`
- `packages/shared/src/hooks/useSetupPasswordForm.ts -> packages/shared/src/crypto/password.ts`
- `packages/shared/src/hooks/useSetupPasswordForm.ts -> packages/shared/src/theme/durations.ts`
- `packages/shared/src/hooks/useSetupPasswordForm.ts -> packages/shared/src/utils/unlock-throttle.ts`
- `packages/shared/src/hooks/useSolanaNfts.ts -> packages/shared/src/api/services/solana-nft.ts`
- `packages/shared/src/hooks/useSolanaNfts.ts -> packages/shared/src/query/invalidation.ts`
- `packages/shared/src/hooks/useSolanaNfts.ts -> packages/shared/src/query/keys.ts`
- `packages/shared/src/hooks/useSolanaNfts.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useSolanaNfts.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/blockchain/solana/confirm.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/blockchain/solana/simulation-types.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/blockchain/solana/solana-account.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/blockchain/solana/transaction-request-checks.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/blockchain/solana/transaction-request.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/core/confirmation/received.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/core/confirmation/types.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/types/dapp-approval.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/types/ui/solana-pay-request-sheet.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/utils/dapp-approval.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/utils/dapp-transaction-display.ts`
- `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts -> packages/shared/src/utils/formatting.ts`
- `packages/shared/src/hooks/useSolanaTransactionApproval.ts -> packages/shared/src/blockchain/solana/index.ts`
- `packages/shared/src/hooks/useSolanaTransactionApproval.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useSolanaTransactionApproval.ts -> packages/shared/src/types/dapp-approval.ts`
- `packages/shared/src/hooks/useSolanaTransactionApproval.ts -> packages/shared/src/types/ui/dapp-approval.ts`
- `packages/shared/src/hooks/useSolanaTransactionApproval.ts -> packages/shared/src/utils/dapp-approval.ts`
- `packages/shared/src/hooks/useSolanaTransactionApproval.ts -> packages/shared/src/utils/formatting.ts`
- `packages/shared/src/hooks/useStaking.ts -> packages/shared/src/api/services/staking.ts`
- `packages/shared/src/hooks/useStaking.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/hooks/useStaking.ts -> packages/shared/src/query/keys.ts`
- `packages/shared/src/hooks/useStaking.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useStaking.ts -> packages/shared/src/types/ui.ts`
- `packages/shared/src/hooks/useStaking.ts -> packages/shared/src/types/ui/stake-accounts.ts`
- `packages/shared/src/hooks/useStaking.ts -> packages/shared/src/utils/staking.ts`
- `packages/shared/src/hooks/useTokenCatalog.ts -> packages/shared/src/api/services/index.ts`
- `packages/shared/src/hooks/useTokenCatalog.ts -> packages/shared/src/query/keys.ts`
- `packages/shared/src/hooks/useTokenCatalog.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useTokenCatalog.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/hooks/useTokenListPreference.ts -> packages/shared/src/contexts/CurrencyContext.tsx`
- `packages/shared/src/hooks/useTokenListPreference.ts -> packages/shared/src/contexts/DeveloperModeContext.tsx`
- `packages/shared/src/hooks/useTokenListPreference.ts -> packages/shared/src/types/ui.ts`
- `packages/shared/src/hooks/useTokenListPreference.ts -> packages/shared/src/utils/currency-formatting.ts`
- `packages/shared/src/hooks/useTokenListPreference.ts -> packages/shared/src/utils/token-list-fold.ts`
- `packages/shared/src/hooks/useTokenSearch.ts -> packages/shared/src/utils/tokens.ts`
- `packages/shared/src/hooks/useTokenSelectList.ts -> packages/shared/src/contexts/DeveloperModeContext.tsx`
- `packages/shared/src/hooks/useTokenSelectList.ts -> packages/shared/src/types/ui/send-sheet.ts`
- `packages/shared/src/hooks/useTokenSelectList.ts -> packages/shared/src/utils/formatting.ts`
- `packages/shared/src/hooks/useTotalNote.ts -> packages/shared/src/contexts/CurrencyContext.tsx`
- `packages/shared/src/hooks/useTransactionDetailDerived.ts -> packages/shared/src/types/transaction.ts`
- `packages/shared/src/hooks/useTransactionItemDerived.ts -> packages/shared/src/types/transaction.ts`
- `packages/shared/src/hooks/useTransactionItemDerived.ts -> packages/shared/src/utils/transaction-display.ts`
- `packages/shared/src/hooks/useTransactions.ts -> packages/shared/src/query/keys.ts`
- `packages/shared/src/hooks/useTransactions.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useTransactions.ts -> packages/shared/src/types/transaction.ts`
- `packages/shared/src/hooks/useTransactions.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/hooks/useTransactions.ts -> packages/shared/src/utils/transactions.ts`
- `packages/shared/src/hooks/useUnlockThrottle.ts -> packages/shared/src/utils/unlock-throttle.ts`
- `packages/shared/src/hooks/useUserConfig.ts -> packages/shared/src/config/explorers.ts`
- `packages/shared/src/hooks/useUserConfig.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useUserConfig.ts -> packages/shared/src/utils/network.ts`
- `packages/shared/src/hooks/useUserConfig.ts -> packages/shared/src/utils/token-list-fold.ts`
- `packages/shared/src/hooks/useWaitGate.ts -> packages/shared/src/theme/durations.ts`
- `packages/shared/src/hooks/useWalletTotals.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/hooks/useWalletTotals.ts -> packages/shared/src/query/keys.ts`
- `packages/shared/src/hooks/useWalletTotals.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useWalletTotals.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useWalletTotals.ts -> packages/shared/src/utils/staking.ts`
- `packages/shared/src/hooks/useWalletsScreen.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/hooks/useWalletsScreen.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/hooks/useWalletsScreen.ts -> packages/shared/src/utils/account-secret.ts`
- `packages/shared/src/hooks/useWalletsScreen.ts -> packages/shared/src/utils/wallet-cards.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/bar-chart.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/block-list.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/button.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/card.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/facts-card.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/icon-bubble.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/list-row.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/pill.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/powerup-icon.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/price-chart.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/progress-bar.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/section-label.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/skeleton.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/stat-tile.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/state-block.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/token-list.ts`
- `packages/shared/src/kit/create-block-list.tsx -> packages/shared/src/types/ui/token-logo.ts`
- `packages/shared/src/kit/create-network-choice-screen.tsx -> packages/shared/src/hooks/useUserConfig.ts`
- `packages/shared/src/kit/create-network-choice-screen.tsx -> packages/shared/src/types/ui/onboarding-layout.ts`
- `packages/shared/src/kit/create-network-choice-screen.tsx -> packages/shared/src/types/ui/screen-header.ts`
- `packages/shared/src/kit/create-network-choice-screen.tsx -> packages/shared/src/types/ui/settings-panels.ts`
- `packages/shared/src/kit/create-requester-row.tsx -> packages/shared/src/types/ui/icon-bubble.ts`
- `packages/shared/src/kit/create-requester-row.tsx -> packages/shared/src/types/ui/list-row.ts`
- `packages/shared/src/kit/create-requester-row.tsx -> packages/shared/src/types/ui/transaction-confirmation.ts`
- `packages/shared/src/kit/create-token-list-fold-row.tsx -> packages/shared/src/hooks/useTokenListPreference.ts`
- `packages/shared/src/kit/create-token-list-fold-row.tsx -> packages/shared/src/types/ui/list-row.ts`
- `packages/shared/src/kit/create-token-list-fold-row.tsx -> packages/shared/src/types/ui/token-list.ts`
- `packages/shared/src/kit/create-token-list-panel.tsx -> packages/shared/src/contexts/DeveloperModeContext.tsx`
- `packages/shared/src/kit/create-token-list-panel.tsx -> packages/shared/src/hooks/useTokenListPreference.ts`
- `packages/shared/src/kit/create-token-list-panel.tsx -> packages/shared/src/types/ui/section-label.ts`
- `packages/shared/src/kit/create-token-list-panel.tsx -> packages/shared/src/types/ui/settings-panels.ts`
- `packages/shared/src/motion/crest.ts -> packages/shared/src/theme/semantic.ts`
- `packages/shared/src/motion/screen-slide.ts -> packages/shared/src/theme/durations.ts`
- `packages/shared/src/motion/sink-float.ts -> packages/shared/src/theme/durations.ts`
- `packages/shared/src/motion/useFocusModePhase.ts -> packages/shared/src/theme/durations.ts`
- `packages/shared/src/motion/useSettledSubTab.ts -> packages/shared/src/theme/durations.ts`
- `packages/shared/src/motion/wavefront.ts -> packages/shared/src/theme/durations.ts`
- `packages/shared/src/motion/wavefront.ts -> packages/shared/src/theme/spacing.ts`
- `packages/shared/src/powerups/backend/api.ts -> packages/shared/src/api/client.ts`
- `packages/shared/src/powerups/backend/errors.ts -> packages/shared/src/api/client.ts`
- `packages/shared/src/powerups/backend/proposal.ts -> packages/shared/src/core/confirmation/types.ts`
- `packages/shared/src/powerups/backend/proposal.ts -> packages/shared/src/core/verify/index.ts`
- `packages/shared/src/powerups/backend/proposal.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/powerups/catalog.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/powerups/catalog.ts -> packages/shared/src/types/ui/index.ts`
- `packages/shared/src/powerups/index.off.ts -> packages/shared/src/types/ui/index.ts`
- `packages/shared/src/powerups/manifest.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/powerups/manifest.ts -> packages/shared/src/types/ui/powerup-icon.ts`
- `packages/shared/src/powerups/manifest.ts -> packages/shared/src/utils/powerup-switches.ts`
- `packages/shared/src/powerups/memo/manifest.ts -> packages/shared/src/core/verify/index.ts`
- `packages/shared/src/powerups/memo/useMemoScreenLogic.ts -> packages/shared/src/blockchain/solana/confirm.ts`
- `packages/shared/src/powerups/memo/useMemoScreenLogic.ts -> packages/shared/src/core/confirmation/SignatureRequestContext.tsx`
- `packages/shared/src/powerups/memo/useMemoScreenLogic.ts -> packages/shared/src/core/confirmation/types.ts`
- `packages/shared/src/powerups/memo/useMemoScreenLogic.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/powerups/payments/requests.ts -> packages/shared/src/blockchain/solana/transfer-request-settlement.ts`
- `packages/shared/src/powerups/payments/requests.ts -> packages/shared/src/blockchain/solana/transfer-request.ts`
- `packages/shared/src/powerups/payments/types.ts -> packages/shared/src/blockchain/solana/transfer-request-settlement.ts`
- `packages/shared/src/powerups/payments/types.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/blockchain/solana/known-mints.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/blockchain/solana/networks.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/blockchain/solana/transfer-request-settlement.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/hooks/useBalance.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/hooks/useCopyFeedback.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/hooks/useFiatLine.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/hooks/usePowerupState.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/theme/spacing.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/types/ui/index.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/types/ui/payments-screen.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/utils/account.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/utils/address.ts`
- `packages/shared/src/powerups/payments/usePaymentsScreenLogic.ts -> packages/shared/src/utils/clipboard.ts`
- `packages/shared/src/powerups/skr/skr-blocks.ts -> packages/shared/src/types/ui/block-list.ts`
- `packages/shared/src/powerups/skr/skr-blocks.ts -> packages/shared/src/types/ui/pill.ts`
- `packages/shared/src/powerups/skr/skr-blocks.ts -> packages/shared/src/types/ui/price-chart.ts`
- `packages/shared/src/powerups/skr/skr-blocks.ts -> packages/shared/src/utils/formatting.ts`
- `packages/shared/src/powerups/skr/skr-view.ts -> packages/shared/src/api/services/staking.ts`
- `packages/shared/src/powerups/skr/skr-view.ts -> packages/shared/src/utils/address.ts`
- `packages/shared/src/powerups/skr/skr-view.ts -> packages/shared/src/utils/formatting.ts`
- `packages/shared/src/powerups/skr/useSkrScreenLogic.ts -> packages/shared/src/contexts/CurrencyContext.tsx`
- `packages/shared/src/powerups/skr/useSkrScreenLogic.ts -> packages/shared/src/hooks/useCoinMarketData.ts`
- `packages/shared/src/powerups/skr/useSkrScreenLogic.ts -> packages/shared/src/hooks/useStaking.ts`
- `packages/shared/src/powerups/skr/useSkrScreenLogic.ts -> packages/shared/src/utils/formatting.ts`
- `packages/shared/src/powerups/skr/useSkrScreenLogic.ts -> packages/shared/src/utils/price-constants.ts`
- `packages/shared/src/powerups/swap/api.ts -> packages/shared/src/api/client.ts`
- `packages/shared/src/powerups/swap/expectation.ts -> packages/shared/src/core/verify/index.ts`
- `packages/shared/src/powerups/swap/manifest.ts -> packages/shared/src/core/verify/index.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/api/services/tokens.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/blockchain/solana/confirm.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/blockchain/solana/known-mints.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/blockchain/solana/networks.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/blockchain/solana/simulation-decode.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/blockchain/solana/simulation-rpc.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/contexts/AccountsContext.tsx`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/contexts/CurrencyContext.tsx`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/contexts/DeveloperModeContext.tsx`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/core/confirmation/SignatureRequestContext.tsx`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/core/confirmation/types.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/core/verify/index.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/hooks/useAmountShortcuts.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/hooks/useBalance.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/hooks/useFiatLine.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/hooks/useTokenCatalog.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/types/ui/send-sheet.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/utils/address.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/utils/balance.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/utils/formatting.ts`
- `packages/shared/src/powerups/swap/useSwapScreenLogic.ts -> packages/shared/src/utils/sol-fees.ts`
- `packages/shared/src/query/invalidation.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/query/keys.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/settings/items.ts -> packages/shared/src/types/currency.ts`
- `packages/shared/src/settings/items.ts -> packages/shared/src/types/settings.ts`
- `packages/shared/src/settings/registry.ts -> packages/shared/src/types/settings.ts`
- `packages/shared/src/storage/stash.ts -> packages/shared/src/crypto/encryption.ts`
- `packages/shared/src/types/account.ts -> packages/shared/src/config/explorers.ts`
- `packages/shared/src/types/address.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/types/blockchain.ts -> packages/shared/src/blockchain/bitcoin/index.ts`
- `packages/shared/src/types/blockchain.ts -> packages/shared/src/blockchain/ethereum/index.ts`
- `packages/shared/src/types/blockchain.ts -> packages/shared/src/blockchain/solana/index.ts`
- `packages/shared/src/types/blockchain.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/types/dapp-approval.ts -> packages/shared/src/blockchain/solana/sign-in.ts`
- `packages/shared/src/types/settings.ts -> packages/shared/src/theme/palette.ts`
- `packages/shared/src/types/token.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/types/ui/balance-card.ts -> packages/shared/src/theme/colors.ts`
- `packages/shared/src/types/ui/card.ts -> packages/shared/src/theme/semantic.ts`
- `packages/shared/src/types/ui/card.ts -> packages/shared/src/theme/spacing.ts`
- `packages/shared/src/types/ui/dapp-approval.ts -> packages/shared/src/blockchain/solana/simulation.ts`
- `packages/shared/src/types/ui/icon-bubble.ts -> packages/shared/src/theme/icon-bubble.ts`
- `packages/shared/src/types/ui/key-value-row.ts -> packages/shared/src/theme/semantic.ts`
- `packages/shared/src/types/ui/onboarding-layout.ts -> packages/shared/src/theme/onboarding-grid.ts`
- `packages/shared/src/types/ui/password-input.ts -> packages/shared/src/crypto/password.ts`
- `packages/shared/src/types/ui/payments-screen.ts -> packages/shared/src/config/explorers.ts`
- `packages/shared/src/types/ui/pending-activity-banner.ts -> packages/shared/src/blockchain/solana/signature-status.ts`
- `packages/shared/src/types/ui/pill.ts -> packages/shared/src/theme/semantic.ts`
- `packages/shared/src/types/ui/receipt-screen.ts -> packages/shared/src/core/confirmation/types.ts`
- `packages/shared/src/types/ui/receive-sheet.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/types/ui/send-sheet.ts -> packages/shared/src/blockchain/solana/transfer-request.ts`
- `packages/shared/src/types/ui/solana-pay-request-sheet.ts -> packages/shared/src/blockchain/solana/transaction-request.ts`
- `packages/shared/src/types/ui/stat-tile.ts -> packages/shared/src/theme/semantic.ts`
- `packages/shared/src/types/ui/stat-tile.ts -> packages/shared/src/theme/typography.ts`
- `packages/shared/src/types/ui/transaction-confirmation.ts -> packages/shared/src/core/confirmation/types.ts`
- `packages/shared/src/types/ui/transaction-history.ts -> packages/shared/src/config/explorers.ts`
- `packages/shared/src/utils/account-add-panel-copy.ts -> packages/shared/src/types/ui/account-add.ts`
- `packages/shared/src/utils/account-secret.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/api/services/bitcoin.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/api/services/ethereum.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/api/services/network.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/api/services/solana.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/blockchain/bitcoin/index.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/blockchain/ethereum/index.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/blockchain/network-configs.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/blockchain/solana/index.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/utils/account.ts -> packages/shared/src/types/settings.ts`
- `packages/shared/src/utils/active-selection.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/utils/active-selection.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/utils/address.ts -> packages/shared/src/types/ui/transaction-history.ts`
- `packages/shared/src/utils/appearance-options.ts -> packages/shared/src/types/settings.ts`
- `packages/shared/src/utils/balance-cues.ts -> packages/shared/src/types/ui/balance-card.ts`
- `packages/shared/src/utils/currency-formatting.ts -> packages/shared/src/types/currency.ts`
- `packages/shared/src/utils/dapp-approval.ts -> packages/shared/src/blockchain/network-configs.ts`
- `packages/shared/src/utils/dapp-approval.ts -> packages/shared/src/blockchain/solana/confirm.ts`
- `packages/shared/src/utils/dapp-approval.ts -> packages/shared/src/blockchain/solana/index.ts`
- `packages/shared/src/utils/dapp-approval.ts -> packages/shared/src/blockchain/solana/sign-in.ts`
- `packages/shared/src/utils/dapp-approval.ts -> packages/shared/src/blockchain/solana/signing.ts`
- `packages/shared/src/utils/dapp-approval.ts -> packages/shared/src/blockchain/solana/transaction-request-checks.ts`
- `packages/shared/src/utils/dapp-approval.ts -> packages/shared/src/types/dapp-approval.ts`
- `packages/shared/src/utils/dapp-transaction-display.ts -> packages/shared/src/blockchain/solana/simulation-types.ts`
- `packages/shared/src/utils/dapp-transaction-display.ts -> packages/shared/src/core/confirmation/types.ts`
- `packages/shared/src/utils/dapp-transaction-display.ts -> packages/shared/src/types/ui/dapp-approval.ts`
- `packages/shared/src/utils/derived-accounts.ts -> packages/shared/src/api/services/network.ts`
- `packages/shared/src/utils/derived-accounts.ts -> packages/shared/src/blockchain/bitcoin/index.ts`
- `packages/shared/src/utils/derived-accounts.ts -> packages/shared/src/blockchain/ethereum/index.ts`
- `packages/shared/src/utils/derived-accounts.ts -> packages/shared/src/blockchain/network-configs.ts`
- `packages/shared/src/utils/derived-accounts.ts -> packages/shared/src/blockchain/solana/index.ts`
- `packages/shared/src/utils/derived-accounts.ts -> packages/shared/src/factories/account-factory.ts`
- `packages/shared/src/utils/derived-accounts.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/utils/derived-accounts.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/utils/formatting.ts -> packages/shared/src/types/ui.ts`
- `packages/shared/src/utils/index.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/utils/legacy-migration.ts -> packages/shared/src/blockchain/bitcoin/index.ts`
- `packages/shared/src/utils/legacy-migration.ts -> packages/shared/src/blockchain/ethereum/index.ts`
- `packages/shared/src/utils/legacy-migration.ts -> packages/shared/src/blockchain/solana/index.ts`
- `packages/shared/src/utils/legacy-migration.ts -> packages/shared/src/crypto/encryption.ts`
- `packages/shared/src/utils/legacy-migration.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/utils/legacy-migration.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/utils/legacy-migration.ts -> packages/shared/src/types/token.ts`
- `packages/shared/src/utils/legacy-migration.ts -> packages/shared/src/types/trusted-app.ts`
- `packages/shared/src/utils/mwa-sign.ts -> packages/shared/src/blockchain/solana/sign-in.ts`
- `packages/shared/src/utils/mwa-sign.ts -> packages/shared/src/blockchain/solana/solana-account.ts`
- `packages/shared/src/utils/mwa.ts -> packages/shared/src/types/dapp-approval.ts`
- `packages/shared/src/utils/mwa.ts -> packages/shared/src/types/trusted-app.ts`
- `packages/shared/src/utils/network.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/utils/network.ts -> packages/shared/src/theme/colors.ts`
- `packages/shared/src/utils/network.ts -> packages/shared/src/types/ui/balance-card.ts`
- `packages/shared/src/utils/nft.ts -> packages/shared/src/types/nft.ts`
- `packages/shared/src/utils/powerup-badge-tier.ts -> packages/shared/src/theme/semantic.ts`
- `packages/shared/src/utils/powerup-badge-tier.ts -> packages/shared/src/types/ui/powerup-badge.ts`
- `packages/shared/src/utils/powerup-facts.ts -> packages/shared/src/types/ui/index.ts`
- `packages/shared/src/utils/powerup-switches.ts -> packages/shared/src/types/blockchain.ts`
- `packages/shared/src/utils/price-constants.ts -> packages/shared/src/theme/colors.ts`
- `packages/shared/src/utils/price-constants.ts -> packages/shared/src/types/price.ts`
- `packages/shared/src/utils/price-constants.ts -> packages/shared/src/types/ui.ts`
- `packages/shared/src/utils/price-constants.ts -> packages/shared/src/types/ui/token-market-data.ts`
- `packages/shared/src/utils/recipient-options.ts -> packages/shared/src/types/transaction.ts`
- `packages/shared/src/utils/recipient-options.ts -> packages/shared/src/types/ui/send-sheet.ts`
- `packages/shared/src/utils/scan-payload.ts -> packages/shared/src/blockchain/bitcoin/bitcoin-account.ts`
- `packages/shared/src/utils/scan-payload.ts -> packages/shared/src/blockchain/ethereum/ethereum-account.ts`
- `packages/shared/src/utils/scan-payload.ts -> packages/shared/src/blockchain/solana/transaction-request.ts`
- `packages/shared/src/utils/scan-payload.ts -> packages/shared/src/blockchain/solana/transfer-request.ts`
- `packages/shared/src/utils/scan-payload.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/utils/secret-clipboard.ts -> packages/shared/src/storage/storage.ts`
- `packages/shared/src/utils/secret-clipboard.ts -> packages/shared/src/storage/types.ts`
- `packages/shared/src/utils/seed-phrase.ts -> packages/shared/src/crypto/mnemonic.ts`
- `packages/shared/src/utils/send-receipt-rows.ts -> packages/shared/src/types/ui/key-value-row.ts`
- `packages/shared/src/utils/send-request-review.ts -> packages/shared/src/types/ui/send-sheet.ts`
- `packages/shared/src/utils/staking-blocks.ts -> packages/shared/src/types/ui.ts`
- `packages/shared/src/utils/staking-blocks.ts -> packages/shared/src/types/ui/block-list.ts`
- `packages/shared/src/utils/staking-blocks.ts -> packages/shared/src/types/ui/stake-accounts.ts`
- `packages/shared/src/utils/staking.ts -> packages/shared/src/api/services/staking.ts`
- `packages/shared/src/utils/staking.ts -> packages/shared/src/types/ui.ts`
- `packages/shared/src/utils/staking.ts -> packages/shared/src/types/ui/stake-accounts.ts`
- `packages/shared/src/utils/stored-clash.ts -> packages/shared/src/blockchain/solana/factory.ts`
- `packages/shared/src/utils/stored-clash.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/utils/stored-clash.ts -> packages/shared/src/crypto/mnemonic.ts`
- `packages/shared/src/utils/stored-clash.ts -> packages/shared/src/types/account.ts`
- `packages/shared/src/utils/token-list-fold.ts -> packages/shared/src/types/ui.ts`
- `packages/shared/src/utils/tokens.ts -> packages/shared/src/api/services/ethereum.ts`
- `packages/shared/src/utils/transaction-display.ts -> packages/shared/src/theme/brand.ts`
- `packages/shared/src/utils/transaction-display.ts -> packages/shared/src/theme/semantic.ts`
- `packages/shared/src/utils/transaction-display.ts -> packages/shared/src/types/transaction.ts`
- `packages/shared/src/utils/transactions.ts -> packages/shared/src/config/blockchains.ts`
- `packages/shared/src/utils/transactions.ts -> packages/shared/src/types/transaction.ts`
- `packages/shared/src/utils/validation.ts -> packages/shared/src/types/validation.ts`
