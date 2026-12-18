# Contract: commands, exports, jobs and output

The interface this feature exposes: the command line of `scripts/check-architecture.mjs`, the functions it exports to `scripts/check-contracts.mjs` and to the fixture suites, the two pull-request jobs, and the pull-request template section.

## Commands

| pnpm script                          | Runs                                                                                                                                                                          | Exit                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check:architecture`            | `node scripts/check-architecture.mjs` (unchanged)                                                                                                                             | 0 when no finding; 1 with the findings on stderr. Blueprint findings alone when the blueprint is invalid; else rule findings, then page findings.                                                                                                                                                                                              |
| `pnpm check:architecture --no-types` | the same, skipping every custom rule whose finder needs the type checker (`powerupIds`), whose list is then not called stale (unchanged flag, used by `.githooks/pre-commit`) | as above                                                                                                                                                                                                                                                                                                                                       |
| `pnpm generate:architecture` (new)   | `node scripts/check-architecture.mjs --write`                                                                                                                                 | 0 after writing `docs/ARCHITECTURE-RULES.md`, whatever the code findings; 1 and nothing written when the blueprint has a finding                                                                                                                                                                                                               |
| `pnpm check:architecture:test`       | `node --test scripts/check-architecture.test.mjs` (unchanged)                                                                                                                 | the fixture suite                                                                                                                                                                                                                                                                                                                              |
| none (CI only)                       | `node scripts/check-architecture.mjs --grown-since <file>`                                                                                                                    | 0 when no exemption list of the blueprint has an entry the earlier copy lacks and no existing rule judges differently; 1 naming each new entry as `<list>: <entry>`, and each `rules removed: <id>`, `roots removed: <root>`, `extensions removed: <ext>`, `areas changed: <name> path`, `areas: <name> filesOnly` and `<id> changed: <field>` |

Clean output on the tree after Story 1:

```text
architecture: no new finding (2 backend call outside api, 2 network call and 0 powerup id entries left to fix)
```

The line now lists rules by label, as the backend's does; nothing reads it (`git grep "no new finding"` finds only the script). With `--no-types` it ends `; the Powerup-id rule was skipped, CI runs it)`, as today.

## Exports of `scripts/check-architecture.mjs`

The backend's exports, ported (`finding`, `isMapping`, `isText`, `readYaml`, `generatedFindings`, `loadBlueprint`, `textTest`, `resolveModule`, `againstList`, `check`, `summaryLine`, `renderRules`, `freshness`, `grownLists`, `grownSince`), with these differences:

| Export                                                                        | Difference from the backend                                                                                                                                                                                   | Used by                                                                                                               |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `check(root, loaded = loadBlueprint(root), { types = true } = {})` → findings | no `chains` argument (no route finders here); `types: false` skips type-checked custom rules                                                                                                                  | CLI, fixtures                                                                                                         |
| `importModel(root, blueprint)` → `{ statements, resolve, declarers }` (new)   | the one parse of research R1: every statement with its file, line, specifier, target, type-only flag and names; `declarers(file, name)` follows re-exports                                                    | the `imports` finder, `twoWayPairs`, fixtures                                                                         |
| `sources(root)` → paths                                                       | kept for `check-contracts.mjs`: the files of the blueprint's `files`, read at shape level (`loadBlueprint(root, { tree: false })`), sorted; throws naming the blueprint finding when the blueprint is invalid | `check-contracts.mjs` `codeModel`                                                                                     |
| `againstList(found, known, label, fix, listFile)`                             | `listFile` required, as on the backend; today's default `'scripts/check-architecture.mjs'` goes                                                                                                               | the CLI (`'architecture.yaml'`), `check-contracts.mjs` (its three calls already pass `'scripts/check-contracts.mjs'`) |
| `measure`, `measurePowerupIds`, `KNOWN_*`, `POWERUP_ID_LIST_OWNERS`           | removed: their data is in the blueprint and their code is the `text` finder and the `powerupIds` custom finder                                                                                                | none after Story 1 (`check-contracts.mjs` does not import them)                                                       |

## The `twoWayPairs` finder

Reports each pair of its `areas` that import each other, as `<area> <-> <area>` with the names sorted, every statement counted (type-only ones too). An `allowed` pair of this finder holds only while every statement between its two folders, in both directions, is type-only (the import model's flag: `import type`, `import { type X }`, type-only `export … from`); each value statement between them is a new item, `<pair> is allowed while every import between the two is a type: <file>:<line> imports a value. Import a type only, or move the pair to the owner's list.` An `exceptions` pair stays silent whatever it imports. Limits: it sees direct pairs only, so a ring of three folders passes it; it judges only the areas it names (for `shared-pairs`, the test `every folder area of packages/shared is one of the rule areas` fails when a folder area is missing from them).

## Changes to `scripts/check-contracts.mjs` and its tests

- `scripts/check-contracts.mjs` keeps `import { againstList, sources } from './check-architecture.mjs'`; nothing else changes. Its output on the tree stays byte-identical (quickstart Story 1), although `sources` now also skips `packages/ui/src/test` (4 test-setup files the contract model reads and finds nothing in).
- `scripts/check-contracts.test.mjs`: its `repo()` writes a minimal fixture `architecture.yaml` (version 1, today's `files`, `areas: {}`, `outside: []`, one `text` rule), as the backend's contract fixtures do, because `sources` now reads the blueprint. Its 89 tests keep their assertions.

## Pull-request jobs (`.github/workflows/pr-rules.yml`)

Ported from `../salmon-wallet-backend/.github/workflows/pr-rules.yml`; plain `pull_request`, so fork runs get no secrets; actions pinned to full SHAs as in `ci.yml`.

| Job               | Name (the required check)               | Runs when                                                         | Does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------- | --------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `blueprint-lists` | `blueprint exemption lists do not grow` | base is not `main`, and the label `blueprint-exception` is absent | checkout with `fetch-depth: 2`; `pnpm/action-setup`, `actions/setup-node` with `.nvmrc`; HEAD must be a merge commit; fails when the pull request changes `scripts/check-architecture.mjs`, `.github/workflows/pr-rules.yml`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` or `.npmrc`, because the comparison runs the pull request's own copy of them; `pnpm install --frozen-lockfile --ignore-scripts --ignore-pnpmfile`; `git show HEAD^1:architecture.yaml > "$RUNNER_TEMP/base.yaml"`; `node scripts/check-architecture.mjs --grown-since "$RUNNER_TEMP/base.yaml"` |
| `review-verdict`  | `clean-context review verdict`          | base is not `main`, author is not a bot                           | reads the description from an environment variable only, strips HTML comments (a comment never closed hides the rest), and fails unless it holds the line `## Clean-context review` and outside code fences (closed as CommonMark closes them: same character, at least the opening's length), a `Verdict:` line that starts with `no must-fix`, `must-fix found and fixed` or `not run` and a reason; the error names `docs/REVIEW-CRITERIA.md`                                                                                                                                      |

On the branch that first adds `architecture.yaml` the base has no blueprint, so `git show` fails; `blueprint-lists` therefore lands in Story 5, after the blueprint exists on the integration branch.

## Pull-request template (`.github/PULL_REQUEST_TEMPLATE.md`)

Gains, after "What was NOT touched":

```markdown
## Clean-context review

<!-- docs/REVIEW-CRITERIA.md. Verdict: no must-fix, must-fix found and fixed, or not run and why. -->

Reviewer:
Verdict:
Accepted:
```

## Criteria file (`docs/REVIEW-CRITERIA.md`)

The backend's file, with "What to report" replaced by the five items `.github/workflows/agent-review.yml` already gives its reviewer (lines 88-93), word for word, so the two lists agree; the workflow's prompt points to the file. The "review before a pull request" and "verdict" sections are the backend's, with this repository's names.
