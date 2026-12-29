# Implementation Plan: Architecture blueprint in the wallet frontend

**Branch**: `feat/048-architecture-blueprint` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/048-architecture-blueprint/spec.md`

## Summary

The backend's blueprint check (`../salmon-wallet-backend/scripts/check-architecture.mjs`, its test file, `architecture.yaml`, the `blueprint-lists` and `review-verdict` jobs, `docs/REVIEW-CRITERIA.md`) is ported into this repository and extended only by optional fields a monorepo needs. One parse of the 1405 files in scope (TypeScript parser, no type checker) resolves every import to a file through a resolution table in the blueprint, so a relative path across workspaces is judged like a package name; the screen rule alone follows value names through barrels to the file that declares them. The three hard-coded rules move into `architecture.yaml` with the same findings and lists (2, 2, 0); the Powerup-id rule becomes a custom finder that keeps the type checker and stays CI-only. Then, story by story, the blueprint gains the zero rules, the four small-debt rules paid to empty, one naming style per workspace with 119 renames, the pull-request jobs, the screen rule on its own branch, and the two shared-folder rules with the payment the measurements support. `docs/ARCHITECTURE-RULES.md` is generated from the blueprint and checked for freshness.

## Technical Context

**Language/Version**: JavaScript ESM scripts (`.mjs`) on Node 24 (`.nvmrc`); the code moved by Stories 3, 4, 6, 7 and 8 is TypeScript in a pnpm 10 monorepo (Expo 58 app, WXT extension, two packages).

**Primary Dependencies**: js-yaml and typescript, both already declared at the root (`package.json` devDependencies). No new dependency.

**Storage**: `architecture.yaml` (input, root), `docs/ARCHITECTURE-RULES.md` (generated, committed), `specs/048-architecture-blueprint/renames.tsv` (the rename list Story 4 executes).

**Testing**: `node:test` fixture suite `scripts/check-architecture.test.mjs` (every tree built from a fixture blueprint), `scripts/check-contracts.test.mjs` (a fixture blueprint in its `repo()`); the product's Vitest (shared, ui, extension) and Jest (mobile) suites; Playwright and Maestro for the stories that move screen code.

**Target Platform**: the commit hook (`.githooks/pre-commit`, `--no-types`) and GitHub Actions (`ci.yml` step "Architecture rules"; `pr-rules.yml` jobs `blueprint-lists` and `review-verdict`).

**Project Type**: repository tooling plus behaviour-preserving moves in a mobile app, a browser extension and two shared packages.

**Performance Goals**: check plus page under 10 s (SC-010). Measured parts: parse and resolve 0.42 s, name tracing 0.07 s, naming under 1 ms, the type-checked Powerup rule 1.7 to 2.9 s (research R1); so about 0.6 s in the hook and 3.5 s in CI.

**Constraints**: same verdict for the three moved rules (SC-002); deterministic page; root `AGENTS.md` and `CLAUDE.md` do not grow (4813 words today, research run 17); no behaviour change outside Story 6 (FR-017); public repository, so nothing in any file describes a weakness; the exceptions policy (`exceptions-policy.md`) decides where each place goes.

**Scale/Scope**: 8 roots, 32 areas, 33 outside entries, 15 rules (3 moved, 4 zero, 4 small-debt, 1 naming, 1 screen, 2 shared-folder); 7087 import statements; 119 renames; 24 screen places.

No item is left as NEEDS CLARIFICATION: every technical choice is settled in [research.md](./research.md). Four product decisions wait on the owner (Questions, below); none blocks Stories 1, 2, 4 or 5.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle (`.specify/memory/constitution.md`)                                     | Before design                                                | After design                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Ownership boundaries are the architecture                                      | PASS: the feature writes the boundaries down and checks them | PASS: the ESLint boundary blocks stay (FR-016); the blueprint adds relative-path coverage                                                                                                                                                                                  |
| II. Shared code has three consumers                                               | PASS                                                         | PASS: every moved export keeps its name through `@salmon/shared`; consumers are named per move (research R5, R6, `renames.tsv` columns 4-7)                                                                                                                                |
| III. Wallet safety (crypto, storage, signing, auth, recovery need human sign-off) | PASS with gate                                               | PASS with gate: Story 6 is test-first on its own branch and waits for the owner's phone test (FR-020); the confirmation provider change (Q1), the `SecretVault` type move and the `crypto ↔ storage` pair (Q4) go to the owner; no file moves into `crypto/` or `storage/` |
| IV. Every user-facing string is bilingual                                         | PASS                                                         | PASS: no copy changes                                                                                                                                                                                                                                                      |
| V. Functional coverage before visual coverage                                     | PASS                                                         | PASS: unit suites first, end-to-end where a story moves screen code (research R10)                                                                                                                                                                                         |
| VI. Ask rather than guess                                                         | PASS                                                         | PASS: Q1 to Q4 are asked, not assumed                                                                                                                                                                                                                                      |
| Locked identifiers (bundle id, scheme, Wallet Standard name …)                    | PASS                                                         | PASS: no route file is renamed (research R4), no `testID` changes                                                                                                                                                                                                          |
| Quality gates (typecheck, lint with zero warnings, tests per touched package)     | PASS                                                         | PASS: the gate of quickstart.md after every story                                                                                                                                                                                                                          |

_Twin components_: `pnpm check:parity:report` today prints `dom-parity: 107 twin pairs, 0 findings`, and `CROSS_PLATFORM_CLONE_LINES_MAX` is 2277 (`scripts/check-dom-parity.mjs:135`). The design adds no cross-platform lines: Story 3 moves twin files between folders, and Story 6 moves logic out of both twins into one hook, which can only lower the clone count. The folder moves edit the parity maps (`MAP` `Activity` and `Send`, `MOBILE_ONLY` `InputAddress`, `DOM_ONLY` `AuthFlow`, the `SCREENS` paths of the `AuthFlow` pages) and may add one `MOBILE_ONLY` entry (`HoldToCopyButton`, Q2); the ceiling does not move.

## Project Structure

### Documentation (this feature)

```text
specs/048-architecture-blueprint/
├── spec.md               # settled
├── baseline.md           # suite totals and check answers before any change
├── (moved) docs/ARCHITECTURE-EXCEPTIONS.md  # where a place that breaks a rule goes
├── plan.md               # this file
├── research.md           # decisions R1-R10 and the runs behind every number
├── data-model.md         # format additions, the full blueprint by story, page, findings, lists over time
├── quickstart.md         # baseline, proof per story, gate, end-to-end preconditions
├── renames.tsv           # Story 4: 119 rows, old → new, and what else names each file
└── contracts/cli.md      # commands, exports, pull-request jobs, template section
```

### Source code (repository root)

```text
architecture.yaml                     # new: the blueprint (data-model.md)
scripts/check-architecture.mjs        # rewritten: the backend's loader, finders, renderer, freshness, --write, --grown-since, plus the import model and three custom finders
scripts/check-architecture.test.mjs   # rewritten: fixture blueprints; today's 13 tests ported with their assertions
scripts/check-contracts.test.mjs      # repo() writes a fixture blueprint
docs/ARCHITECTURE-RULES.md            # new, generated
docs/REVIEW-CRITERIA.md               # new (Story 5)
docs/ARCHITECTURE.md                  # the shared layer list (line 38 on) gives way to a pointer to the page
docs/REPO-SETTINGS.md                 # the two new required checks on staging
AGENTS.md                             # the architecture bullet (lines 176-191) and the package-boundary lines point to the page; no growth
package.json                          # "generate:architecture": "node scripts/check-architecture.mjs --write"
.prettierignore                       # docs/ARCHITECTURE-RULES.md
.github/workflows/pr-rules.yml        # blueprint-lists, review-verdict (Story 5)
.github/workflows/ci.yml              # the "Architecture rules" comment names architecture.yaml
.github/workflows/agent-review.yml    # its prompt points to docs/REVIEW-CRITERIA.md
.github/PULL_REQUEST_TEMPLATE.md      # ## Clean-context review
packages/, apps/                      # Stories 3, 4, 6, 7, 8: moves, renames, import rewrites (research R4-R7)
eslint.config.js, knip.json, scripts/check-dom-parity.mjs, scripts/check-contracts.mjs, **/*.contract.yaml   # names that follow the renames and moves
```

## Module layout: `scripts/check-architecture.mjs`

The backend's file, in its order, with these changes (data-model.md gives each field's meaning; contracts/cli.md the exports):

| Part                             | Change from the backend                                                                                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `keyFindings`, shape checks      | `resolve` (optional top key); per kind, the new optional fields; `names` needs `endings` or `styles`                                                                                           |
| `sourceFiles`                    | unchanged; `sources(root)` wraps it for the contract check                                                                                                                                     |
| `blueprintTree`                  | coverage reading of research R2; `entries` files and `skip` entries exist in scope                                                                                                             |
| `importModel(root, blueprint)`   | new: one `ts.createSourceFile` per file; statements with target, type-only flag, names; `declarers(file, name)` through `export *` and named re-exports                                        |
| `FINDERS.imports`                | reads the model instead of `require(...)` text; derived and written bans, minus imports inside a ban's target; `entries`, `within`, `valuesFree`; `trace: values`                              |
| `FINDERS.text`                   | `within` and `except`                                                                                                                                                                          |
| `FINDERS.names`                  | `styles` (deepest styled area wins; item with its suggested name) and `unless`                                                                                                                 |
| `CUSTOM`                         | `powerupIds` (today's `measurePowerupIds`, its directory and owner list read from `areas` and `skip`, marked as needing the type checker), `componentFolders`, `twoWayPairs`; no route finders |
| `check(root, loaded, { types })` | skips type-checked custom rules when `types` is false and does not call their list stale                                                                                                       |
| `renderRules`                    | the blocks of data-model.md ("Generated page")                                                                                                                                                 |
| `exemptionLists`                 | adds `valuesFree`, custom `skip`, names `unless`                                                                                                                                               |
| CLI                              | `--no-types` kept; `--write`; `--grown-since`                                                                                                                                                  |

The script holds no area, path, label, pattern or list entry; what stays is how a file is read and a path completed (research R1). `typescript` is loaded relative to the script, as today, so fixture repositories need no install.

## Pull requests, in order

Every story branches from `feat/048-architecture-blueprint` and opens its pull request into it; the integration branch then goes to `staging` in one pull request, where the owner reads the table of every `allowed` entry the implementer added (exceptions policy).

| #   | Story       | Content                                                                                                                                                                                   | Depends on                               |
| --- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | 1           | the script, the blueprint with the three rules, the page, `generate:architecture`, fixture suites, prose pointers                                                                         | —                                        |
| 2   | 2           | the four zero rules and the coverage of R2                                                                                                                                                | 1                                        |
| 3   | 3           | the four small-debt rules entering with their lists, and their payment: layers (Q1 decides the provider item), hooks name, component folders (Q2 for one parity entry), public entries    | 2                                        |
| 4   | 5           | `blueprint-lists`, `review-verdict`, `docs/REVIEW-CRITERIA.md`, the template section, `docs/REPO-SETTINGS.md`                                                                             | 1 (the blueprint must exist on the base) |
| 5-8 | 4           | the naming rule, then renames in four pull requests: `shared` (adds the rule with the other three workspaces' 28 entries), `ui`, `mobile`, `extension`, each deleting its entries         | 3, 4                                     |
| 9   | 8           | the pair rule with its 13 remaining pairs, the five pairs paid, the type-only three as `allowed`, the rest as Q4 decides                                                                  | 5-8                                      |
| 10  | 7           | the folder-index rule with its 670 entries, the 436 rewrites, `valuesFree` as Q3 decides                                                                                                  | 9                                        |
| —   | 4 → staging | the integration branch into `staging`; the owner applies the required checks                                                                                                              | 1-10                                     |
| S6  | 6           | its own branch from the integration branch after PR 3; tests first, then moves; pull request into `staging` after the integration branch merged; merged only after the owner's phone test | 3                                        |

Story 5 runs before Story 4 so the list guard holds during the largest diffs; Story 4 runs before 7 and 8 so each import is rewritten once, on its final name (research R9).

## Test-first order inside Story 1

A step that writes tests ends red; the next step ends green. Commands: quickstart.md.

1. Baseline: save the check output, the raw findings with empty lists, the contract check output (quickstart step 0).
2. Port the backend's test file next to today's 13 tests, with `repo(files, blueprint)` writing a fixture `architecture.yaml`; port today's 13 with their assertions onto fixture blueprints; add one test per new validation row (data-model.md), per new field, per custom finder, and for the resolution table (a relative path across workspaces, a package name, `@/` per app, a `.js` ending, a `require` and a dynamic `import()`, a type-position `import('x').T`, a commented import that must not count). Ends red.
3. The script: shape, tree, model, finders, check, renderer, freshness, CLI; the real `architecture.yaml` with Story 1's rules lands first. Ends green; the quickstart diffs show only the summary line's wording.
4. `scripts/check-contracts.test.mjs` fixture blueprint; both suites green; contract output byte-identical.
5. Page, `.prettierignore`, `generate:architecture`; prose pointers.

## Prose edits (FR-023)

- Root `AGENTS.md`: the architecture bullet (lines 176-191, from "The files that break a rule today are listed in `scripts/check-architecture.mjs`") names `architecture.yaml` and the page instead, keeping the rule texts it needs, and the package-boundary lines (235-237) point to the page for the full list. Measured with `wc -w` before and after; total at most 4813.
- `docs/ARCHITECTURE.md` (Spanish, kept in Spanish): the sentence "Capas, de abajo hacia arriba:" and the order implied by its list give way to a pointer to `docs/ARCHITECTURE-RULES.md` for the order; the descriptions of each folder stay.
- `CLAUDE.md`: unchanged.

The plan skill's step that updates the agent context file (`CLAUDE.md` between its spec-kit markers) is skipped: root `AGENTS.md` and `CLAUDE.md` must not grow (FR-023).

## Interpretations of the spec

- **"The 24 places"** are `screen file -> file that declares the value` edges (research R6); 30 names, 12 statements.
- **FR-007's counts** are the measured ones: 8 upward imports; 1 hooks outlier; 10 component folders (not 12); 12 deep imports (not 11); Story 7 enters with 670 entries (not 632). The specification counted with a regular-expression pass (research R1).
- **"Public entries … of `@salmon/assets`"**: its three index files; the `*` patterns of its `exports` map would make every file public (research R5).
- **The naming rule** judges a base name with its extension, which is what lets "PascalCase for components" mean `.tsx` (research R4).
- **Story 4 "renamed in this feature"** includes the platform twins and the tests named after a renamed file, although the rule judges neither, because a twin with another base name stops being picked and a test with an old name stops pairing with its module.

## Known ceilings

- A `text` rule judges a whole file (the backend's ponytail note moves with the finder); the specification accepts it.
- The import model reads what TypeScript's parser sees; an import built at run time from a computed string is invisible, as it is to the bundlers' static analysis. None exists today (run 4: 0 unresolved specifiers).
- Name tracing follows `export *` and named re-exports, not a value re-assigned to another name in a module body (`export const x = y`); such a name is judged at the re-assigning file. None of the 24 places is of that kind.

## Risks

| Risk                                                                                          | Where                                                                                                                 | Guard                                                                                             |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| A mock by string path stops applying after a move or rename, and the real code runs in a test | 30 files (`renames.tsv` column 6), 5 for `useAvailableNetworks`, 6 for `@salmon/shared/utils/account`, the font mocks | each one moves in the same commit; `git grep` of the old path prints nothing (quickstart)         |
| A Powerup door pattern stops matching after the account classes are renamed                   | `eslint.config.js` lines 59-60                                                                                        | patterns become `*-account`; a lint fixture importing an account class from a Powerup still fails |
| The fonts fail to load on device after the specifier change                                   | `apps/mobile/src/providers/AppProviders.tsx`                                                                          | CI "Mobile bundles (Metro)"; fonts seen in a Maestro smoke run                                    |
| Two folder barrels export one name, and the root `export *` turns ambiguous                   | Story 3 type moves; Story 7's 15 added index names (one known: `getBlockchainFromNetworkId`)                          | `tsc` fails on ambiguity; no re-export from the old file                                          |
| Rewriting deep imports to an index closes a run-time cycle                                    | Story 7                                                                                                               | only the 436 payable statements move; `pnpm check:cycles` in the gate                             |
| The confirmation provider's props change alters signing behaviour                             | Story 3, `SignatureRequestContext.tsx`                                                                                | owner's decision (Q1); the 10 tests listed in research R5 pass unchanged                          |
| A component folder move breaks twin pairing                                                   | Story 3                                                                                                               | `pnpm check:parity` and `check:parity:test` in the gate; map edits named above                    |
| The hook judges the working tree, so a regenerated page left unstaged passes it               | commit hook                                                                                                           | CI fails on it                                                                                    |

## Questions for the owner

Each is a product decision the material does not settle; the plan proceeds on the other stories meanwhile.

- **Q1** (Story 3): the confirmation provider reads the two contexts through props filled by a new `contexts/WalletSignatureRequestProvider.tsx`. It is the one Story 3 payment that changes code shape, inside the signing door. Agree it, or keep the two entries as debt?
- **Q2** (Story 3): splitting the `Button` folders gives mobile's `HoldToCopyButton` no DOM twin, so the parity check's `MOBILE_ONLY` list gains one entry. Agree it, or keep `HoldToCopyButton` in a folder with a twin?
- **Q3** (Story 7): pay 436 statements in 200 files and keep value imports into `blockchain`, `contexts`, `core`, `crypto`, `hooks` and `utils` deep by design (`valuesFree`), or keep the whole rule's 670 entries as debt, or drop the payment?
- **Q4** (Story 8): for the five value pairs (`api ↔ utils`, `factories ↔ utils`, `blockchain ↔ utils`, `contexts ↔ hooks`, `crypto ↔ storage`), pay by moving the account orchestration out of `utils` and splitting `utils`, or keep each by design with a recorded reason?

## Complexity Tracking

| Addition                                       | Why needed                                                                                                       | Simpler alternative rejected because                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `resolve` table in the blueprint               | FR-003 forbids paths in the script; fixtures need their own table                                                | tsconfig `paths`: `packages/shared` has none (research R1)                                      |
| `entries`, `within`, `valuesFree` on `imports` | Story 3's public entries and Story 7's folder index are "import only these files" rules, which bans cannot state | a custom finder per rule: two more finders holding area names                                   |
| `trace: values`                                | Story 6 judges the folder a name comes from, and 677 app imports go through the root barrel                      | banning the root barrel: rejected, it is the public entry                                       |
| `styles`, `unless` on `names`                  | FR-008's style per area; FR-009's names not judged                                                               | the backend's `endings` say where a file lives, not how it is spelled                           |
| `within`, `except` on `text`                   | the two moved rules apply outside two folders; Story 2(g) only in screens                                        | the backend's `allowedIn` idea needs the same field under another name                          |
| custom `areas`, `skip`                         | the Powerup finder's directory and closed-list owner leave the script (SC-001)                                   | an `allowed` entry for the owner fails as stale: the finder reports nothing there (research R8) |

## The four open questions, settled by the exceptions policy

`exceptions-policy.md` decides each question the research left open. None of them waits on the owner to start; each one that the policy reserves for the owner stays as debt with a written proposal, shown in the final pull request into `staging`.

- **Q1, the two upward imports inside the signature-request provider.** Paying changes code shape inside the signing code, which the policy reserves for the owner. Story 3 leaves these two as `exceptions` on the shared layer rule. They are paid on Story 6's branch, tests first, and reach `staging` only after the owner's phone test. On the integration branch the shared layer rule ends at 2 entries, and Story 6's rule enters with 24 places.
- **Q2, the `Button` folders.** The split is done only if it adds no entry to the twin-parity check's mobile-only list. If it needs one, the two `Button` folders stay as `exceptions` on the component-folder rule with the proposal written beside them.
- **Q3, the six folders of Story 7.** Six `allowed` entries on one rule is over the policy's limit of five, so the rule is restated instead: Story 7 pays the imports that create no cycle, and what is left stays as `exceptions` with a proposal for how the rule should read. The owner decides the wording.
- **Q4, the five value pairs of Story 8.** Story 8 pays the pairs that are moves, classifies the type-only pairs as `allowed` under the policy's "imports a type only" reason, and leaves the five value pairs as `exceptions` with a proposal each.
