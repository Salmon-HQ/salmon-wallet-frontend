# Implementation Plan: Feature contracts in the wallet frontend

**Branch**: `feat/047-feature-contracts` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/047-feature-contracts/spec.md` (committed at `cbe761b6`), with the owner's decisions of 2026-12-10: FR-010 (one uncovered unit = one backend route key or one direct network call, enumerated from the code) and FR-016 (a Powerup's node reads live in its contract and page only); everything a reader sees comes out of the code or the contracts, generated output is never edited and CI fails when it differs.

## Summary

One script, `scripts/check-contracts.mjs`, reads every production TypeScript file with the TypeScript parser (no type checker, 0.53 s for 1,395 files), follows symbols across imports and barrels, and derives from the code every backend route key, every Solana node call and every other direct call. Each Powerup gets `<id>.contract.yaml` beside its manifest, and each covered flow gets one beside the first module of its chain; the check compares each contract with what its code reaches, both ways, and with the existing sources of truth (manifest, storage keys, translation files, network ids, the extension's page keys, the Expo routes). Links no import carries (an account object, an injected fetcher) are declared as hand-offs and proven through the file that wires them. With `--write` the same run renders one page per contract with a Mermaid flowchart, a Markdown index and a JSON index under `docs/features/`; without it, CI fails on any difference. Powerup ids written by hand are a third rule of `scripts/check-architecture.mjs` that uses the type checker (2.5–3.3 s) and finds all 17 genuine lines and none of the other-meaning uses. The design copies the backend's (spec 023) loader, validation order, secret refusal, `againstList`, page skeleton and `--write`, and differs where the frontend's code differs: symbols instead of files, hand-offs, route keys derived from calls instead of a route table.

## Technical Context

**Language/Version**: Node 24 ESM scripts (`.mjs`), reading TypeScript 5.9 / React 19 sources.

**Primary Dependencies**: `typescript` 5.9.3 (parser for the contract check, type checker for the id rule) and `js-yaml` 4.3.2, both already in the lockfile; both become root devDependencies so knip's root workspace (`knip.json:5`, entries `scripts/*.mjs`) does not report them as unlisted. No new package.

**Storage**: N/A. Output files: `docs/features/<id>.md`, `docs/features/README.md`, `docs/features/index.json`.

**Testing**: `node:test` suites on throwaway fixture repositories (`scripts/check-contracts.test.mjs`, extended `scripts/check-architecture.test.mjs`), as `check-architecture.test.mjs` does; each test removes its temp folder.

**Target Platform**: developer machines (pre-commit) and the CI job `checks`.

**Project Type**: repository tooling in a pnpm + turbo monorepo; no app code changes beyond replacing hand-written Powerup ids (US2).

**Performance Goals**: `check:contracts` under 5 s (measured 0.53 s for parse, enumeration, walks and links); `check:architecture` with rule 3 measured 2.5–3.3 s.

**Constraints**: FR-017 (no behaviour or UI change); free tooling; generated files never edited; no secret-shaped value in contracts or pages (no URLs, no program addresses).

**Scale/Scope**: 5 first contracts (4 Powerups, transaction history); 26 backend call sites, 17 Solana node methods plus 5 library helpers, 5 production `fetch` sites, 1 Ethereum provider; 51 uncovered units; 12 network declarations.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                               | Status            | How                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Ownership boundaries                 | PASS              | Tooling under `scripts/`, contracts beside the code they describe (`packages/shared/src/powerups/<id>/`, `packages/shared/src/hooks/`), output under `docs/features/`. No code moves.                                                                                                                                                                                                                                                                           |
| II. Shared code has three consumers     | PASS              | `check-architecture.mjs` gains exports (`againstList`, `sources`) used by `check-contracts.mjs`; its CLI output and current rules are unchanged. US2 edits four app files (`powerupBodies.tsx`, `HomePage.tsx`, `apps/mobile/app/(app)/(tabs)/index.tsx`, `apps/mobile/src/powerups/index.ts`) to read ids from the manifests already exported by `@salmon/shared/powerups`. Backend route keys checked against the sibling repository read-only (research R5). |
| III. Wallet safety                      | PASS              | No change under `crypto`, `storage`, signing or auth. The programs rule only reads that `allowedPrograms: <manifest>.programs` is present.                                                                                                                                                                                                                                                                                                                      |
| IV. Bilingual strings                   | PASS              | No new copy. Contracts reference existing keys; the check proves each exists in English; `check:i18n` keeps Spanish parity.                                                                                                                                                                                                                                                                                                                                     |
| V. Functional coverage first            | PASS              | Every finding class of FR-007, FR-009, FR-010, FR-013 has a fixture (SC-002), plus the four other-meaning uses (SC-003) and a byte-identical double render.                                                                                                                                                                                                                                                                                                     |
| VI. Ask rather than guess               | PASS, 2 questions | Open questions in the report: the US2 app-file edits (UI files, the owner's rule "describe before editing UI"), and whether node methods are the right unit of the uncovered list. Defaults chosen and stated.                                                                                                                                                                                                                                                  |
| Quality gates                           | PASS              | `pnpm lint`/`typecheck` do not cover `scripts/` today; the new scripts follow `check-architecture.mjs`'s style and are run by their own tests in CI.                                                                                                                                                                                                                                                                                                            |
| Twin components                         | N/A               | No DOM/native pair added or changed; `CROSS_PLATFORM_CLONE_LINES_MAX` unaffected.                                                                                                                                                                                                                                                                                                                                                                               |
| AGENTS.md "Gates that carry a baseline" | PASS              | The new lists (`UNCOVERED_FLOWS`, `NETWORK_OF`, `KNOWN_POWERUP_ID_LITERALS`) only shrink and are documented next to the existing ones.                                                                                                                                                                                                                                                                                                                          |

Re-check after Phase 1: unchanged. The one deliberate cost is rule 3's type checker inside the pre-commit hook (≈3 s), justified in research R6.

## Project Structure

### Documentation (this feature)

```text
specs/047-feature-contracts/
├── plan.md
├── research.md            # R1–R14: parser vs regex vs checker, walk, hand-offs, route keys, id rule, measurements
├── data-model.md          # contract schema (both kinds), join keys, uncovered list, page and index shapes
├── quickstart.md          # how a contributor adds a contract; commands that reproduce the figures
├── contracts/
│   ├── memo.contract.yaml                 # Powerup, backend only
│   ├── payments.contract.yaml             # Powerup, Solana node reads + hand-offs
│   ├── transaction-history.contract.yaml  # flow, two chains, joins solana-transaction-enrichment by route key
│   └── index.example.json                 # shape of docs/features/index.json
└── tasks.md               # /speckit-tasks
```

### Source Code (repository root)

```text
scripts/
├── check-contracts.mjs          # NEW: check + --write; UNCOVERED_FLOWS, NETWORK_OF
├── check-contracts.test.mjs     # NEW: fixture repositories, one per finding class
├── check-architecture.mjs       # + rule 3 (Powerup ids, type checker), export againstList and sources
└── check-architecture.test.mjs  # + rule 3 fixtures, including the four other-meaning uses
packages/shared/src/powerups/{memo,payments,swap,skr}/<id>.contract.yaml   # NEW (US1)
packages/shared/src/hooks/transaction-history.contract.yaml               # NEW (US3)
docs/features/{<id>.md, README.md, index.json}                            # GENERATED (US4)
.prettierignore                  # + docs/features/
package.json                     # + check:contracts, check:contracts:test, generate:contracts; devDeps js-yaml, typescript
.github/workflows/ci.yml         # job `checks`: step "Feature contracts" after "Architecture rules"
.githooks/pre-commit             # + pnpm check:contracts
AGENTS.md, README.md, CONTRIBUTING.md   # one rule + tooling lines
```

**Structure Decision**: one check script for contracts (check and generator in one run, as the backend), the id rule inside the existing architecture script; contracts live beside the code, output under `docs/features/` as on the backend.

## Design

### The check, in the order it runs (each step judges only contracts that passed the ones before)

1. **Load**: every `*.contract.yaml` under `packages/*/src`, `apps/*/src`, `apps/mobile/app`, sorted.
2. **Shape** (research R13, data-model "validation"): YAML, mapping, known keys per `kind`, required keys, `version`, `kind`, types of every value and nested key, non-empty `owner`, no secret-shaped string. A failing file is not judged further; while any fails, the uncovered list and the generated output are not compared.
3. **Identity**: `id` = file stem, unique; Powerup: folder = manifest id = contract id, every registry manifest has one contract; flow: beside its first step's file.
4. **Code model** (one parse of all sources): symbols, imports, re-exports; backend calls with derived keys and `NETWORK_OF`; node calls; direct calls (research R1–R7).
5. **References**: every `file`, `file#symbol`, entry route, page key, storage key, translation key, network id exists; Powerup routes' chains are in the manifest's networks.
6. **Links**: each step reaches the next by import or by its hand-off's wiring file; each entry and `alsoFrom` reaches a first step.
7. **Reach** (both ways): routes, node reads, parties, outside origins of the reachable code against `backendRoutes`, `networkNode.reads`, `leavesDevice`, and the manifest's `endpoints`; programs rule for Powerups.
8. **Lists**: `NETWORK_OF` and `UNCOVERED_FLOWS` against the enumeration, with `againstList`.
9. **Generated**: render in memory; fail on a differing, missing or orphan file under `docs/features/`, naming `pnpm generate:contracts`.

Every finding is `<id> <field>: <what>\n  <fix>` (the backend's `finding`), FR-011.

### How a route key is derived, by example

| Code                                                                                                    | Derived key                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apiClient.get('/v1/exchange-rates')`                                                                   | `GET /v1/exchange-rates`                                                                                                                              |
| ``apiClient.get(`/v1/chart/${coinId}`)``                                                                | `GET /v1/chart/{coinId}`                                                                                                                              |
| ``apiClient.get(`/v1/${networkId}/account/${address}/transactions`)`` with `networkId: SolanaNetworkId` | `GET /v1/solana-{env}/account/{address}/transactions`                                                                                                 |
| `apiClient.get('/v1/solana-mainnet/skr/stake')`                                                         | `GET /v1/solana-{env}/skr/stake`                                                                                                                      |
| ``apiClient.get(`/v1/${networkId}/powerups/${id}/build`)`` with `networkId: string`                     | unresolved until `NETWORK_OF['packages/shared/src/powerups/backend/api.ts#buildPowerup'] = 'solana'`, then `GET /v1/solana-{env}/powerups/{id}/build` |
| `fetch(url)` with ``url = `${getAnalyticsUrl(…)}${EVENTS_ENDPOINT}` ``, `method: 'POST'`                | `POST /v1/events`                                                                                                                                     |

### Generator

Same run, `--write` (research R11). Page shape and index shapes: data-model.md. Pages say plainly where the walk over- and under-approximates (research R2) and that country and platform availability is decided by the backend's availability table.

### Drift against the backend's script

Copied helpers with a shared table of test cases in both repositories (research R12); the JSON index `format` is the contract between the two for the later cross-check.

## Phasing: four pull requests

| PR                       | Story | Contents                                                                                                                                                                                                                 | Depends on                                                             |
| ------------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| 1 (smallest first slice) | US1   | `check-contracts.mjs` steps 1–7 for `kind: powerup` only; the four Powerup contracts; `NETWORK_OF` (12); tests; root devDeps; `package.json` scripts; CI step; pre-commit line; AGENTS/README/CONTRIBUTING tooling lines | —                                                                      |
| 2                        | US2   | Rule 3 in `check-architecture.mjs`; the 17 lines replaced with `<x>Manifest.id` (default) or listed; fixtures for the four other-meaning uses                                                                            | — (independent of PR 1)                                                |
| 3                        | US3   | `kind: flow`, entries, chains, hand-offs, `alsoFrom`; the history contract; `UNCOVERED_FLOWS` (51); its fixtures                                                                                                         | PR 1                                                                   |
| 4                        | US4   | Renderer, `--write`, `generate:contracts`, pages, `README.md`, `index.json`, `.prettierignore`, the AGENTS.md rule at the top that sends "how does X work in the app" to `docs/features/README.md`                       | PR 1 (renders whatever contracts exist; can land before or after PR 3) |

PR 1 is the smallest slice that delivers trust: four checked Powerup declarations, with no app file touched.

## Risks

| Risk                                                                         | Effect                                                         | Mitigation                                                                                                                                                                                      |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A call through an object or an injected function hides a route from the walk | A page under-reports what leaves the device                    | Hand-offs are declared and proven through the wiring file; every page says the walk only follows imports and declared hand-offs. Payments' balance read is the first such case and is declared. |
| A symbol body references more than one branch runs                           | A contract must declare a route a path never takes             | Starts are symbols, not files; the page says the walk over-approximates inside a symbol.                                                                                                        |
| The id rule's "imports Powerup code" heuristic                               | A `string`-typed id in a file without such an import is missed | Same fix as a hit (type it `PowerupId`); noted in the rule's header as its ceiling.                                                                                                             |
| Pre-commit time grows by ≈3 s (rule 3)                                       | Slower commits                                                 | Measured; within the hook's existing cost (knip, madge). If it bites, run rule 3 only when a staged file is `.ts`/`.tsx`.                                                                       |
| The backend's balance route key is `{param}`, the frontend's per chain       | The later cross-check must not join by string equality         | Join rule written in data-model.md.                                                                                                                                                             |
| Two copies of the helpers drift                                              | The two repositories render or refuse differently              | Same test table in both test files; `index.json` `format`.                                                                                                                                      |
