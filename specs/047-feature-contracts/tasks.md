---
description: 'Task list for spec 047, feature contracts in the wallet frontend'
---

# Tasks: Feature contracts in the wallet frontend

**Input**: `specs/047-feature-contracts/` — spec.md, plan.md, research.md, data-model.md, quickstart.md, contracts/

**Tests**: required. Every rule of the check gets a fixture test that fails before the code that makes it pass (spec SC-002, SC-003; constitution V).

**Executed by**: fresh agents, one task at a time, in the same clone, on the branch the supervisor names. No `git worktree`, no commit, no push: the supervisor verifies each phase, commits, pushes and opens the pull request at each **PR boundary**.

## Decisions taken after the plan (they win over plan, research and data-model)

- **Solana node units** on the uncovered list: one entry per node method (`solana-node <method>`), as data-model "Uncovered list" already writes.
- **The 12 untyped `networkId: string` calls**: declared in `NETWORK_OF`, a list that only shrinks; no app code changes to type them.
- **US2** runs last, in its own pull request, exception list starting empty. Owner decision on T031 (2026-12-10), "type the id": the build with Powerups compiled off aliases `powerups/index.ts` to `index.off.ts`, which exports no manifest (it imports the type `PowerupId` only, erased), so an app importing a manifest would break that build or carry Powerup code into it. The 17 literals stay written; the value each one is compared with, passed to or searched in becomes `PowerupId`, a union that holds it (`HomeSubTabKey`) or `'<id>' satisfies PowerupId`, through type-only imports, so `tsc` rejects a misspelt or renamed id, and no manifest is imported by the apps. Rule 3 therefore flags a Powerup-id literal whose partner accepts any string, in a file that imports Powerup code, and accepts a partner typed `PowerupId` or a union that holds it. This wins over every sentence of spec, research R6, data-model, T032–T034 and T037 that says the literal is replaced by `<x>Manifest.id`.
- **Order of the pull requests**: US1 → US3 → US4 → US2 (plan "Phasing" lists US1, US2, US3, US4). US3 and US4 depend only on PR1's check, and US2 depends on nothing they add, so the reorder costs no extra work. It also removes a gap: the index of US4 shows the count of `UNCOVERED_FLOWS` and `index.json` carries the list, which exist only after US3 (data-model "Index", "JSON index").

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with the other [P] tasks of its phase (different files, no dependency). Agents here run one at a time, so [P] only says the order inside that group does not matter.
- **[Story]**: US1–US4 from spec.md.
- Every task ends in **Done when**: a command and the result it must show.

## Shared definitions

**Node 24 first, in every shell**: `export PATH="$HOME/Library/Application Support/Herd/config/nvm/versions/node/v24.21.0/bin:$PATH"`. Never name a dotenv secrets file in a shell command.

**Phase gate (G)**, run from the repository root:

```sh
pnpm format:check
pnpm check:no-secrets && pnpm check:hidden-unicode
pnpm check:dead-code
pnpm check:cycles
pnpm check:architecture:test && pnpm check:architecture
pnpm check:contracts:test && pnpm check:contracts      # exists from T017 on
```

**G+ (only when a file under `apps/` or `packages/` other than a contract changed: the US2 phase)**:

```sh
pnpm typecheck && pnpm lint && pnpm test
pnpm --filter @salmon/extension build
VITE_POWERUPS=off pnpm --filter @salmon/extension build && pnpm check:powerups-bundle apps/extension/dist/chrome-mv3
pnpm --filter @salmon/mobile export:check
```

**What the pre-commit hook already runs** (`.githooks/pre-commit`): `prettier --check` on the staged files, `check:no-secrets`, `check:hidden-unicode`, `check:parity`, `check:dead-code`, `check:cycles`, `check:single-kit`, `check:architecture`, and `check:contracts` once T017 adds it. It does **not** run `format:check` over the tree, either `node --test` suite, typecheck, lint, unit tests or builds; G and G+ cover those. `pnpm lint` and `pnpm typecheck` do not cover `scripts/` (plan "Constitution Check", Quality gates), so the scripts are covered by their own test files.

**Lessons carried from the backend's two reviews**, each with the task that tests it:

| Lesson                                                                                                                                         | Test in          |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `kind`, every value's type and every nested key validated before anything is judged or rendered                                                | T006             |
| Secret-shaped values refused: any `://`, `host.tld/path`, a 20+ character run with a digit; a base58 program address is refused like any token | T006, T025       |
| Programs shown by constant name (`MEMO_PROGRAM`), never by address                                                                             | T025             |
| Backslash and pipe escaped in table cells; every Mermaid label quoted, `"` → `#quot;`                                                          | T006, T025       |
| The CLI runs when started through a symlink (entry compared by real path)                                                                      | T003, T006       |
| Every test removes every temp folder it made                                                                                                   | T006, T026, T032 |
| Deterministic output: no dates, no machine paths, code-point ordering, `\n` only                                                               | T025             |
| `--write` writes nothing while any contract has a shape error                                                                                  | T026             |
| `docs/features/** text eol=lf` in `.gitattributes`                                                                                             | T028             |
| A rule near the top of AGENTS.md sends "how does X work in the app" to `docs/features/` first                                                  | T029             |

Reference implementations (read-only): the frontend's `scripts/check-architecture.mjs` and `scripts/check-architecture.test.mjs` (style, `repo()` fixture builder, `afterEach` cleanup); the backend's `~/Desktop/Repositories/salmon-wallet-backend/scripts/check-contracts.mjs` (`finding` line 127, `looksSecret` 130, `TYPES` 147, `CANNOT_JUDGE` 960, `cell` 970, `label` 978, `render` 1234, real-path entry 1303) and its `check-contracts.test.mjs` (the `roots` cleanup list, the symlink test at "the command runs when started through a symlink").

---

## Phase 1: Setup (PR1)

**Read**: plan.md "Technical Context"; research.md "R14. Wiring and time budget" (the `package.json` row), "R12. One script, and drift against the backend's".

**Touches**: `package.json`, `pnpm-lock.yaml`, `scripts/check-architecture.mjs`, `scripts/check-architecture.test.mjs`.

- [x] T001 Add root devDependencies `js-yaml` `^4.3.2` and `typescript` `~5.9.2` in `package.json`, then `pnpm install`. **Done when**: `pnpm install --frozen-lockfile` succeeds; `git diff pnpm-lock.yaml` changes only the root importer (no new package entry under `packages:`); `node -e "import('js-yaml').then(m=>console.log(typeof m.load)); console.log(require('typescript').version)"` prints `function` and `5.9.3`.
- [x] T002 In `scripts/check-architecture.test.mjs` add two failing tests: (a) `againstList` and `sources` are exported, and `againstList` names the script given to it in the "is fixed. Delete it from the list in <script>" message; (b) the CLI prints `architecture: ` when started through a symlink to it (copy the backend's symlink test; push the temp folder to a list that `afterEach` removes). **Done when**: `pnpm check:architecture:test` fails on exactly these two tests.
- [x] T003 In `scripts/check-architecture.mjs`: export `sources` and `againstList` (add a last parameter, the script path shown in the "Delete it from the list in …" message, defaulting to `scripts/check-architecture.mjs`); compare the CLI entry by `realpathSync(process.argv[1])`. Its two rules and its output stay as they are. **Done when**: `pnpm check:architecture:test` passes and `pnpm check:architecture` prints the same line as before (`architecture: no new finding (2 backend-call and 2 network-call entries left to fix)`).

---

## Phase 2: Foundational — loader, shape, code model (PR1)

**Read**: plan.md "Design" → "The check, in the order it runs" steps 1–4 and "How a route key is derived, by example"; research.md R1, R2, R3, R5, R7, R12, R13; data-model.md "Join keys …", "Feature contract — fields common to both kinds" (the table and the validation bullets under it), "Network declarations".

**Touches**: `scripts/check-contracts.mjs` (new), `scripts/check-contracts.test.mjs` (new).

**Checkpoint**: the check loads, validates and models the code; no Powerup rule yet.

- [x] T004 Create `scripts/check-contracts.test.mjs` with the fixture builder: a `repo(files, contracts)` helper writing a minimal valid repository into `mkdtempSync(path.join(tmpdir(), 'contracts-'))` (a `registry.ts` with one manifest `as const satisfies PowerupManifest`, its folder, `storage/types.ts` with `STORAGE_KEYS`, `types/blockchain.ts` with the three network id unions, `locales/en/translation.json`, `api/client.ts`), a `contract(overrides)` helper written with js-yaml's `dump`, and an `afterEach` that removes every folder pushed to `roots`. One test: the minimal repository has no finding. **Done when**: `node --test scripts/check-contracts.test.mjs` fails only because `./check-contracts.mjs` does not exist.
- [x] T005 Create `scripts/check-contracts.mjs` with the header comment (what it checks, the fix, "add to a list only with the owner's agreement", usage), `check(root, lists)` returning findings, and a CLI that prints `contracts: …` and exits 1 on findings. **Done when**: the T004 test passes.
- [x] T006 Add failing shape and helper tests to `scripts/check-contracts.test.mjs` (data-model validation bullets; backend test names in brackets): not YAML; a YAML list; unknown top-level key; missing required key; missing or unknown `version` naming the known versions; empty `owner`; unknown `kind` judged no further; a value of the wrong type and an unknown nested key (in `onFailure[]`, `storage[]`, `networkNode`, `handoffs[]`), the file judged no further; secret-shaped strings (`https://x`, `api.host.io/path`, a 20-character run with a digit, a base58 program address); `id` not equal to the file stem; two contracts with one id; the shared helper table copied from the backend (`looksSecret`, `cell` escaping `\` and `|`, `label` quoting and `#quot;`, `finding` format `<id> <field>: <what>\n  <fix>`); the CLI runs through a symlink. **Done when**: `node --test scripts/check-contracts.test.mjs` fails on each new test.
- [x] T007 Implement steps 1–3 in `scripts/check-contracts.mjs`: load every `*.contract.yaml` under `packages/*/src`, `apps/*/src`, `apps/mobile/app`, sorted; shape validation with a `TYPES` table as the backend's; identity (id = stem, unique). Copy `finding`, `looksSecret`, `cell`, `label` from the backend unchanged. A file that fails shape is not judged further. **Done when**: every T004–T006 test passes.
- [x] T008 Add failing code-model tests: module resolution (relative, `@salmon/shared[/x]`, `@salmon/ui[/x]`, `@/x` per app, `.ts`/`.tsx`/`index` candidates, bare packages not followed); the symbol walk (`export *`, `export { a } from`, `import * as`, `this.member` → `Class.member`, `extends` followed and `implements` not, module-level side effects followed, a name in a comment or a type position not followed); route keys, one test per row of plan "How a route key is derived, by example"; a variable first argument is a finding; a typed or defaulted `networkId` resolves; an untyped one is a finding naming `NETWORK_OF`, an entry that resolves on its own or no longer exists is stale; node calls (`.send()`, `.subscribe()`, an `@solana/*` helper with an `rpc` argument); `fetch` to a constant `https://` host → `direct <host>`, otherwise `direct <file>#<symbol>`; `new JsonRpcProvider` → `ethereum-node <file>#<symbol>`; `api/test-backend.ts` and test files skipped. **Done when**: `node --test scripts/check-contracts.test.mjs` fails on each new test.
- [x] T009 Implement step 4 (code model) in `scripts/check-contracts.mjs` with `ts.createSourceFile` only (no program, no type checker), reusing `sources` from `check-architecture.mjs`, with per-(directory, specifier, app) resolution caches; add `NETWORK_OF` with the 12 `file#symbol` entries of research R5 ("The 12 unresolved sites"), checked both ways with `againstList(…, 'scripts/check-contracts.mjs')`. **Done when**: all tests pass, and `node -e "import('./scripts/check-contracts.mjs').then(m=>console.log(Object.keys(m.NETWORK_OF).length))"` prints `12` and the real-tree run reports no `NETWORK_OF` finding.

---

## Phase 3: User Story 1 — Powerup manifests tell the truth (P1) (PR1)

**Goal**: each Powerup's contract declares what its code reaches; a mismatch either way fails.

**Independent test**: `pnpm check:contracts` passes on the four Powerups; every fixture below fails naming the Powerup, the field and the fix.

**Read**: plan.md "Design" steps 3, 5, 6 (hand-offs only), 7; research.md R4, R8, R9; data-model.md "Powerup contract (`kind: powerup`)"; `specs/047-feature-contracts/contracts/memo.contract.yaml`, `payments.contract.yaml`.

**Touches**: `scripts/check-contracts.mjs`, `scripts/check-contracts.test.mjs`, `packages/shared/src/powerups/{memo,payments,swap,skr}/<id>.contract.yaml` (new), `package.json`, `.github/workflows/ci.yml`, `.githooks/pre-commit`, `README.md`, `CONTRIBUTING.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `AGENTS.md`.

- [x] T010 [US1] Add failing Powerup tests to `scripts/check-contracts.test.mjs`: a registry manifest with no contract; a Powerup contract in a folder with no registry manifest; each forbidden key (`networks`, `permissions`, `endpoints`, `programs`, `requires`, `entries`); a route the code calls and the contract omits (message names Powerup, route, calling file, "declare the route or remove the call"); a declared route, node read or endpoint the code no longer reaches; non-empty `programs` with no `allowedPrograms: <m>.programs`; `programs: []` with a reference to `useRequestSignature`; a `direct <host>` not in `endpoints`; a `<chain>-{env}` route whose chain is not in the manifest's `networks`; a `storage.key` not in `STORAGE_KEYS`; a `copy` key missing from the main locale and from the Powerup's `locales/en.json`; a `leavesDevice` party not reached, and a reached party with no entry; a `handoffs[]` whose `via` does not reach `at`, and one that does (its route then counts); the screens are the importers outside the folder (R8). **Done when**: each new test fails.
- [x] T011 [US1] Implement Powerup identity, references, hand-offs and reach (plan steps 3, 5, 6 for hand-offs, 7) in `scripts/check-contracts.mjs`, reading manifests and `MANIFESTS` with the parser. **Done when**: `node --test scripts/check-contracts.test.mjs` passes.
- [x] T012 [P] [US1] Create `packages/shared/src/powerups/memo/memo.contract.yaml` and `packages/shared/src/powerups/payments/payments.contract.yaml` from the worked examples in `specs/047-feature-contracts/contracts/` (drop the "Committed as" line). **Done when**: `node scripts/check-contracts.mjs` reports no finding for `memo` or `payments`.
- [x] T013 [P] [US1] Create `packages/shared/src/powerups/swap/swap.contract.yaml` and `packages/shared/src/powerups/skr/skr.contract.yaml`: routes and node reads from research R9 (swap also `ft/verified`); `leavesDevice`, `storage` and `onFailure` read from the code of each folder (copy keys that exist in the locale files). Owner `Luca`. **Done when**: `node scripts/check-contracts.mjs` prints `contracts: ` with no finding, and `pnpm exec prettier --check 'packages/shared/src/powerups/**/*.contract.yaml'` passes.
- [x] T014 [US1] Add a test "the real tree passes" to `scripts/check-contracts.test.mjs` that runs `check` on the repository root and expects `[]`, and prints nothing machine-specific. **Done when**: `node --test scripts/check-contracts.test.mjs` passes.
- [x] T015 [US1] Wire it: `package.json` scripts `check:contracts` (`node scripts/check-contracts.mjs`) and `check:contracts:test` (`node --test scripts/check-contracts.test.mjs`); `.github/workflows/ci.yml` job `checks`, step "Feature contracts" right after "Architecture rules", running the test file then the check, with a two-line comment in the style of its neighbours; `.githooks/pre-commit` adds `pnpm check:contracts` after `pnpm check:architecture`. **Done when**: `pnpm check:contracts:test && pnpm check:contracts` passes and `grep -n "check-contracts\|check:contracts" .github/workflows/ci.yml .githooks/pre-commit package.json` shows the four lines.
- [x] T016 [US1] Document it (AGENTS.md "Gates that carry a baseline": a new `scripts/check-*.mjs` updates README, CONTRIBUTING, the PR template and CI): one line each in `README.md` (beside line 226 and in the list near line 331), `CONTRIBUTING.md` (beside line 27), `.github/PULL_REQUEST_TEMPLATE.md` (beside the `check:architecture` item); in `AGENTS.md` "Verification" a "Feature contracts" bullet after "Architecture" (what it checks, that `NETWORK_OF` only shrinks, the fix is typing the parameter). **Done when**: `grep -c "check:contracts" README.md CONTRIBUTING.md .github/PULL_REQUEST_TEMPLATE.md AGENTS.md` shows at least 1 per file and `pnpm format:check` passes.
- [x] T017 [US1] Run G. **Done when**: every command of G exits 0.

**PR boundary — PR1 ends here** (US1: Powerup contracts). The supervisor verifies G, commits, pushes and opens PR1. Changed outside `scripts/`: the four contract files and the wiring and doc files listed above; no app code.

---

## Phase 3b: fixes from the review of 74e19edf (still inside PR 1)

Each fix is test-first: a fixture test that fails, then the code. Gate G at the end; `pnpm -s check:contracts` on the real tree must end with no finding.

- [x] V01 Only `kind: powerup` is a known kind until the flow rules exist (Phase 4 adds `flow` back together with its checks); the flow-only keys leave the script.
- [x] V02 A hand-off names who makes the call (`from: file#symbol`); its `at` counts as reached only when the Powerup's own walk, without hand-offs, reaches `from`. A Powerup that stops using the caller makes the routes behind the hand-off stale, and the check says so. The two real contracts that use hand-offs are updated.
- [x] V03 `via` must import `at` (or its class) directly; a file that only reaches it transitively is refused. The real contracts name the file that makes the link.
- [x] V04 A call to `trackEvent` (and the first-time helpers that send an event) counts as reaching `POST /v1/events`. `memo`, `payments` and `swap` declare that route and say in `leavesDevice` what the event carries (event name, outcome, the anonymous install id, the platform) and that it leaves only when the user accepted analytics. Verify each sentence in `packages/shared/src/analytics/`.
- [x] V05 The walk also starts from the components each app mounts for a Powerup (`getPowerupTab` in `apps/mobile/src/powerups/index.ts`, the branches of `apps/extension/src/pages/home/powerupBodies.tsx`), and a file counts as a screen of the Powerup only when it imports one of its hooks or components, never a constant alone.
- [x] V06 Any use of `apiClient`, `staticApiClient` or the re-exported `axios` that is not `.<verb>(literal or template)` is the finding "not a literal": an alias, a destructured verb, `.request({url})`, a call of the client itself, a wrapper imported through a barrel. The import is matched by the resolved symbol.
- [x] V07 A path that does not start with `/` (a template that opens with an interpolation) is the finding "not a literal", never a key silently dropped.
- [x] V08 `import('x')` and `require('x')` with a literal count as a use of the whole module.
- [x] V09 A node read is any call `X.m(…)` where `X` comes from `solanaRpcFor()` or `createSolanaRpc()` or is a parameter typed as the RPC client, whether or not `.send()` is chained on the same expression (the two reads in `blockchain/solana/confirm.ts` are seen). The real contracts and `NETWORK_OF` follow whatever this adds.
- [x] V10 `sources()` also reads `apps/mobile/hooks` and `apps/mobile/utils`, and resolving `X.ts` also walks `X.native.ts` and `X.web.ts`. If this adds a finding to `check:architecture`, stop on this item and report it: the lists there change only with the owner's agreement.
- [x] V11 `packages/shared/src/test-utils` is not production code for either script.
- [x] V12 A `fetch` counts as the Salmon backend only when its address comes from the API or analytics address helpers; any other unreadable address is its own finding.
- [x] V13 `storage[].use` is one of `read`, `write`, `read-write`; no human-written text is empty; a `copy` key must be a string in the locale file, not a group of keys.
- [x] V14 `looksSecret` also refuses `user:password@host` and a host followed by a query string with a value.
- [x] V15 A registry the check cannot read (`MANIFESTS` not a literal list of identifiers) is one finding that says so; a secret-shaped finding names which entry of the field, never the value.
- [x] V16 The four real contracts against the code: memo's length case says what the app does (the byte count shows it and the sign button stays off) and gains the unknown-outcome case; payments' three sentences are rewritten (watching happens while a request is open on screen and once when the list opens; the balance route feeds the fiat line; "builds and signs nothing" does not hide the Pay button that leads to Send); every contract that calls the backend names the platform header in `leavesDevice`; the shared failure texts the Powerup can show are in `onFailure`; a storage key the Powerup reads through shared code (`HIDDEN_BALANCE`) is listed. Each sentence carries the file and line that proves it in your report.
- [x] V17 Simplifications: helpers only the tests use leave the script until the generator needs them; the locale table is built once; identity is computed once.

**PR boundary**: PR 1 ends here.

## Phase 4: User Story 3 — A verified answer about transaction history (P2) (PR2)

**Goal**: the history flow has a checked contract, and every other flow is on a list that only shrinks.

**Independent test**: `pnpm check:contracts` passes with the history contract; each fixture below fails naming the feature, the file and the piece.

**Read**: spec.md "What exists today" → "Transaction history, as the code runs it"; plan.md "Design" steps 5, 6, 8; research.md R4 (the link table), R10; data-model.md "Flow contract (`kind: flow`)", "Uncovered list"; `specs/047-feature-contracts/contracts/transaction-history.contract.yaml`.

**Touches**: `scripts/check-contracts.mjs`, `scripts/check-contracts.test.mjs`, `packages/shared/src/hooks/transaction-history.contract.yaml` (new), `AGENTS.md`.

- [x] T018 [US3] Add failing flow tests to `scripts/check-contracts.test.mjs`: `entries.mobile.file` outside `apps/mobile/app/` or a `route` that is not its Expo Router path (groups removed, `index` dropped); `entries.extension.page` not a member of `PageView`; an entry or an `alsoFrom` file whose walk reaches no first step; a step `at` whose file is missing or whose symbol is only re-exported there; a step that reaches neither the next step nor its `handoff.via` proof (message names the broken link); a link carried by a hand-off passes; `networkNode.at` included in the walk; an unknown network id, an empty `networks`, a chain with no network; a contract not beside its first step's file; a route the chain calls that the contract omits (names feature, file, route); modules in the wrong order with every link present pass. **Done when**: each new test fails.
- [x] T019 [US3] Add failing uncovered-list tests: an enumerated unit no flow contract declares and the list omits fails ("add a flow contract; adding to the list needs the owner's agreement"); an entry a flow contract now declares, and an entry whose unit no longer exists, fail ("delete it from the list"); a route declared only by a Powerup contract is still uncovered; while any contract has a shape error, the list is not compared. **Done when**: each new test fails.
- [x] T020 [US3] Implement `kind: flow` (entries, `alsoFrom`, chains and hand-offs, networks, placement) and step 8's `UNCOVERED_FLOWS` comparison in `scripts/check-contracts.mjs`, with `againstList(…, 'scripts/check-contracts.mjs')`. **Done when**: `pnpm check:contracts:test` passes except the real-tree test.
- [x] T021 [US3] Create `packages/shared/src/hooks/transaction-history.contract.yaml` from the worked example (drop the "Committed as" line). **Done when**: `node scripts/check-contracts.mjs` reports no finding for `transaction-history` other than uncovered-list findings.
- [x] T022 [US3] Fill `UNCOVERED_FLOWS` in `scripts/check-contracts.mjs`, sorted by code point, from the check's own enumeration. Expect the 51 entries of data-model "Uncovered list"; if the run gives another set, keep the run's and report the difference instead of forcing 51. **Done when**: `pnpm check:contracts:test && pnpm check:contracts` passes and `node -e "import('./scripts/check-contracts.mjs').then(m=>console.log(m.UNCOVERED_FLOWS.length))"` prints the count reported.
- [x] T023 [US3] Extend the AGENTS.md "Feature contracts" bullet: `UNCOVERED_FLOWS` only shrinks; covering a flow means a flow contract beside its first step and deleting its entries; point to `specs/047-feature-contracts/quickstart.md` "Cover a flow that has no contract". **Done when**: `pnpm format:check` passes.
- [x] T024 [US3] Run G. **Done when**: every command of G exits 0.

**PR boundary — PR2 ends here** (US3: transaction-history contract and the uncovered list). This is the inventory the later folder-per-flow migration needs. No app code changed.

---

## Phase 5: User Story 4 — Generated pages that cannot drift (P2) (PR3)

**Goal**: one page per contract, an index and a JSON index, rebuilt by one command; CI fails on any difference.

**Independent test**: edit a contract without regenerating → fails; `pnpm generate:contracts` → passes; edit a page by hand → fails; two runs → byte-identical.

**Read**: plan.md "Design" step 9 and "Generator"; research.md R11, R13; data-model.md "Generated page (`docs/features/<id>.md`)", "Index (`docs/features/README.md`)", "JSON index (`docs/features/index.json`)", the party display names under "Join keys …"; `specs/047-feature-contracts/contracts/index.example.json`.

**Touches**: `scripts/check-contracts.mjs`, `scripts/check-contracts.test.mjs`, `package.json`, `.prettierignore`, `.gitattributes` (new), `docs/features/*` (generated), `AGENTS.md`, `README.md`, `CONTRIBUTING.md`.

- [x] T025 [US4] Add failing render tests to `scripts/check-contracts.test.mjs`: rendering twice is byte-identical; no output contains a date pattern, the fixture root path or `\r`; sections in data-model order; a `mermaid` fence with `flowchart TD`, every label quoted, `"` as `#quot;`, hand-off edges dashed with "handed over at run time, wired in <via>"; each fact row marked `check` or `reviewer`; programs shown by constant name and no base58 address in any file; every generated file passes `looksSecret`; table cells escape `\` and `|`; the index has one row per contract sorted by id with its link and the line "Flows without a contract yet: N"; `index.json` key order and `format: 1` as `index.example.json`, lists sorted by code point except chain steps and failures, ends with one `\n`. **Done when**: each new test fails.
- [x] T026 [US4] Add failing generated-output tests: a stale page, a hand-edited page, a missing page and an orphan page under `docs/features/` each fail naming the file and `pnpm generate:contracts`; with a shape error in any contract, `--write` writes nothing (the fixture's `docs/features/` is byte-identical before and after) and no page is compared; every test's temp folder is removed. **Done when**: each new test fails.
- [x] T027 [US4] Implement the renderer, step 9 and `--write` in `scripts/check-contracts.mjs` (page skeleton and `CANNOT_JUDGE` wording from the backend, adapted to data-model "Generated page" item 9). **Done when**: `pnpm check:contracts:test` passes except the real-tree test.
- [x] T028 [US4] Add `generate:contracts` (`node scripts/check-contracts.mjs --write`) to `package.json`; add `docs/features/` to `.prettierignore` under "Generated / vendored"; create `.gitattributes` with the backend's two lines (`# Generated by pnpm generate:contracts; …` and `docs/features/** text eol=lf`); run `pnpm generate:contracts`. **Done when**: `ls docs/features` shows `README.md`, `index.json` and the five pages; `pnpm check:contracts` passes; running `pnpm generate:contracts` again leaves `git status --short docs/features` unchanged.
- [x] T029 [US4] In `AGENTS.md` "What this repo is", add a rule near the top: to answer "how does X work in the app", read `docs/features/README.md` first, never edit it by hand, rebuild with `pnpm generate:contracts`. Add the generate command beside `check:contracts` in `README.md` and `CONTRIBUTING.md`. **Done when**: `sed -n 1,30p AGENTS.md | grep -c docs/features/README.md` prints 1 and `pnpm format:check` passes.
- [x] T030 [US4] Run G. **Done when**: every command of G exits 0.

**PR boundary — PR3 ends here** (US4: generated pages and index). No app code changed. If the owner does not confirm US2, Phase 7 runs here and this is the last pull request.

---

## Phase 6: User Story 2 — Powerup ids come from the manifests (P1) (PR4)

**Goal**: a Powerup id is written only in its manifest; a type-aware rule flags hand-written ids and ignores the same words with other meanings.

**Independent test**: on the current code the rule reports exactly the 17 genuine lines in 4 files and none of the other-meaning uses; after T034 it reports none.

**Read**: spec.md "What exists today" → "Powerup ids written by hand"; plan.md "Phasing" row 2, "Risks" row 3; research.md R6; data-model.md "Powerup-id exceptions (US2)", "State of a hand-written id …".

**Touches**: `scripts/check-architecture.mjs`, `scripts/check-architecture.test.mjs`, `apps/extension/src/pages/home/powerupBodies.tsx`, `apps/extension/src/pages/home/HomePage.tsx`, `apps/mobile/app/(app)/(tabs)/index.tsx`, `apps/mobile/src/powerups/index.ts`, `AGENTS.md`; possibly `packages/shared/src/powerups/index.off.ts` (T031 decides).

- [x] T031 [US2] **Needs the owner's confirmation before it starts.** The four files are app interface files. Present to the owner: the 17 lines (research R6 "Hits by file"; T033 reproduces them), the replacement (`<x>Manifest.id`), and how the id reaches the Powerups-off build. `packages/shared/src/powerups/index.off.ts` exports no manifest (it says "the off build still never reaches the registry or a manifest"), and both bundlers alias `powerups/index.ts` to it, so an app file that imports `memoManifest` from `@salmon/shared/powerups` breaks the off build. Bring the option to choose: (a) keep the literal only where the off build needs it, typed `PowerupId`, and list it in `KNOWN_POWERUP_ID_LITERALS`; (b) export the ids from the off twin, which writes them by hand a second time; (c) another place the owner names. **Done when**: the owner's answer is recorded in this task's line by the supervisor. **Answer (owner, 2026-12-10): "type the id"** — none of (a)–(c): the literals stay, their partners are typed `PowerupId` / `HomeSubTabKey` / `satisfies PowerupId`, no manifest is imported by the apps, `index.off.ts` untouched, `KNOWN_POWERUP_ID_LITERALS = []` (see "Decisions taken after the plan").
- [x] T032 [US2] Add failing rule-3 tests to `scripts/check-architecture.test.mjs` (fixture repositories with a `tsconfig.json` per package and `registry.ts` deriving `PowerupId`; TypeScript loaded relative to the script, the fixture has no `node_modules`): findings for `id === 'payments'` with a `PowerupId` partner, `tab.key === 'skr'` typed as a union containing every id, `.includes('skr')` on a `string[]` in a file that imports Powerup code; no finding for `transaction.type === 'memo'` (`TransactionType`), `case 'memo'` on a `string` in a file that does not import Powerup code (the Solana Pay field), the review row `key: 'memo'` (`"memo" | "requestedBy" | "for"`), `action === 'swap'` (`TransactionAction | undefined`), a literal in a type position, a comment, and `packages/shared/src/analytics/events.ts`; a `KNOWN_POWERUP_ID_LITERALS` entry whose file no longer writes the id fails with "is fixed. Delete it". **Done when**: `pnpm check:architecture:test` fails on each new test and passes the existing ones. Under T031's decision a `PowerupId` or `HomeSubTabKey` partner is the accepted case, so `id === 'payments'` against `PowerupId`, `tab.key === 'skr'` against a union holding every id and `'skr' satisfies PowerupId` are no-finding fixtures, and the finding fixtures use `string` partners (`===`, `case`, `.includes`, a parameter).
- [x] T033 [US2] Implement rule 3 in `scripts/check-architecture.mjs` as research R6 states (parser pre-filter, one program per tsconfig, `isTypeAssignableTo(PowerupId, partner)`, `string` partners only in files that import Powerup code), with `KNOWN_POWERUP_ID_LITERALS = []` (or T031's entries) and `POWERUP_ID_LIST_OWNERS = ['packages/shared/src/analytics/events.ts']`; extend the header comment with rule 3, its fix and its ceiling (research R6 "Ceiling"); the CLI summary line names the count of the new list. **Done when**: `pnpm check:architecture:test` passes, and `node scripts/check-architecture.mjs 2>&1 | grep -c '^powerup id'` prints `17` (findings labelled `powerup id`) with files `powerupBodies.tsx` 5, `HomePage.tsx` 4, `(tabs)/index.tsx` 4, `apps/mobile/src/powerups/index.ts` 4. Under T031's decision the rule flags 13 of the 17 lines (in 10 `'<file> <id>'` findings: `HomePage.tsx` and `(tabs)/index.tsx` 2 lines each); the other 4 already had a `HomeSubTabKey` partner.
- [x] T034 [US2] Replace the 17 literals in the four app files as T031 decided; no behaviour, screen or copy change (FR-017). **Done when**: `pnpm check:architecture` passes, and G+ passes (including the Powerups-off extension build with `check:powerups-bundle` and the mobile `export:check`).
- [x] T035 [US2] Update the AGENTS.md "Architecture" bullet with rule 3 (a Powerup id is read from its manifest; the analytics closed list is the one permanent exception; the exceptions list only shrinks). **Done when**: `pnpm format:check` passes.
- [x] T036 [US2] Run G and G+. **Done when**: every command exits 0.

**PR boundary — PR4 ends here** (US2: Powerup ids), after Phase 7.

---

## Phase 7: Final gate (end of the last pull request: PR4, or PR3 if US2 waits)

- [x] T037 Run G (and G+ if Phase 6 ran); time the two checks, three runs each: `for i in 1 2 3; do /usr/bin/time -p pnpm -s check:contracts; done 2>&1 | grep real` and the same for `check:architecture`. Budget: each under 5 s, and their sum under 5 s for the pre-commit hook (plan measured 0.53 s and 2.5–3.3 s; `check:architecture` without rule 3 measured 0.31 s on 2026-12-10). Diff check: `git diff --name-only main -- apps packages | grep -v '\.contract\.yaml$'` prints nothing, or, when Phase 6 ran, only the four files of T034 (and `index.off.ts` if T031 chose it). **Done when**: all pass; the six timings and the diff output go into the pull request description.

---

## Dependencies

- Phase 1 → Phase 2 → Phase 3 (PR1). Phase 4 (PR2) needs PR1. Phase 5 (PR3) needs PR1 and, for the uncovered count in the index, PR2. Phase 6 (PR4) needs only Phase 1's T003, plus the owner's confirmation (T031). Phase 7 closes the last pull request.
- Inside a phase: a test task always precedes the task that makes it pass (T002→T003, T004→T005, T006→T007, T008→T009, T010→T011, T018/T019→T020, T025/T026→T027, T032→T033).

## Parallel opportunities

- T012 and T013 (different contract files). Nothing else: the remaining tasks share `check-contracts.mjs` or its test file.

## Implementation strategy

PR1 is the MVP: four checked Powerup contracts, no app file touched. PR2 adds the history inventory the next stage of the programme needs. PR3 makes the pages. PR4 waits on the owner.

## Follow-ups (not tasks of this feature)

- Backend: an `index.json` of the same `format` from its `check-contracts.mjs`; the shared helper test table kept identical on both sides.
- Cross-repository check: join frontend route keys with backend contract triggers (a backend `{param}` after `/v1/` matches any `<chain>-{env}`), and the Powerup registry's programs.
- Knowledge base (SOT): pull `docs/features/` into the vault.
- Folder-per-flow migration, starting from the transaction-history contract.
- Resolving the Bitcoin relay calls to `direct mempool.space` / `direct blockstream.info` (data-model "Uncovered list").
- Typing the 12 `NETWORK_OF` parameters, which empties the list.
