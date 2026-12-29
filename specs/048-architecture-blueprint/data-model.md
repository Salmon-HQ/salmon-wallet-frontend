# Data model: Architecture blueprint in the wallet frontend

Three things, as on the backend: the blueprint (input, written by a person or an agent), the generated page (output, written only by the generator), and the findings the check prints. The format is the backend's version 1 (`../salmon-wallet-backend/architecture.yaml`, its spec 024 data model); this file states only what the frontend adds and the full blueprint the feature commits, story by story.

## Blueprint: `architecture.yaml` (repository root)

```text
version: 1
files:    roots[], extensions[], skip: { folders[], endings[] }
resolve:  packages: { <name>: [folder, ...] }, aliases: [{ prefix, in, to }]       (new, optional)
areas:    <name>: { path, purpose, filesOnly? }                                    (filesOnly new: the area holds only the files directly in its folder)
outside:  - { path, reason }
rules:    - id, kind, label, statement, fix, exceptionsNote, exceptions[], allowed?[{ entry, why }]
            kind imports: flow?, bans?, entries?, within?, valuesFree?, trace?       (entries, within, valuesFree, trace new)
            kind text:    match[pattern], unless?[pattern], within?, except?          (within, except new)
            kind names:   endings?, every?, free?, styles?, unless?[pattern]          (styles, unless new; endings now optional)
            kind custom:  finder, areas?, skip?[{ entry, why }]                       (areas, skip new)
pattern:  { pattern, matches, doesNotMatch }
```

### Compatibility

Every field the backend reads keeps its meaning; every new field is optional, so `version` stays 1 (backend research R9). Unknown keys are still refused at every level. Two readings differ from the backend's, and neither changes the backend's answer on its own blueprint:

- **Coverage** (research R2): a folder directly under a root is covered by an area whose path equals it or sits inside it, or by an `outside` entry. An area that equals or holds a root covers nothing by itself. The backend has no such area.
- **A ban never judges an import inside its target**: a ban from `A` to `B` skips an import whose file is itself in `B`. The backend has no file in both a ban's source and target, so nothing changes there; here it lets `extension` ban `extension-entrypoints` while `popup/main.tsx` imports `popup/App.tsx`.

The `names` kind's `endings` becomes optional: a `names` rule has `endings`, `styles`, or both. The backend's script and tests for `endings`, `every` and `free` are ported unchanged, so one blueprint format reads the same in both repositories.

### Resolution (`resolve`)

How a module specifier becomes a repository file (research R1). It is read data, not a rule, and the page does not render it.

| Field             | Meaning                                                                                    | Value here                                                                                                                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages.<name>` | folders tried in order for `<name>` and `<name>/<rest>`                                    | `@salmon/shared: [packages/shared/src, packages/shared]`, `@salmon/ui: [packages/ui/src, packages/ui]`, `@salmon/assets: [packages/assets/src, packages/assets]`, `@salmon/mobile: [apps/mobile]`, `@salmon/extension: [apps/extension/src, apps/extension]` |
| `aliases[]`       | `{ prefix, in, to }`: a specifier starting with `prefix` in a file under `in` maps to `to` | `{ prefix: '@/', in: apps/mobile, to: apps/mobile }`, `{ prefix: '@/', in: apps/extension, to: apps/extension/src }`                                                                                                                                         |

The script keeps how a path is completed (the written path, then `.ts`, `.tsx`, `/index.ts`, `/index.tsx`; a written `.js` ending tried as `.ts`), because that is how TypeScript reads a path, not what a rule allows. Validation: each folder is a clean relative path and an existing folder; each `in` and `to` likewise; a prefix is a non-empty single line.

### New rule fields

| Kind    | Field        | Meaning                                                                                                                                                                                                 | Validation                                                   |
| ------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| imports | `entries`    | `<area>: [file, ...]`, paths relative to the area's folder. An import whose target is in the area, from a file outside it, must target one of the listed files.                                         | area exists; each file exists in scope under the area        |
| imports | `within`     | `[area, ...]`: only files in these areas are judged                                                                                                                                                     | areas exist                                                  |
| imports | `valuesFree` | `[area, ...]`, only with `entries`: a value import into these areas is not judged, a type-only one is                                                                                                   | each is a key of `entries`                                   |
| imports | `trace`      | `values`: judge each value name at the file that declares it, following re-exports; type-only names are skipped. Items read `<file> -> <declaring file>`.                                               | the one allowed value is `values`                            |
| text    | `within`     | judge only files in these areas                                                                                                                                                                         | areas exist; not together with `except` naming the same area |
| text    | `except`     | do not judge files in these areas                                                                                                                                                                       | areas exist                                                  |
| names   | `styles`     | `<area>: pattern`. The pattern tests the file's base name with its extension. A file is judged by the style of the deepest area that holds it and has a style. Items read `<file> -> <suggested name>`. | each a pattern with examples (backend R5); areas exist       |
| names   | `unless`     | `[pattern]`: base names the rule does not judge                                                                                                                                                         | patterns with examples                                       |
| custom  | `areas`      | areas the named finder reads                                                                                                                                                                            | areas exist                                                  |
| custom  | `skip`       | `[{ entry, why }]`: files the finder does not judge, each with its reason                                                                                                                               | each `entry` a file in scope, `why` one line                 |

`--grown-since` treats `valuesFree`, the custom `skip` entries and the names `unless` patterns as lists that take code out of a rule's reach, beside the backend's (FR-012).

### Finder per kind

| Kind    | Reads                                                                                                                                                                      | Item                                                                                                                                                 |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| imports | every statement of every file in scope (research R1), resolved to a file; `bans` derived from `flow` as on the backend, then the written ones; `entries` judged after bans | `<file> -> <target>`; with `trace: values`, `<file> -> <declaring file>`                                                                             |
| text    | the raw text of each file in scope, `within` and `except` applied                                                                                                          | `<file>`                                                                                                                                             |
| names   | each file's base name; `free` names and `unless` patterns skip it                                                                                                          | `endings`: `<file>`; `styles`: `<file> -> <suggested>`, the suggestion being the name in lower case with hyphens at each case change, extension kept |
| custom  | the named finder                                                                                                                                                           | per finder, below                                                                                                                                    |

| Custom finder      | Needs the type checker                                       | Reads                                                                                                                  | Item                                                                |
| ------------------ | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `powerupIds`       | yes (`--no-types` skips it and does not call its list stale) | ids from `manifest.ts` in each folder of its one area; judges every file in scope outside that area and outside `skip` | `<file> <id>`, printed with its lines, as today                     |
| `componentFolders` | no                                                           | each folder directly under its areas                                                                                   | `<folder>: <Folder>.tsx` or `<folder>: index.ts` (the missing file) |
| `twoWayPairs`      | no                                                           | the folder graph between its areas, every statement counted                                                            | `<area> <-> <area>`, names sorted                                   |

### Full blueprint

The file grows story by story; each block below is what its story adds. Comments follow the backend's file.

```yaml
# The repository's structural rules. pnpm check:architecture judges the code
# against this file, and docs/ARCHITECTURE-RULES.md is generated from it
# (pnpm generate:architecture). An exception list only shrinks: adding an
# entry needs the owner's agreement in the pull request, and so does adding
# an entry to a rule's `allowed` list or moving an exception there.
version: 1

files:
  roots:
    [
      apps/extension/src,
      apps/mobile/app,
      apps/mobile/hooks,
      apps/mobile/src,
      apps/mobile/utils,
      packages/assets/src,
      packages/shared/src,
      packages/ui/src,
    ]
  extensions: [.ts, .tsx]
  skip:
    folders: [__tests__, __mocks__, fixtures, test-utils, test, node_modules, dist, .output, .expo, .maestro, .playwright]
    endings: [.test.ts, .test.tsx, .spec.ts, .spec.tsx, .d.ts]

resolve:
  packages:
    '@salmon/shared': [packages/shared/src, packages/shared]
    '@salmon/ui': [packages/ui/src, packages/ui]
    '@salmon/assets': [packages/assets/src, packages/assets]
    '@salmon/mobile': [apps/mobile]
    '@salmon/extension': [apps/extension/src, apps/extension]
  aliases:
    - { prefix: '@/', in: apps/mobile, to: apps/mobile }
    - { prefix: '@/', in: apps/extension, to: apps/extension/src }

areas:
  shared: { path: packages/shared, purpose: logic both apps run; draws nothing }
  ui: { path: packages/ui, purpose: the extension's React DOM kit, one twin per mobile component }
  assets: { path: packages/assets, purpose: fonts and images both apps load }
  mobile: { path: apps/mobile, purpose: the Expo app }
  extension: { path: apps/extension/src, purpose: the browser extension }
  mobile-routes: { path: apps/mobile/app, purpose: Expo Router screens, one file per route }
  mobile-hooks: { path: apps/mobile/hooks, purpose: hooks only the mobile app needs }
  mobile-utils: { path: apps/mobile/utils, purpose: wrappers around device features, each with its native twin }
  mobile-src: { path: apps/mobile/src, purpose: mobile components, contexts and native integrations }
  mobile-components: { path: apps/mobile/src/components, purpose: the React Native kit, one folder per component }
  mobile-contexts: { path: apps/mobile/src/contexts, purpose: React contexts only the mobile app needs }
  ui-components: { path: packages/ui/src/components, purpose: the DOM kit, one folder per component }
  extension-pages: { path: apps/extension/src/pages, purpose: the extension's screens }
  extension-entrypoints: { path: apps/extension/src/entrypoints, purpose: the pages and scripts the browser starts }
  shared-analytics: { path: packages/shared/src/analytics, purpose: usage events and their transport }
  shared-api: { path: packages/shared/src/api, purpose: the backend client and its services }
  shared-blockchain: { path: packages/shared/src/blockchain, purpose: per-chain accounts, reads and signing }
  shared-config: { path: packages/shared/src/config, purpose: environment and network configuration }
  shared-contexts: { path: packages/shared/src/contexts, purpose: React contexts both apps mount }
  shared-core: { path: packages/shared/src/core, purpose: confirmation, signing, broadcast and verification, the wallet's doors }
  shared-crypto: { path: packages/shared/src/crypto, purpose: key material and vault encryption }
  shared-factories: { path: packages/shared/src/factories, purpose: building accounts from secrets }
  shared-hooks: { path: packages/shared/src/hooks, purpose: screen logic written once, with the account and actions passed in }
  shared-kit: { path: packages/shared/src/kit, purpose: factories that build a screen for either platform }
  shared-locales: { path: packages/shared/src/locales, purpose: English and Spanish copy }
  shared-motion: { path: packages/shared/src/motion, purpose: motion constants and timing both platforms read }
  shared-powerups: { path: packages/shared/src/powerups, purpose: the Powerups, reached only through their entry }
  shared-query: { path: packages/shared/src/query, purpose: the data-fetching cache client }
  shared-settings: { path: packages/shared/src/settings, purpose: the settings registry }
  shared-storage: { path: packages/shared/src/storage, purpose: persistence of the vault and the stash }
  shared-theme: { path: packages/shared/src/theme, purpose: the one source of design tokens }
  shared-types: { path: packages/shared/src/types, purpose: domain types and the twins' prop contracts }
  shared-utils: { path: packages/shared/src/utils, purpose: helpers and derivations with a test each }

outside:
  - { path: apps/extension/src/assets, reason: images the extension bundles }
  - { path: apps/extension/src/components, reason: components only the extension draws }
  - { path: apps/extension/src/i18n, reason: the extension's language setup }
  - { path: apps/extension/src/lib, reason: the injected provider the page's dApps talk to }
  - { path: apps/extension/src/polyfills, reason: runtime shims loaded before the app }
  - { path: apps/extension/src/settings, reason: the extension's settings panel registry }
  - { path: apps/extension/src/stubs, reason: empty modules the bundler swaps in for native ones }
  - { path: apps/extension/src/utils, reason: helpers for browser-extension APIs }
  - { path: apps/extension/src/wallet-standard, reason: the Wallet Standard registration dApps discover }
  - { path: apps/mobile/app/(app), reason: Expo Router group of the signed-in screens }
  - { path: apps/mobile/app/(auth), reason: Expo Router group of the onboarding screens }
  - { path: apps/mobile/src/analytics, reason: the app's analytics wiring }
  - { path: apps/mobile/src/debug, reason: development-only tools }
  - { path: apps/mobile/src/i18n, reason: the app's language setup }
  - { path: apps/mobile/src/mwa, reason: Mobile Wallet Adapter, the Android dApp connection }
  - { path: apps/mobile/src/polyfills, reason: runtime shims loaded before the app }
  - { path: apps/mobile/src/powerups, reason: the app's Powerups entry and its off twin }
  - { path: apps/mobile/src/providers, reason: the app's composition root, which mounts the providers }
  - { path: apps/mobile/src/screens, reason: screen bodies the routes render }
  - { path: apps/mobile/src/security, reason: biometric unlock storage }
  - { path: apps/mobile/src/seed-vault, reason: the Seed Vault bridge on Solana phones }
  - { path: apps/mobile/src/settings, reason: the app's settings panel registry }
  - { path: apps/mobile/src/theme, reason: native styles built from the shared tokens }
  - { path: apps/mobile/src/updates, reason: the store and over-the-air update gates }
  - { path: apps/mobile/src/utils, reason: helpers only the mobile app needs }
  - { path: packages/assets/src/fonts, reason: font files and their index }
  - { path: packages/assets/src/icons, reason: SVG icons, no code }
  - { path: packages/assets/src/images, reason: image files and their index }
  - { path: packages/ui/src/contexts, reason: the kit's own context }
  - { path: packages/ui/src/hooks, reason: DOM-only hooks of the kit }
  - { path: packages/ui/src/motion, reason: DOM animation helpers }
  - { path: packages/ui/src/theme, reason: CSS variables built from the shared tokens }
  - { path: packages/ui/src/utils, reason: DOM helpers of the kit }

rules:
  # Story 1: today's three rules, same labels, fixes and lists.
  - id: backend-calls
    kind: text
    label: backend call outside api
    statement: The Salmon API client (`apiClient`) is used only in `packages/shared/src/api`, so every request to the backend is one service function away from its caller.
    fix: Use apiClient only under packages/shared/src/api: add a service function in api/services and call that.
    match:
      - { pattern: '\bapiClient\b', matches: 'await apiClient.get(url);', doesNotMatch: 'await myApiClients.get(url);' }
    except: [shared-api]
    exceptionsNote: Files that call the backend client outside api today.
    exceptions: [packages/shared/src/powerups/backend/api.ts, packages/shared/src/powerups/swap/api.ts]
  - id: network-calls
    kind: text
    label: network call
    statement: '`fetch` and axios appear only in `packages/shared/src/api` and `packages/shared/src/blockchain`, so what leaves the device can be read in two folders.'
    fix: fetch and axios live under packages/shared/src/api and packages/shared/src/blockchain. Move the call there.
    match:
      - { pattern: '(?<![\w.])fetch\(', matches: 'const res = await fetch(url);', doesNotMatch: 'query.refetch(); prefetch(x);' }
      - { pattern: "from ['\"]axios['\"]", matches: "import axios from 'axios';", doesNotMatch: "import retry from 'axios-retry';" }
    except: [shared-api, shared-blockchain]
    exceptionsNote: Files that open a network call outside api and blockchain today.
    exceptions: [apps/mobile/src/updates/useStoreUpdateGate.ts, packages/shared/src/analytics/transport.ts]
  - id: powerup-ids
    kind: custom
    label: powerup id
    statement: A Powerup id written outside its manifest is compared with or passed to a value typed `PowerupId` (or a union that holds it), never a plain `string`, so the compiler rejects a misspelt or renamed id.
    fix: "Type the value it is compared with or passed to as PowerupId, or a union that holds it such as HomeSubTabKey (type-only import), or write '<id>' satisfies PowerupId."
    finder: powerupIds
    areas: [shared-powerups]
    skip:
      - { entry: packages/shared/src/analytics/events.ts, why: The closed list of Powerup ids for analytics, guarded by its own test. }
    exceptionsNote: Powerup ids written against a plain string today.
    exceptions: []

  # Story 2: the rules that hold today, empty lists.
  - id: workspaces
    kind: imports
    label: workspace import
    statement: Shared imports no workspace; the kit imports neither app nor the assets; mobile imports neither the kit nor the extension; the extension imports nothing from mobile; the assets import nothing outside themselves. Judged by the file an import reaches, however the path is written.
    fix: Move the code into packages/shared, or into the workspace that owns it.
    bans:
      - { from: shared, to: [ui, mobile, extension, assets] }
      - { from: ui, to: [mobile, extension, assets] }
      - { from: mobile, to: [ui, extension] }
      - { from: extension, to: [mobile] }
      - { from: assets, to: [shared, ui, mobile, extension] }
    exceptionsNote: Imports across workspaces the rule forbids, today.
    exceptions: []
  - id: entry-folders
    kind: imports
    label: entry folder import
    statement: Nothing imports the mobile route files or the extension's entrypoints from outside their own folder; the framework and the browser start them.
    fix: Move what the importer needs out of the route or entrypoint into a component, hook or helper, and import that.
    bans:
      - { from: mobile, to: [mobile-routes] }
      - { from: extension, to: [extension-entrypoints] }
    exceptionsNote: Imports into the route or entrypoint folders today.
    exceptions: []
  - id: screen-network
    kind: text
    label: network call in a screen
    statement: A screen or a screen component opens no network client; it reaches the network through a hook.
    fix: Move the call into a service under packages/shared/src/api/services and reach it through a hook.
    match:
      - { pattern: '(?<![\w.])fetch\(', matches: 'const res = await fetch(url);', doesNotMatch: 'query.refetch(); prefetch(x);' }
      - { pattern: "from ['\"]axios['\"]", matches: "import axios from 'axios';", doesNotMatch: "import retry from 'axios-retry';" }
      - { pattern: '\bapiClient\b', matches: 'await apiClient.get(url);', doesNotMatch: 'await myApiClients.get(url);' }
    within: [mobile-routes, mobile-components, ui-components, extension-pages]
    exceptionsNote: Screens that open a network client today.
    exceptions: []
  - id: mobile-context-names
    kind: names
    label: mobile context name
    statement: Every file in `apps/mobile/src/contexts` is a context or a provider, named `<Name>Context.tsx` or `<Name>Provider.tsx`.
    fix: Name the file <Name>Context.tsx or <Name>Provider.tsx, or move it out of contexts.
    styles:
      mobile-contexts: { pattern: '^[A-Z][A-Za-z0-9]*(Context|Provider)\.tsx$', matches: SendFlowContext.tsx, doesNotMatch: sendFlow.ts }
    free: [index]
    exceptionsNote: Mobile context files named another way today.
    exceptions: []

  # Story 3: few violations, each list paid to empty.
  - id: shared-layers
    kind: imports
    label: shared layer
    statement: Inside packages/shared a folder never imports a folder above it; folders listed together import each other freely.
    fix: Move the code down to the folder that owns it, or pass the value in from the caller.
    flow:
      - shared-kit
      - [shared-hooks, shared-contexts, shared-powerups]
      - [shared-analytics, shared-query, shared-settings, shared-motion]
      - [shared-api, shared-blockchain, shared-config, shared-core, shared-crypto, shared-factories, shared-storage, shared-theme, shared-types, shared-utils, shared-locales]
    exceptionsNote: Imports that go up a layer today.
    exceptions:
      - packages/shared/src/core/confirmation/SignatureRequestContext.tsx -> packages/shared/src/contexts/PendingTransactionsContext.tsx
      - packages/shared/src/core/confirmation/SignatureRequestContext.tsx -> packages/shared/src/contexts/PhraseBackupContext.tsx
      - packages/shared/src/types/ui/derived-accounts-sheet.ts -> packages/shared/src/hooks/useDerivedAccountsScan.ts
      - packages/shared/src/types/ui/pending-activity-banner.ts -> packages/shared/src/hooks/usePendingActivity.ts
      - packages/shared/src/types/ui/settings-panels.ts -> packages/shared/src/hooks/useAddressBookForm.ts
      - packages/shared/src/utils/account.ts -> packages/shared/src/hooks/useAvailableNetworks.ts
      - packages/shared/src/utils/dapp-approval.ts -> packages/shared/src/hooks/useAvailableNetworks.ts
      - packages/shared/src/utils/derived-accounts.ts -> packages/shared/src/hooks/useAvailableNetworks.ts
  - id: hook-names
    kind: names
    label: hook name
    statement: Every file in a hooks folder is a hook named `use<Name>`, the folder index aside.
    fix: Rename the file use<Name>, or move it to the folder its contents belong to.
    styles:
      shared-hooks: { pattern: '^use[A-Z][A-Za-z0-9]*\.tsx?$', matches: useBalance.ts, doesNotMatch: persistedStore.ts }
      mobile-hooks: { pattern: '^use[A-Z][A-Za-z0-9]*\.tsx?$', matches: useBalance.ts, doesNotMatch: persistedStore.ts }
    free: [index]
    exceptionsNote: Files in a hooks folder that are not hooks, today.
    exceptions: ['packages/shared/src/hooks/persistedStore.ts -> persisted-store.ts']
  - id: component-folders
    kind: custom
    label: component folder
    statement: Each folder of the two component kits holds one component, `<Folder>.tsx`, and its `index.ts`.
    fix: Give each component its own folder with <Folder>.tsx and index.ts, or rename the folder's main file to the folder's name.
    finder: componentFolders
    areas: [ui-components, mobile-components]
    exceptionsNote: Component folders without their main file today.
    exceptions:
      - 'apps/mobile/src/components/Activity: Activity.tsx'
      - 'apps/mobile/src/components/Button: Button.tsx'
      - 'apps/mobile/src/components/Icon: Icon.tsx'
      - 'apps/mobile/src/components/InputAddress: InputAddress.tsx'
      - 'apps/mobile/src/components/SeedPhrase: SeedPhrase.tsx'
      - 'apps/mobile/src/components/Send: Send.tsx'
      - 'packages/ui/src/components/AuthFlow: AuthFlow.tsx'
      - 'packages/ui/src/components/Button: Button.tsx'
      - 'packages/ui/src/components/DAppApproval: DAppApproval.tsx'
      - 'packages/ui/src/components/SeedPhrase: SeedPhrase.tsx'
  - id: public-entries
    kind: imports
    label: deep import
    statement: From outside a package, code reaches it only through its entries.
    fix: Import from the package's entry (@salmon/shared, @salmon/shared/powerups, @salmon/ui, @salmon/ui/powerups, or the assets' index files); export the name there if it is missing.
    entries:
      shared: [src/index.ts, src/powerups/index.ts]
      ui: [src/index.ts, src/powerups.ts]
      assets: [src/index.ts, src/fonts/index.ts, src/images/index.ts]
    exceptionsNote: Imports that reach inside another package today.
    exceptions:
      # the 12 `<file> -> <target>` lines of research.md R5, "The deep imports"

  # Story 4.
  - id: file-names
    kind: names
    label: file name
    statement: File names are lower case with hyphens; hooks are `use<Name>`; components, contexts and providers are PascalCase `.tsx`. Shared draws nothing, so its only PascalCase files are contexts and providers.
    fix: Rename the file to the name the finding suggests, and its platform twins and tests with it.
    styles:
      shared: { pattern: '^([A-Z][A-Za-z0-9]*(Context|Provider)\.tsx|(use[A-Z][A-Za-z0-9]*|[a-z0-9]+(-[a-z0-9]+)*)\.tsx?)$', matches: account-factory.ts, doesNotMatch: accountFactory.ts }
      assets: (the shared pattern)
      mobile: (the shared pattern; covers app, hooks and utils)
      mobile-src: { pattern: '^([A-Z][A-Za-z0-9]*\.tsx|(use[A-Z][A-Za-z0-9]*|[a-z0-9]+(-[a-z0-9]+)*)\.tsx?)$', matches: SendScreen.tsx, doesNotMatch: SendScreen.ts }
      ui: (the mobile-src pattern)
      extension: (the mobile-src pattern)
    free: [index, types]
    unless:
      - { pattern: '\.(native|off)\.tsx?$', matches: fast-crypto.native.ts, doesNotMatch: fast-crypto.ts }
      - { pattern: '\.generated\.ts$', matches: wordmark.generated.ts, doesNotMatch: wordmark.ts }
      - { pattern: '^(_layout|\+not-found|\+html|\[[A-Za-z]+\])\.tsx$', matches: '[id].tsx', doesNotMatch: layout.tsx }
    exceptionsNote: Files named another way today.
    exceptions:
      # enters in Story 4's shared pull request with the 28 files of ui (7), mobile (14) and extension (7) from renames.tsv;
      # each later pull request deletes its workspace's entries with the renames

  # Story 6 (its own branch).
  - id: screen-reach
    kind: imports
    label: screen reaches below the hooks
    statement: A screen or a screen component imports no value from shared's api, blockchain, core, crypto, factories or storage folders; it reaches them through a hook or a context. A type import is not judged, since a type carries no behaviour.
    fix: Reach it through a hook in packages/shared/src/hooks (or a context) that owns the logic, so it is written and tested once.
    trace: values
    bans:
      - { from: mobile-routes, to: [shared-api, shared-blockchain, shared-core, shared-crypto, shared-factories, shared-storage] }
      - { from: mobile-components, to: [shared-api, shared-blockchain, shared-core, shared-crypto, shared-factories, shared-storage] }
      - { from: ui-components, to: [shared-api, shared-blockchain, shared-core, shared-crypto, shared-factories, shared-storage] }
      - { from: extension-pages, to: [shared-api, shared-blockchain, shared-core, shared-crypto, shared-factories, shared-storage] }
    exceptionsNote: Screens that reach below the hooks today.
    exceptions:
      # the 24 places of research.md R6 (23 if Story 3 paid place 2)

  # Story 7.
  - id: folder-index
    kind: imports
    label: deep import between shared folders
    statement: A folder of packages/shared is reached from another folder through its index, so what is inside can move without rewriting importers. Value imports into the six folders whose index re-exports the whole folder reach the file, because through the index they would close a run-time cycle.
    fix: Import from the folder's index (../utils, not ../utils/decimals); export the name there if it is missing.
    within: [shared]
    entries:
      shared-analytics: [index.ts]
      # … one line per shared folder area, each [index.ts]
    valuesFree: [shared-blockchain, shared-contexts, shared-core, shared-crypto, shared-hooks, shared-utils]
    exceptionsNote: Imports that reach inside another shared folder today.
    exceptions:
      # 670 entries at entry, 0 once the 436 payable statements are rewritten (research.md R7)

  # Story 8.
  - id: shared-pairs
    kind: custom
    label: two-way folder pair
    statement: Two folders of packages/shared never import each other, so a reader can tell which one is lower.
    fix: Move the code that makes the smaller direction to the lower folder.
    finder: twoWayPairs
    areas: [shared-analytics, shared-api, shared-blockchain, shared-config, shared-contexts, shared-core, shared-crypto, shared-factories, shared-hooks, shared-kit, shared-locales, shared-motion, shared-powerups, shared-query, shared-settings, shared-storage, shared-theme, shared-types, shared-utils]
    exceptionsNote: Folder pairs that import each other today.
    exceptions:
      # the 15 pairs of research.md R7, "Story 8"
```

The YAML above is a design sketch, written in flow style to fit one screen; the committed file uses block style, as the backend's does, because a purpose or reason holding a comma or a colon breaks a flow mapping. In the sketch, `(the shared pattern)` stands for the same mapping written out, because YAML anchors are not used (the page renders each area's pattern); the committed file is Prettier-clean (`pnpm format:check`).

### Validation rows the frontend adds

Each row is one `architecture.yaml <field>:` finding with its fix, from `loadBlueprint`, before any code is judged (FR-008 of the backend, the specification's first edge case).

| Field                                                          | Finding                                                                                                                                                                                  |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolve`                                                      | not a mapping of `packages` and `aliases`; a package folder that is not a clean path or not a folder; an alias with a missing key, an empty prefix, or an `in`/`to` that is not a folder |
| `rules.<id>.entries`                                           | not a mapping of areas to non-empty lists; an area that does not exist; a file that is not in scope under the area                                                                       |
| `rules.<id>.within`, `.except`, `.valuesFree`, custom `.areas` | not a list of existing areas, each once; `valuesFree` naming an area that is not a key of `entries`                                                                                      |
| `rules.<id>.trace`                                             | any value other than `values`                                                                                                                                                            |
| `rules.<id>.styles`                                            | not a mapping of areas to patterns; a pattern failing the backend's pattern checks                                                                                                       |
| `rules.<id>` (names)                                           | neither `endings` nor `styles`                                                                                                                                                           |
| `rules.<id>.skip`                                              | not a list of `{ entry, why }`; an entry that is not a file in scope; a repeated entry                                                                                                   |
| `rules.<id>.finder`                                            | a finder the script does not have (`powerupIds`, `componentFolders`, `twoWayPairs`)                                                                                                      |

## Generated page: `docs/ARCHITECTURE-RULES.md`

The backend's renderer, ported, with these additions: a rule with `entries` renders a table `Area | Entries`; `within`, `except` and `valuesFree` render as one sentence each; a `names` rule with `styles` renders a table `Area | File names match` with the pattern and its two examples, then the free names and the `unless` patterns as "Not judged"; a custom rule renders its finder and its areas. `resolve` is not rendered (it says how code is read). The page answers SC-011's three questions: the flow table says what may import what, the styles table how a file is named, and each list which files break a rule today. Two renders of one blueprint are byte-identical; the page sits in `.prettierignore`.

## Findings (check output)

As on the backend: `<label>: <item>\n  <fix>` for a new item; `<label>: "<item>" is fixed. Delete it from the list in architecture.yaml.` for a stale entry; `architecture.yaml <field>: <what>\n  <fix>` for a blueprint finding; `generated: docs/ARCHITECTURE-RULES.md …` for the page. The Powerup rule's item keeps today's `(line N)` suffix. Clean line: `architecture: no new finding (<count> <label>, … and <count> <label> entries left to fix)`, with `; the Powerup-id rule was skipped, CI runs it` appended under `--no-types`, as today.

## The lists over time

| Rule                                                            | Entries when it enters                                              | When its story ends                                                     |
| --------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| backend-calls, network-calls, powerup-ids                       | 2, 2, 0                                                             | unchanged (this feature pays none of them)                              |
| workspaces, entry-folders, screen-network, mobile-context-names | 0                                                                   | 0                                                                       |
| shared-layers                                                   | 8                                                                   | 0                                                                       |
| hook-names                                                      | 1                                                                   | 0                                                                       |
| component-folders                                               | 10                                                                  | 0                                                                       |
| public-entries                                                  | 12                                                                  | 0                                                                       |
| file-names                                                      | 28 (shared's 46 are renamed in the pull request that adds the rule) | 0                                                                       |
| screen-reach                                                    | 24, or 23 if Story 3 paid place 2                                   | at most 3 (FR-024's places the owner keeps), each proposed as `allowed` |
| folder-index                                                    | 670                                                                 | 0, with `valuesFree` the owner agrees (Q3)                              |
| shared-pairs                                                    | 15 (13 after Story 3)                                               | 3 `allowed` (type-only) plus the pairs the owner keeps (Q4)             |
