# Feature Specification: Architecture blueprint in the wallet frontend

**Feature Branch**: `feat/048-architecture-blueprint`

**Created**: 2026-12-17

**Status**: Draft — one question waits on the owner (FR-024); everything else is settled by the owner's decisions of 2026-12-17 or stated under Assumptions

**Input**: User description: "The frontend repo gets its architecture blueprint: one data file at the root that states where each kind of code lives, who may import whom and how files are named, a check that judges the code against it, and a generated page a person can read. The owner is one developer who is not able to review every change by hand, so each rule must be held by a check, and an agent with a small model must be able to read the rules in one place." Eight steps, in priority order, decided by the owner on 2026-12-17. The backend's half is merged (`salmon-wallet-backend`, spec 024, `architecture.yaml`, `scripts/check-architecture.mjs`, `docs/ARCHITECTURE-RULES.md`).

## Why this exists

The owner is the only developer, and changes arrive faster than one person can read them. A structural rule that only a reviewer remembers is broken the first time the reviewer is busy. So every rule about where code lives, who imports whom and how files are named has to be held by a check, and the rules have to sit in one place that an agent on a small model can read before it places code.

Today the rules of this repository live in five places that nothing keeps in step: root `AGENTS.md` ("Placement rules", the package boundaries at lines 235-237, the Powerup doors at line 258), `docs/ARCHITECTURE.md` (in Spanish; the shared layer order "de abajo hacia arriba" at line 38), the nested `AGENTS.md` files, the import bans in `eslint.config.js`, and three rules hard-coded in `scripts/check-architecture.mjs`. Several written rules are held by nothing, and no file-naming convention is written anywhere.

Prior art this feature follows: the backend's blueprint (its spec 024) and this repository's feature contracts (spec 047). One declarative file is the source; a check judges the code against it; a page generated from it cannot drift. A person or an agent may **write** the blueprint; only a machine (CI) **judges** whether the code agrees with it.

## What exists today

These facts were measured on `staging` on 2026-12-17 (1405 non-test source files, 6397 import statements, names imported from `@salmon/shared` resolved to their defining folder with the TypeScript checker).

- **Five workspaces.** `packages/shared` 467 files, `packages/ui` 434, `apps/mobile` 474, `apps/extension` 71, `packages/assets` 3.
- **Three hard-coded rules.** `scripts/check-architecture.mjs` holds: backend calls (`apiClient`) only under `packages/shared/src/api`, with 2 known exceptions; network calls (`fetch`, axios) only under `packages/shared/src/api` and `packages/shared/src/blockchain`, with 2 known exceptions; Powerup id literals written against a `string`, with an empty list and one closed-list owner (`packages/shared/src/analytics/events.ts`). The script walks only the `src`, `app`, `hooks` and `utils` folders of each workspace.
- **Package boundaries held by name only.** ESLint blocks platform packages in shared, React Native in ui, and `@salmon/ui` in mobile, by package name. An import written as a relative path across workspaces is not caught, and nothing guards extension↔mobile or ui↔assets. Every direction between workspaces that the written rules forbid has 0 imports today.
- **Layer order inside `packages/shared`, written and not held.** With hooks, contexts, kit and powerups on top, 8 imports go upward: types→hooks 3, utils→hooks 3, core→contexts 2 (one file).
- **Deep imports between folders of shared.** Of the relative imports between folders of `packages/shared/src`, 632 reach a file inside the other folder and 45 go through its index. 15 folder pairs import each other in both directions.
- **Deep imports from outside a package.** 11: `@salmon/shared/utils/account` 6 times (extension 5, ui 1) and `@salmon/assets/src/fonts/*` 5 times (mobile).
- **Screens that reach below the hooks.** 24 known places where a screen or a screen component imports key, storage, account-creation, signing or backend code directly instead of through a hook: the mobile create, recover and password screens and their web twins, the password strength bar twins, the confirmation host twins, plus three files the owner's list does not name (see FR-024).
- **File names with no rule.** Inside the same shared folder, lower-case-with-hyphens and camelCase names are mixed (types 80/26, utils 18/41, blockchain 15/21); more than 100 files differ from either single style. Hooks folders: `shared/src/hooks` 96 of 98 files start with `use`, `apps/mobile/hooks` 11 of 11. Component folders: 12 lack their main `<Folder>.tsx` file (ui 5 of 121, mobile 7 of 113). Mobile contexts: 7 of 7 end in `Context.tsx`. Mobile route files: none has a capital letter (35 files).
- **Platform files.** `*.native.*` 7 files, `*.off.*` 3 files; no `.web`, `.ios` or `.android` file exists.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - The three existing rules move into the blueprint, same verdict (Priority: P1)

The owner opens one data file at the repository root and finds there the three rules the check script holds today, with their lists. The check reads them from the file and reaches the same verdict on the same code: the same findings, the same entries, the same exit status. A generated page renders the rules for a person to read.

**Why this priority**: it creates the single source every later step writes into; without it each new rule would be one more hard-coded constant.

**Independent Test**: save the check's output on the current tree, apply the change, run it again; findings and counts are identical. Search the script for rule data (paths, exception entries, patterns); none is left. Edit the generated page by hand; the check fails.

**Acceptance Scenarios**:

1. **Given** the current tree, **When** the architecture check runs before and after the change, **Then** both runs exit 0 with the same entries: 2 for backend calls, 2 for network calls, 0 for Powerup id literals, and the same closed-list owner.
2. **Given** a fixture tree with a new `apiClient` call outside `api`, a new `fetch` in a screen and a Powerup id written against a `string`, **When** the check runs, **Then** each finding carries the same rule and item as before, and a "fixed, delete it" message names the blueprint file.
3. **Given** a blueprint edit without regeneration, or a hand edit of the generated page, **When** CI or the pre-commit hook runs, **Then** it fails naming the page and the one command that rebuilds it.
4. **Given** two generator runs on the same blueprint, **When** the outputs are compared, **Then** they are byte-identical.

---

### User Story 2 - The rules that hold today enter with empty lists (Priority: P1)

An agent that places new code where the rules forbid it is stopped by CI, even when the import is written as a relative path instead of a package name. The eight rules that have zero violations today enter the blueprint with empty exception lists, so any first violation fails.

**Why this priority**: zero-violation rules cost nothing to adopt and close the gaps where the written rules are held by nothing or only by package name.

**Independent Test**: on the current tree the check passes; a fixture with one violation of each rule fails naming the rule, the file and the fix.

**Acceptance Scenarios**:

1. **Given** the current tree, **When** the check runs, **Then** each of these rules reports 0 findings with an empty exception list: (a) shared imports nothing from ui, mobile, extension or assets; (b) ui imports nothing from mobile, extension or assets; (c) mobile imports nothing from ui or extension; (d) extension imports nothing from mobile; (e) assets imports nothing outside itself; (f) nothing imports the mobile route folder `apps/mobile/app` or the extension entrypoints folder; (g) no network client (`fetch`, axios, `apiClient`) in a screen or a screen component; (h) every file in `apps/mobile/src/contexts` ends in `Context.tsx` or `Provider.tsx`.
2. **Given** a fixture where `packages/shared` imports a ui file by a relative path (`../../ui/src/...`), **When** the check runs, **Then** it fails on rule (a), although no package name appears in the import.
3. **Given** the ESLint boundary rules, **When** the change lands, **Then** they are still in place and still answer in the editor; the blueprint check is what blocks in CI.

---

### User Story 3 - The rules with few violations enter and their debt is paid (Priority: P2)

Four rules enter with exception lists that only shrink, and this feature pays each list down to zero: the layer order inside `packages/shared`, hook files named `use*`, one folder per component with its main file and index, and imports from outside a package only through its public entries.

**Why this priority**: each rule is small to pay (2 to 12 places) and the payment is moves, renames and import rewrites, so the rule ends with an empty list and holds from then on.

**Independent Test**: after each rule's payment, its list is empty, the check passes, and the unit suites, typecheck, lint, the twin-parity check and the e2e suites pass with totals unchanged or higher.

**Acceptance Scenarios**:

1. **Given** the shared layer rule (api, blockchain, config, core, crypto, storage, types and utils import none of hooks, contexts, kit and powerups), **When** it enters, **Then** its list holds the 8 upward imports; **When** the debt is paid, **Then** the list is empty and no behaviour changed.
2. **Given** the hooks naming rule (every file in a hooks folder starts with `use`, the folder index aside), **When** it is paid, **Then** its list is empty.
3. **Given** the component folder rule (each folder under `packages/ui/src/components` and `apps/mobile/src/components` holds `<Folder>.tsx` and `index.ts`), **When** it enters, **Then** its list holds the 10 folders; **When** it is paid, **Then** the list is empty and the twin-parity check still passes.
4. **Given** the public-entry rule (from outside a package, only `@salmon/shared`, `@salmon/shared/powerups` and the entries `@salmon/assets` declares), **When** it enters, **Then** its list holds the 13 deep imports; **When** it is paid, **Then** the list is empty.
5. **Given** any of these lists, **When** a later change adds an entry, **Then** the check flags the growth (User Story 5 makes it fail in the pull request).

---

### User Story 4 - One file-naming style, stated per area (Priority: P2)

A person or an agent naming a new file finds the rule for that folder in the blueprint: lower-case with hyphens, except components in PascalCase and hooks as `useX`. The check judges every file, and the existing files are renamed to fit.

**Why this priority**: the mix inside one folder makes the right name a guess; a written, checked style removes the guess. It comes after Story 3 because it touches the most files (more than 100), though each rename is mechanical and the compiler proves it.

**Independent Test**: the check passes with the naming rule's list empty; a fixture with a camelCase utility file, a lower-case component file and a hook file without `use` fails, each naming the file and the expected name.

**Acceptance Scenarios**:

1. **Given** the blueprint, **When** a reader looks up a folder, **Then** it states which style that area's files take.
2. **Given** files named `*.native.*` or `*.off.*`, or Expo Router's own names (`_layout`, `+not-found`, `+html`, `(group)` folders, `[param]` segments), **When** the check runs, **Then** the naming rule does not judge them, and the blueprint names them as what it does not judge.
3. **Given** the renames, **When** typecheck, lint, the unit suites, the twin-parity check and the e2e suites run, **Then** they pass with totals unchanged or higher, and no import path points to an old name.

---

### User Story 5 - The pull-request rules the backend already has (Priority: P2)

The owner does not read every diff. A pull request that adds an entry to any list that takes code out of a rule's reach fails until the owner puts a label on it, and every pull request states the verdict of its clean-context review (a review by a model that did not write the change). Both are required checks on `staging`.

**Why this priority**: without it, a list "that only shrinks" grows silently in a diff nobody reads; it can only come after the lists exist (Stories 1 to 3).

**Independent Test**: open a pull request that adds an exception entry; the list check fails. Add the label; it passes. Open a pull request without the review section; the verdict check fails.

**Acceptance Scenarios**:

1. **Given** a pull request into `staging` that adds an entry to any rule's `exceptions` or `allowed` list, the `outside` list, the skipped folders or the skipped endings, **When** CI runs, **Then** the list check fails naming the list and the entry, until the owner adds the `blueprint-exception` label.
2. **Given** a pull request that removes an entry or changes nothing in the lists, **When** CI runs, **Then** the list check passes.
3. **Given** a pull request whose description lacks a `## Clean-context review` section with a `Verdict:` line, **When** CI runs, **Then** the verdict check fails and points to the criteria file.
4. **Given** the repository settings page, **When** the owner reads it, **Then** it lists both checks as required on `staging`.

---

### User Story 6 - Screens reach keys and storage only through a hook (Priority: P3)

A screen never reaches key material, storage, account creation, signing or backend errors directly: it goes through a hook in `packages/shared`, so the sensitive logic is written once and tested once. The rule enters with its 24 known places and the named ones are paid.

**Why this priority**: it touches the most sensitive area of the product (create, recover, password), so it comes after the mechanical steps, with tests written first, on a branch of its own that does not join the rest until the owner has tested it on a phone.

**Independent Test**: before any logic moves, tests pin the current behaviour of each screen being changed; after the move the same tests pass unchanged, the check reports the list at its stated number, and the owner's test on a phone passes.

**Acceptance Scenarios**:

1. **Given** the rule, **When** it enters, **Then** its list holds the 24 known places and the check passes.
2. **Given** the mobile create, recover and password screens and their web twins, the password strength bar twins and the confirmation host twins, **When** the debt is paid, **Then** none of them is on the list, and each one's behaviour is pinned by a test written before the move that still passes after it.
3. **Given** this story's branch, **When** the other stories merge, **Then** this branch stays apart until the owner records that a phone test passed.

---

### User Story 7 - Imports between folders of shared go through the folder's index (Priority: P4)

A folder of `packages/shared` exposes one entry, its index, and the other folders import from that entry; what is inside the folder can move without rewriting its importers.

**Why this priority**: 632 places today; the payment is import rewrites only, large and mechanical, so it comes last.

**Independent Test**: the check reports the rule's list at 0, or at the number of places a recorded decision keeps by design; the suites pass with totals unchanged or higher.

**Acceptance Scenarios**:

1. **Given** the rule, **When** it enters, **Then** its list holds the 632 places.
2. **Given** the payment, **When** it ends, **Then** the list is empty, or the places that remain move to the rule's `allowed` list with one recorded reason, chosen because the measured cost of paying them showed they are not worth it.

---

### User Story 8 - No two folders of shared import each other (Priority: P4)

Each pair of folders in `packages/shared` depends in one direction only, so a reader can tell which folder is lower.

**Why this priority**: 15 pairs today, some of them type-level only; it is last because some pairs may be by design.

**Independent Test**: the check reports the number of pairs at 0, or at the number a recorded decision keeps by design; the suites pass with totals unchanged or higher.

**Acceptance Scenarios**:

1. **Given** the rule, **When** it enters, **Then** its list holds the 15 pairs.
2. **Given** the payment, **When** it ends, **Then** the list is empty, or the pairs that remain move to the `allowed` list with one recorded reason each, chosen because the measured cost of paying them showed they are not worth it.

### Edge Cases

- A blueprint that cannot be read (malformed, unknown format version, an unknown key, an area whose path is not a folder, a duplicated entry, a pattern that does not compile or has no example it matches and one it does not): the check fails naming the field and the fix, before judging any code.
- A folder directly under a covered root that is neither in an area nor in the `outside` list with its reason, or an `outside` entry whose folder is gone: the check fails.
- An exception entry that no longer breaks its rule: the check fails until the entry is deleted.
- A file that opens a network client and also its wrapper: a `text` rule judges a whole file, so it passes; this is an accepted limit, stated in the blueprint.
- Builds that swap files by flag (`*.off.*`): the import rules judge both files, since each one ships in some build.
- Type-only imports written as `import('x').T` inside a type: they count as imports for the layer and pair rules, since they are what makes several shared pairs import each other.
- A screen that imports only a type from a sensitive folder: the hook rule (Story 6) judges value imports, since a type carries no behaviour.
- Generated and untracked folders (`.wxt`, `.expo`, `dist`, `.output`), tests, mocks, fixtures and the test-support folders inside `src`: skipped by the blueprint's file scope.
- The release pull request from `staging` into `main` carries list entries already agreed on `staging`: the list check does not run on it.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The repository has exactly one blueprint file at its root, in the same format as the backend's `architecture.yaml` (format version 1: `files`, `areas`, `outside`, and `rules` of kind `imports`, `names`, `text` or `custom`, each with `exceptions` and optionally `allowed`), extended only by optional fields where this repository needs them.
- **FR-002**: Areas cover every workspace and every folder the rules talk about; every folder directly under a covered root is in an area or in the `outside` list with its reason.
- **FR-003**: The check holds no rule data: every path, exception entry, pattern, rule statement and fix message is read from the blueprint. What stays in the script is one finder per rule kind and the custom finders (the Powerup id finder, which needs the type checker).
- **FR-004**: The three current rules move without changing what they catch or their lists: backend calls (2 entries), network calls (2 entries), Powerup id literals (0 entries, 1 closed-list owner).
- **FR-005**: An import is judged by the file it resolves to, so a relative path across workspaces is caught as a package-name import is; imports through package names, `@/` aliases, `require` and `import()` are all resolved.
- **FR-006**: The eight zero-violation rules of User Story 2 enter with empty exception lists.
- **FR-007**: The four rules of User Story 3 enter with their measured lists (8, the hooks outliers, 10, 13) and each list is paid to empty within this feature.
- **FR-008**: The naming rule states per area which style its files take: lower case with hyphens by default; PascalCase for components and for context and provider files; `useX` for hooks; `index` and `types` free. The renames are made in this feature and the rule's list ends empty.
- **FR-009**: The blueprint names what the naming rule does not judge: `*.native.*` and `*.off.*` files, and Expo Router's own names (`_layout`, `+not-found`, `+html`, `(group)` folders, `[param]` segments).
- **FR-010**: A generated page under `docs/` renders the blueprint for a person: each area and its purpose, each rule's plain statement, each list with its count and entries, each `allowed` entry with its reason. It is never edited by hand; the check regenerates it in memory and fails when the committed page differs or is missing, naming the command that rebuilds it. Generation is deterministic.
- **FR-011**: The check runs in the CI pull-request gate and in the pre-commit hook, inside the existing `check:architecture` step, and its fixture suite covers every rule kind, every malformed-blueprint case, and a stale and a hand-edited page.
- **FR-012**: `--grown-since <file>` compares every list that takes code out of a rule's reach (`exceptions`, `allowed`, `outside`, skipped folders and endings, and any `free` or `unless` list) with an earlier copy of the blueprint and fails on an entry the copy lacks.
- **FR-013**: A pull-request job runs `--grown-since` against the base branch and fails unless the pull request carries the `blueprint-exception` label; it skips the release pull request into `main`.
- **FR-014**: A criteria file under `docs/` states what a clean-context review looks for and how it is run, the pull-request template gains a `## Clean-context review` section with `Reviewer:`, `Verdict:` and `Accepted:` lines, and a pull-request job fails when the section or its `Verdict:` line is missing.
- **FR-015**: The repository settings page lists the two pull-request checks as required on `staging`; the owner applies the setting.
- **FR-016**: The ESLint boundary rules stay as they are; the blueprint check is what blocks in CI.
- **FR-017**: Steps 1 to 5, 7 and 8 change no behaviour: only moves, renames and import rewrites. Each is proven by the unit suites of all four packages, typecheck, lint, the twin-parity check and the e2e suites (extension and mobile), with totals unchanged or higher.
- **FR-018**: Before any logic moves, a test pins its current behaviour, and that test passes unchanged after the move.
- **FR-019**: The hook rule of User Story 6 says: a screen or screen component (files under `apps/mobile/app`, `apps/mobile/src/components`, `packages/ui/src/components` and `apps/extension/src/pages`) imports no value from shared's `api`, `blockchain`, `core`, `crypto`, `factories` or `storage` folders; it reaches them through a hook or a context. It enters with its 24 known places.
- **FR-020**: User Story 6 is built test-first, on its own branch, and does not merge until the owner has tested it on a phone.
- **FR-021**: The rule of User Story 7 (an import between two folders of `packages/shared` goes to the folder's index) enters with its 632 places; it ends with an empty list or with a recorded decision that keeps a listed set by design, with its reason, based on the measured cost of paying it.
- **FR-022**: The rule of User Story 8 (no pair of folders of `packages/shared` imports each other) enters with its 15 pairs; it ends as FR-021 does.
- **FR-023**: Root `AGENTS.md` and `docs/ARCHITECTURE.md` point to the blueprint and its generated page where they state structure, and no hand-written layer order disagrees with the blueprint; root `AGENTS.md` and `CLAUDE.md` do not grow.
- **FR-024**: Of the 24 places of FR-019, the owner's list names the create, recover and password screens and their twins, the strength bar twins and the confirmation host twins. Three places are outside that list: the mobile app layout that mounts the signature-request provider, the mobile Seed Vault screen that recognises a Seed Vault error, and the extension's dApp sign-in approval page that prepares the sign-in message. User Story 6 pays each of the three where a hook is its natural home. One that stays is not added to `allowed` by the feature: it remains on the exception list, proposed to the owner as an `allowed` entry with its reason, and the owner decides at the phone test that the story already waits for.

### Key Entities

- **Blueprint**: the repository's one declaration of its structure: areas, folders outside the areas, rules and their lists; written by a person or an agent, judged by the check.
- **Area**: a named folder the rules talk about (a workspace, or a folder inside one), with its purpose.
- **Rule**: a statement with a kind (`imports`, `names`, `text`, `custom`), its fix message, its exception list and its optional `allowed` list.
- **Exception list**: places that break a rule today; only shrinks.
- **Allowed list**: places a rule reports that stay by the owner's decision, each with its reason.
- **Generated rules page**: the readable rendering of the blueprint; never edited by hand.
- **Clean-context review verdict**: the section of a pull request that records who reviewed the final change without its author's reasoning, and what they found.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Rule data written in the check script goes from 4 constants (two exception lists, the Powerup literal list, the closed-list owners) plus the hard-coded paths and patterns of three rules to 0.
- **SC-002**: The check's output on the tree before Story 1 and after it is identical in findings and counts (2, 2, 0), compared with a saved run.
- **SC-003**: After Story 2, the eight zero-violation rules report 0 findings each with empty lists, and a fixture with one violation per rule fails each one.
- **SC-004**: After Story 3, the shared layer, hooks naming, component folder and public-entry lists go from their entry counts (8; the hooks outliers, 2 counted with the folder index; 10; 13) to 0.
- **SC-005**: After Story 4, the naming rule's list is 0 entries, and no file outside the judged-free names differs from its area's style.
- **SC-006**: After Story 5, a test pull request that adds a list entry fails the list check without the label and passes with it, and one without the review section fails the verdict check.
- **SC-007**: After Story 6, the hook rule's list holds no entry for the screens the owner named and at most the three places of FR-024, each with a written proposal, and the phone test is recorded as passed before merge.
- **SC-008**: After Stories 7 and 8, the two lists stand at 0, or at the number a recorded decision keeps by design, each with its reason.
- **SC-009**: At every step, the unit suites of shared, ui, mobile and extension report a test total unchanged or higher, typecheck, lint, `check:parity`, `check:cycles` and `check:dead-code` pass, and the extension and mobile e2e suites pass.
- **SC-010**: A stale or hand-edited rules page fails CI and the pre-commit hook in 100% of fixture cases; two generator runs produce byte-identical output; the check plus generation runs in under 10 seconds on a developer machine, so it stays in the pre-commit hook.
- **SC-011**: A reader can answer "may this folder import that one, how is a file here named, and which files break that today?" from the generated page alone.

## Assumptions

- **The format is the backend's.** The blueprint reuses the backend's format version 1 and field names (`areas`, `outside`, `exceptions`, `allowed`, `exceptionsNote`, `statement`, `fix`), read with js-yaml, which this repository already declares for feature contracts; optional fields are added only where this monorepo needs them (a ban on a package, a file-ending exemption), as the backend's spec SC-008 foresaw.
- **Names follow the backend.** The blueprint is `architecture.yaml`, the generated page is `docs/ARCHITECTURE-RULES.md`, the label is `blueprint-exception`, the criteria file is `docs/REVIEW-CRITERIA.md`, and the generate command sits beside `check:architecture`. The existing advisory agent review keeps its own list; the criteria file holds the same list so the two agree.
- **The hooks outliers.** The rule frees the folder index, as the backend frees `index`; the 2 outliers counted in `shared/src/hooks` (96 of 98) include that index, so `persistedStore.ts` is the file that must move or be renamed. `use*` files outside hooks folders (24, co-located with their screen) are not judged by this rule.
- **Contexts and providers count as components** for naming, so `*Context.tsx` and `*Provider.tsx` keep PascalCase, which Story 2's mobile contexts rule also requires.
- **The shared layer order** for Story 3 is the one the measurement used: api, blockchain, config, core, crypto, storage, types and utils below; hooks, contexts, kit and powerups above. Folders whose place the docs do not state (analytics, motion, query, settings, factories, theme, locales) are placed by the plan from their measured imports.
- **Public entries of a package** are `@salmon/shared`, `@salmon/shared/powerups` and the entries of the `exports` map of `@salmon/assets`; paying the 11 deep imports may add a named export to a package's entry, which is a move, not a behaviour change.
- **Each story is its own pull request into `staging`,** mergeable alone in priority order, except Story 6, which waits for the owner's phone test. The plan may split Story 4 into several pull requests by workspace.
- **Repository settings** (required checks, the label) are applied by the owner, as for every protected-branch change.
- **Out of scope**: new rules beyond the eight steps (file size, complexity, `use*` files outside hooks folders, `Use*Params` naming, `export *` in barrels), changes to the twin-parity, cycle or dead-code checks, and any behaviour change outside the moves of Story 6.
