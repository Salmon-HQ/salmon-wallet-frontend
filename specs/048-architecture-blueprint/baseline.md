# Baseline: 048 architecture blueprint

The totals of every unit suite and check on `feat/048-architecture-blueprint` at commit `eb664499` (the tree of `staging` at `22c5a0b9` plus the specification), run on 2026-12-17 before any source file changed. After each user story the same commands run again: every suite passes, and no total is lower than here.

## Unit suites

| Workspace           | Command                                | Files or suites             | Tests                          |
| ------------------- | -------------------------------------- | --------------------------- | ------------------------------ |
| `@salmon/shared`    | `pnpm --filter @salmon/shared test`    | 264 passed, 3 skipped (267) | 3982 passed, 14 skipped (3996) |
| `@salmon/ui`        | `pnpm --filter @salmon/ui test`        | 125 passed (125)            | 703 passed (703)               |
| `@salmon/extension` | `pnpm --filter @salmon/extension test` | 18 passed (18)              | 239 passed (239)               |
| `@salmon/mobile`    | `pnpm --filter @salmon/mobile test`    | 139 passed (139)            | 1053 passed (1053)             |

## Checks

| Command                               | Answer                                                                                 |
| ------------------------------------- | -------------------------------------------------------------------------------------- |
| `pnpm check:architecture`             | `no new finding (2 backend-call, 2 network-call and 0 powerup-id entries left to fix)` |
| `pnpm check:contracts`                | `no finding (5 of 99 failure rows shown on a device)`                                  |
| `pnpm check:backend-routes`           | `46 codes, each with a class`; `23 routes called, each served by a backend contract`   |
| `pnpm check:parity`                   | `107 twin pairs, 0 findings`                                                           |
| `pnpm check:cycles`                   | `No circular dependency found!`                                                        |
| `pnpm check:dead-code`                | no finding                                                                             |
| `pnpm check:i18n`                     | `1083 en keys, 1083 es keys, 813 literal uses, 12 dynamic prefixes, 0 orphans`         |
| `pnpm check:single-kit`               | no finding                                                                             |
| `pnpm lint` and typecheck (push hook) | 9 tasks successful                                                                     |

The end-to-end suites (Playwright for the extension, Maestro for mobile) are not part of this table: each story's tasks name the flows it runs and their result.
