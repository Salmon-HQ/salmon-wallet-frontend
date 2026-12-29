# AGENTS.md — salmon-wallet-v3

Guidance for any AI agent or automated contributor working in this repo,
regardless of vendor or tool. **This file is the canonical source of truth
for repo rules.** Tool-specific files (`CLAUDE.md`, `.claude/`, `.codex/`,
`.agent/`) point here; if any of them disagrees with this file, this file
wins. Read `docs/ARCHITECTURE.md` before structural changes.

## What this repo is

An open-source, self-custodial crypto wallet (Solana-first, with Bitcoin
and a future-facing Ethereum surface) shipped as two apps from one
pnpm + turbo monorepo (the web app was retired on 2026-09-02; the extension
is the only DOM app). The same business logic powers both apps, so
ownership boundaries are the core discipline of this codebase.

To answer "how does X work in the app", read `docs/features/README.md` first:
one page per feature contract, generated from the contracts and checked
against the code. Never edit a file under `docs/features/` by hand; change
the contract and rebuild them with `pnpm generate:contracts`.

## Branches and pull requests

A change starts from `staging` and its PR targets `staging`; it is
squash-merged, so the PR title becomes the commit. `main` is what the stores
ship and takes only the release PR from `staging`, merged with a merge commit.
A PR straight to `main` is an exception the owner agrees to: it carries the
`exception` label, and `main` is merged into `staging` right after. The
`PR rules` workflow enforces both; `CONTRIBUTING.md` has the commands.

## Ownership model

| Location          | Owns                                                                                                                                                  | Why                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `packages/shared` | Cross-platform logic and contracts: API services, blockchain logic, hooks, semantic types, storage, config, crypto, utils, i18n locales, theme tokens | One implementation serves mobile and extension; a bug fixed here is fixed everywhere              |
| `packages/ui`     | Shared React DOM components used by the extension                                                                                                     | DOM code cannot run in React Native, so it must not live in `packages/shared`                     |
| `apps/mobile`     | React Native / Expo app, mobile-only flows, native integrations                                                                                       | RN code cannot run in browsers; keeping it app-local prevents platform leaks into shared packages |
| `apps/extension`  | Extension entrypoints (background/content/injected), pages, sheets, browser-extension APIs                                                            | Extension runtime constraints (MV3, WXT) must not constrain the other apps                        |

## Placement rules

- Cross-platform services, hooks, blockchain logic, semantic types, storage,
  and shared config go in `packages/shared` — so both apps consume one
  contract instead of drifting copies.
- Shared DOM components go in `packages/ui`, never in `packages/shared` —
  `packages/shared` must stay importable from React Native.
- React Native code stays in `apps/mobile`; `apps/mobile` must not import
  `@salmon/ui` — it is DOM-only and would break the native bundle.
- Browser-only and extension-only runtime code stays in the owning app —
  platform APIs leaking into shared code break the other platforms silently.
- Prefer extending an existing shared contract over duplicating types or
  service wrappers in an app — duplicates drift and double the fix surface.
- Cross-platform component contracts (`PropsBase`-style types) live in
  `packages/shared/src/types/ui`; visual/platform-specific props extend them
  locally per platform.
- `packages/shared/src/theme` is the single source of design tokens — no
  hardcoded colors/spacing/typography in apps, or visual drift creeps in.
- Public barrels expose named exports only — named exports keep re-exports
  greppable and tree-shakeable.

Where a new piece goes. Each row is a rule `pnpm check:architecture` holds;
its heading in `docs/ARCHITECTURE-RULES.md` has the full statement and the fix.

| New piece                                                                                                                                        | Goes in                                                                              | Rule heading                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ---------------------------------- |
| A request to the Salmon backend                                                                                                                  | `packages/shared/src/api`, as a service function                                     | backend call outside api           |
| A read from a chain node, or any other `fetch`                                                                                                   | `packages/shared/src/blockchain/<chain>` (or `api`, `analytics`)                     | network call                       |
| What a screen, a screen component or an extension entrypoint needs from shared's `api`, `blockchain`, `core`, `crypto`, `factories` or `storage` | a hook in `packages/shared/src/hooks`, or a context; the screen imports the hook     | screen reaches below the hooks     |
| An import from one folder of `packages/shared/src` into another                                                                                  | the folder's index (`../utils`, not `../utils/decimals`); Powerups are the exception | deep import between shared folders |
| An import between folders of `packages/shared/src`                                                                                               | downwards only, in the order the rule lists                                          | shared layer                       |
| A hook                                                                                                                                           | `use<Name>.ts` in `packages/shared/src/hooks` (or `apps/mobile/hooks`)               | hook name                          |
| A kit component                                                                                                                                  | its own folder: `<Folder>.tsx` plus `index.ts`                                       | component folder                   |
| Any other file                                                                                                                                   | lower case with hyphens; components, contexts and providers PascalCase `.tsx`        | file name                          |

Detailed decision matrices (by platform scope, by artifact type, anti-patterns)
live in `.agent/skills/salmon-repo-rules/references/`.

## Changing or removing existing code

Shared code has two consumers. Before modifying or deleting anything in
`packages/shared` or `packages/ui`:

1. Find the actual consumers (all apps and packages) of the export you are
   touching — an export that looks dead in one app may be load-bearing in
   another.
2. Preserve stable export paths and barrels unless the task explicitly
   allows breakage — renames ripple through both apps at once.
3. If backend-facing behavior changes, check the sibling backend repo
   `../salmon-wallet-backend` (clone it next to this repo if needed) —
   `packages/shared/src/api` is the canonical frontend contract with it.
4. Run the smallest relevant tests before and after the change, and report
   what was verified and what was intentionally preserved.
5. Preserve the future-facing Ethereum surface
   (`packages/shared/src/blockchain/ethereum` and related types) unless
   removal is explicitly requested — it is intentional scaffolding for
   planned multi-chain support, not dead code.

## Security-sensitive areas

This is a wallet: mistakes here can lose user funds. Treat these paths as
high-sensitivity — do not change their behavior without explicit human
sign-off, and give changes near them extra scrutiny:

- `packages/shared/src/crypto` and `packages/shared/src/storage` (key
  material, seed encryption, persistence)
- transaction building/signing paths in `packages/shared/src/blockchain`
- auth/lock/recovery flows in any app

Never log, echo, screenshot, or commit seed phrases, private keys, or
passwords — including in tests and E2E flows (test secrets live in
gitignored `.env.test` files). Never perform irreversible on-chain actions
(send, burn) or credential operations (e.g. mobile keystore changes)
autonomously; confirm with the human first.

## When in doubt, ask the human

Stop and ask 1–3 focused questions instead of guessing whenever any of
these is ambiguous — a wrong guess here is expensive to unwind:

- Placement: `packages/shared` vs `packages/ui` vs an app; is the code
  truly used by more than one platform?
- Shared-vs-app boundary: does a platform dependency (browser API, RN API,
  navigation, biometrics) make it app-local?
- Public exports: does the change alter an export path, barrel, or contract
  other apps consume?
- Contract impact: does a backend, blockchain, or cross-platform UI
  contract change shape?
- Removal of anything related to the Ethereum surface.
- Translations: never guess a Spanish translation (see i18n below).
- Anything in the security-sensitive areas above.

If the answer could change code placement, API shape, or test scope, ask
first. The repo skills encode more granular clarification gates per task
type.

## Code navigation for agents

If a code-graph / semantic-search / blast-radius tool is available in your
harness (for example, a prebuilt graph database in the repo or an
impact-analysis tool exposed by your environment), prefer it over raw
grep/glob/file-reading for exploration and consumer/impact analysis — it is
cheaper in tokens and better at finding indirect consumers. This is
optional: fall back to grep/glob/read when no such tool exists or it does
not cover what you need (dynamic dispatch, generated code, very recent
changes). Always verify graph-derived claims against the actual source
before acting on them — graphs reflect parse-time structure, not runtime
behavior.

## Verification

Run targeted checks for the packages you touched (fast feedback beats a
full-repo run):

- Typecheck: `pnpm turbo run typecheck --filter=@salmon/<pkg>`
- Tests: `pnpm turbo run test --filter=@salmon/<pkg>`
  (packages/shared and packages/ui use Vitest; apps/mobile uses Jest)
- Lint: `pnpm turbo run lint --filter=@salmon/<pkg>`

Package names: `@salmon/shared`, `@salmon/ui`, `@salmon/mobile`,
`@salmon/extension`.

- DOM parity: `pnpm check:parity` (strict in CI) after any change under
  `apps/mobile/src/components`, `apps/mobile/app`, `packages/ui` or
  `packages/shared/src/types/ui`; `pnpm check:parity:report` to read
  findings without failing.
- Dead code: `pnpm check:dead-code` (knip, strict in CI) after removing a
  caller, adding an export or adding an import of a new package. An export
  nobody imports is deleted, not kept for later; a package is declared in
  the `package.json` of the workspace that imports it; one thing has one
  exported name. Exceptions live in `knip.json`, each for a use knip cannot
  see.
- Copied code: `pnpm check:duplicates` (jscpd, strict in CI on pull requests
  into `staging`). Search for an existing helper before writing one; a change
  that adds a copied block the base branch does not have fails.
- Hidden characters: `pnpm check:hidden-unicode` (strict in CI). No
  zero-width, bidirectional or tag character in a tracked file; where code
  needs one, write its escape (`\u200B`).
- Import cycles: `pnpm check:cycles` (madge, strict in CI). Two modules
  that need each other at run time share a third one they both import;
  `import type` does not count.
- Known vulnerabilities: `pnpm check:audit` (strict in CI). No high or
  critical advisory in the lockfile. The fix is a minimum version under
  `pnpm.overrides`, within the same major.
- One Solana kit: `pnpm check:single-kit` (strict in CI) after adding or
  upgrading a dependency. The lockfile holds one version of `@solana/kit`
  and of each `@solana-program/*` client, because a second kit adds about
  forty packages to every bundle. A dependency that asks for an older one
  gets an entry under `pnpm.overrides`, after checking that every function
  it calls exists in the current version.
- Architecture: `pnpm check:architecture` (strict in CI) after adding a
  backend request or any network call. `apiClient` is used
  only under `packages/shared/src/api`, and `fetch` and axios only under
  `packages/shared/src/api`, `packages/shared/src/blockchain` and
  `packages/shared/src/analytics`, so what leaves the device can be read in
  three folders. A Powerup id written outside
  its manifest (`id === 'swap'`) is compared with or passed to a value typed
  `PowerupId` or a union that holds it (`HomeSubTabKey`), or written
  `'swap' satisfies PowerupId`, never a plain `string`, so `tsc` rejects a
  misspelt or renamed id; the apps keep the literal because the build with
  Powerups off exports no manifest. The analytics list of ids
  (`packages/shared/src/analytics/events.ts`) is the one permanent
  exception; that rule loads the type checker, so the commit hook skips
  it (`--no-types`) and CI runs it. The rules and today's exceptions are in
  `architecture.yaml` (page: `docs/ARCHITECTURE-RULES.md`); a list only shrinks, so fix the finding
  instead of adding to it, and delete an entry in the change that fixes it.
- Backend routes: `pnpm check:backend-routes` (strict in CI) fails when a
  contract here calls a backend route that no backend contract serves under
  the same name. It reads the backend's generated index from its `staging`
  branch, so a new route lands in the backend first; to check against a
  backend branch or a local clone, set `BACKEND_INDEX` to its
  `docs/features/index.json` (URL or path).
- Backend error codes: the same check fails when a backend route the apps
  call answers an error code with no class in
  `packages/shared/src/api/backend-error-codes.json`. A class is per code,
  not per route. `handled`: the source names the code, as a string or an
  object key outside comments, so at least one caller has a branch or a
  message for it (the check holds this both ways; it cannot tell whether
  every route that answers the code handles it); `generic`: the user gets
  the fallback for its status, by decision; `not-shown`: no screen shows
  the failure. `ownMessageOwed` lists the generic codes a user would
  understand better with their own message; writing one is a UI change.
  When the backend adds a code, the check fails here: give it a class, and
  `handled` only once the code that handles it is in.
- Feature contracts: `pnpm check:contracts` (strict in CI) after changing
  what a Powerup reaches. Each Powerup's `<id>.contract.yaml`, beside its
  manifest, lists the backend routes, Solana node reads and outside parties
  its code reaches, and the check fails both ways: a call the contract
  omits, and a declaration the code no longer reaches. A backend call
  whose network part is an untyped `string` is listed in `NETWORK_OF` in
  `scripts/check-contracts.mjs`; that list only shrinks, and the fix is to
  type the parameter `SolanaNetworkId`, `BitcoinNetworkId` or
  `EthereumNetworkId` and delete the entry. Flows that are not Powerups
  (transaction history, send, balance) carry a `kind: flow` contract beside
  the first module of their chain; a call that belongs to no network and
  starts in a provider every app mounts (exchange rates) is a chain named
  `app`, entered from the files that mount the provider (`alsoFrom`).
  Every backend route, node read and direct call is declared by a
  contract: `UNCOVERED_FLOWS` in the same script is empty and stays empty,
  so a new one no contract declares fails the check; a Powerup's contract
  covers what it declares only while no app code outside every Powerup
  reaches it too. Cover it with a contract beside the first step of its
  flow (see "Cover a flow that has no contract" in
  `specs/047-feature-contracts/quickstart.md`). A request to a server whose
  address arrives at run time (a Solana Pay merchant) is declared as
  `to: host-chosen-at-runtime` with `at` and `chosenBy`. Ethereum's
  units are on `NOT_OFFERED_NETWORK` instead, because the backend offers no
  Ethereum network (Linear DEV-228 decides whether that code goes); the
  check accepts only Ethereum code there. An address built by a function in
  `packages/shared/src/config/` (the Bitcoin relays) is read as its hosts.
- Package boundaries are ESLint rules, which fail as errors:
  `packages/shared` imports no platform package outside a `*.native.*` file and
  nothing from `packages/ui` or an app; `packages/ui` imports no React Native.

## Gates that carry a baseline — what to update when X changes

Most of CI keeps itself: coverage, lint, typecheck, the bundlers, DOM
parity, i18n, zizmor, CodeQL, the release job, dependabot (packages and
action SHAs). A few gates compare the tree against a **committed
baseline**, and a baseline only a human moves. When a change trips one of
these, the fix is the deliberate update named here — never a weakened
threshold or a skipped step.

| You change…                                                                                                            | …so also update                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Command / where                                                              |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Anything native in mobile: a package with native code, a config plugin, `app.json` native fields, `patches/`, Expo SDK | `apps/mobile/app.json → expo.version` (this ships as a binary, never as an OTA) and, when that binary is built, the fingerprint baseline `apps/mobile/native-fingerprint.json`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `pnpm --filter @salmon/mobile fingerprint:write`, in the pre-build checklist |
| `permissions` / `host_permissions` in `apps/extension/wxt.config.ts`, or the API/CDN hosts in `apps/extension/.env.*`  | `apps/extension/manifest-permissions.json` — the diff must say why the extension asks for more                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `pnpm --filter @salmon/extension build && pnpm check:manifest --write`       |
| A test that needs a phrase, a keypair or a signature                                                                   | Use the public vectors (`abandon…`, `test…junk`) or a random one generated inside the test; otherwise mark the line `// no-secrets-ignore: <why>`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `pnpm check:no-secrets`                                                      |
| Coverage of a package goes up for good                                                                                 | Raise that package's `thresholds` (vitest config) / `coverageThreshold` (jest config). They are a ratchet: they only ever go up; a PR that drops below adds tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `pnpm test:coverage`                                                         |
| Cross-platform duplication goes down                                                                                   | Lower `CROSS_PLATFORM_CLONE_LINES_MAX` in `scripts/check-dom-parity.mjs` — same ratchet, the other direction. It may be raised only for new twin pairs that copy no logic, with the reason in the commit (`docs/DOM-PARITY.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `pnpm check:parity:report`                                                   |
| Duplication on one platform or inside `packages/shared` goes down                                                      | Lower `SAME_SIDE_CLONE_LINES_MAX` in `scripts/check-dom-parity.mjs`. It never goes up: a change that trips it reuses or extracts the helper instead of copying it (`docs/DOM-PARITY.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `pnpm check:parity:report`                                                   |
| `packageManager` (pnpm) or the Node version                                                                            | Keep `.nvmrc`, `package.json#engines`, `apps/mobile/eas.json → build.base.node` and `scripts/check-build-env.cjs` saying the same thing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | —                                                                            |
| A dependency that has an entry in `package.json#pnpm.overrides`                                                        | Re-check the override: it exists to patch one advisory, bounded to one major. Remove it once the dependant pulls the fixed version on its own; never widen it past the major                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `pnpm audit`                                                                 |
| A new Powerup, or a new string inside one                                                                              | Its code and copy live under `powerups/**` (shared: `packages/shared/src/powerups`, kit: `packages/ui/src/powerups.ts`, mobile: `apps/mobile/src/powerups`) and reach the apps only through those entries — the build flag aliases them out (`EXPO_PUBLIC_POWERUPS` / `VITE_POWERUPS`); nothing under `powerups/**` imports `core/signing`, `core/broadcast`, `crypto`, `storage` or any other module listed in `POWERUP_DOORS` of `eslint.config.js` (lint fails). Add a marker to `scripts/check-powerups-bundle.mjs` if the Powerup carries a string the grep should catch. Its UI composes only the blocks in `docs/POWERUPS-UI.md` (the Powerup UI runbook: what is reused, what is fixed, the reviewer checklist), and a NEW Powerup starts at the §Starting a new Powerup section: research, then the questions to the human, then the runbook | `pnpm check:powerups-bundle <dist>` after a build with the flag off          |
| A new `scripts/check-*.mjs` gate                                                                                       | The check list in `README.md`, `CONTRIBUTING.md` and `.github/PULL_REQUEST_TEMPLATE.md`, and a step in `.github/workflows/ci.yml`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | —                                                                            |
| What CI checks, branch protection or the release flow                                                                  | The page that describes them for non-engineers in the SOT (the sibling product repo): `03-dev/Repository Settings Runbook.md`. Nothing checks it against this repo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

Also manual, by design: closing the "Nightly extension E2E is failing"
issue once the run is green again; triaging a CodeQL alert (fix, or dismiss
with a written reason); and the repository settings in
`docs/REPO-SETTINGS.md`, which need an admin. If an admin ever enables
CodeQL _default setup_, delete `.github/workflows/codeql.yml` — default
setup refuses uploads from a CodeQL workflow.

Releases are tags, and each tag is checked against a file: `extension/v*`
against `apps/extension/package.json` (and the commit must be one main
pointed to — the squash or merge commit, not one inside the merged branch —
with CI passed on it; the release notes are the tag's `## extension X.Y.Z` section of
`CHANGELOG.md`, so write it first), `mobile/v*` against `app.json` and the
fingerprint baseline.

## Starting a new Powerup

A Powerup is a capability of the wallet, not a screen: the wrong answer about
what it commits the user to is expensive to unwind, and the UI is the smallest
part of it. Three steps before any code is written, in this order. None is
optional, and none is satisfied by reading the existing Powerups.

**1. Research what the capability actually is.** Write the findings down in
the issue or the spec, with links, so the reviewer reads the same facts:

- The product page for it in the SOT (the sibling product repo,
  `02-product/Powerups/<Name>.md`): counterparty, custody exposure, data
  exposure, exit conditions, surface, activation, and its open questions.
  That page is the product's intent; this repo is the implementation of it.
- The protocol's or provider's own documentation: what a transaction really
  needs, every state a position can be in, what can fail, what is irreversible,
  and how long each step takes. A capability that commits funds for a period
  the user cannot shorten has to say so before they commit, not after.
- How two or three established wallets present the same capability: what they
  ask before committing, what they show while it is pending, how they let the
  user out. Borrow the questions they ask, never their look.
- The backend's build endpoint for it: a Powerup consumes it, it is never
  designed in the client. Check `../salmon-wallet-backend`,
  `src/services/solana/powerups/registry.js`, for an adapter with this id
  before anything else — two minutes that decide the shape of the work.
  What follows from the answer depends on the tier: a **core** Powerup is
  written by a maintainer who owns both repos, so a missing adapter is the
  first half of the same piece of work and lands in the backend first; a
  **community** one cannot touch the backend at all, so a missing adapter is
  a blocked contribution and the client branch waits. Either way the client
  PR is reviewed against an endpoint that already exists.

**2. Ask the human, and wait.** These are the answers a wrong guess turns into
rework, and they are product decisions rather than engineering ones:

- Who is the counterparty, and who chooses it — the user or the wallet?
- What does the user commit, and exactly how do they get out? How long does
  the exit take, and what is shown about that before they commit?
- Which networks, and what is offered on the ones it does not act on?
- What leaves the device, to whom? That is the manifest's `permissions` and
  `endpoints`, and it generates the disclosure — it cannot be approximate.
- A Home sub-tab or an action inside an existing screen? A tab is for
  something that holds state the user owns and returns to.
- Does it take a Salmon fee? If so, say who builds the fee leg — the generic
  build path nulls it today, so that is a backend change that lands first.
  (Installation needs no question: the kit `Toggle` is the same in the
  catalogue row and in the detail, and the detail is where the disclosure
  is read.)
- What happens when the counterparty degrades or disappears, given that
  removing the capability would remove the only surface that can unwind a
  position?
- Does it build more than one kind of transaction? They share one id and one
  catalogue row; the build call distinguishes them.
- The Spanish copy, from the owner. Never guessed (see i18n above).

**3. Decide what core owes, before the Powerup exists.** If the position the
capability manages exists on chain whether or not the Powerup is installed,
then the wallet must show it either way, or turning a capability off would
hide funds, which is the one failure a self-custodial wallet exists to
prevent. Not every capability has this shape: one that only exchanges assets
leaves nothing behind, while one that parks them somewhere does. That surface is core code, not
`powerups/**`: the off build aliases the whole folder away. It is a separate
PR, and it lands first.

**4. Then follow `docs/POWERUPS-UI.md`.** It is the building-block inventory:
what every Powerup must reuse, what it must not modify, what it may add, and
the reviewer checklist in its §3 that a PR is measured against. A Powerup
composes those blocks; it never draws its own. When a block it needs does not
exist, the answer is to open a gap in that document's §4 and ask — never to
draw the missing thing by hand inside the Powerup.

## Twins — the extension is the mobile app on the DOM

Every kit component and every screen exists twice — once in React Native
(`apps/mobile`), once on the DOM (`packages/ui`, `apps/extension`) — on one
contract. A change to one twin is a change to both; a visual decision taken
on one platform is taken on both, from the same token. Rules a change must
keep, and `scripts/check-dom-parity.mjs` enforces:

- One contract per pair in `packages/shared/src/types/ui` (`XPropsBase`);
  each platform's `types.ts` **extends** it and the component imports its
  props from `./types`. Importing the base without building on it does not
  count.
- A new mobile component or route with no DOM twin fails CI until it has one,
  or until it is listed in the script's `MOBILE_ONLY` / `MOBILE_ONLY_SCREENS`
  with the reason it never will; `DOM_ONLY` the other way round. Those maps
  are the only place a platform difference may live.
- DOM code reads the live mode through `useSemantic()` — no static
  `semantic` / `colors` import, no MUI, no hex, no `mode ===` in a component.
- A size, colour or spacing both twins share is a token in
  `packages/shared/src/theme`, never a literal repeated in two files.

## Testing rules

- Prioritize functional tests over UI/UX tests — business logic bugs in a
  wallet are costlier than visual regressions.
- Add UI/UX tests only when a visible behavior should work differently and
  the failure is user-relevant.
- Prefer unit and integration coverage in the owning package before adding
  E2E coverage — E2E is slower and flakier per bug caught.
- A security fix lands with a `*.security.test.ts` beside the code it
  attacks: a `describe('abuse: …')` that says what an attacker tries, and
  tests that play the attacker and assert the attempt fails — over fast-check
  generated input where the rule is a property ("whatever the catalogue says,
  the host stays one this build shipped with"). The test must fail without
  the fix: stash the fix once and watch it go red, because a test that cannot
  fail protects nothing. `pnpm test:security` runs these alone; they also run
  in every package's `test`. The same idea in a real browser, a hostile page
  against the injected provider, is
  `apps/extension/.playwright/tests/dapp-security.spec.ts`.
- Tests run in a random order on every run, in every package, and call
  counts start at zero in each test. A test sets the state it needs in
  `beforeEach` and restores what it changed outside its own tree (globals,
  prototypes, storage, `Platform.OS`, queued `mock…Once` answers). A failure
  prints its seed: replay it with `--seed=<n>` (Jest) or
  `--sequence.seed=<n>` (Vitest).
- A change under `packages/shared` runs all four unit suites before it is
  called green: `pnpm test:all` (shared, ui, extension, then mobile on its
  own). The apps' tests assert on the shape of shared's calls, so a suite
  left out hides a break until the next group of work.
- Code that decides on a read made after a failed write is checked against
  each platform's storage source, not its documentation: on iOS, AsyncStorage
  answers a read with the value of a write that failed, while the disk keeps
  the old one. A reviewer asks for the file and line that back the claim.
- An end-to-end flow reaches its main assertion on the test wallet it runs
  with. A flow whose core sits inside "when this element is visible" passes
  on a wallet that never shows the element, having tested nothing: arrange
  the state so the element must appear, and assert it. Wallet A holds three
  tokens on mainnet (SOL, USDC and a dust position), so a list feature needs
  a setting that bites on three rows.
- A setting that is saved shows its new value at once and keeps a second tap
  that lands before the first write does. Test both with slow storage:
  `tapWhileSaving` in
  `packages/shared/src/hooks/useUserConfig.instances.test.tsx` holds the
  write open while the taps run.
- Backend-dependent E2E tests may target `../salmon-wallet-backend` running in Docker.
  Before adding one, check whether `../salmon-wallet-backend` already covers the
  behavior to avoid redundant tests.
- Tests that depend on backend availability must **skip** when the backend
  is unreachable, but must **fail** (not skip) when the backend is reachable
  and the behavior is wrong — silent skips on a live backend hide real
  contract breaks.

## End-to-end test suites — per-app ownership

E2E suites live next to the app they exercise. Do not create a top-level
`.playwright/` or `.maestro/`.

| App              | Suite                         | Tool                                       |
| ---------------- | ----------------------------- | ------------------------------------------ |
| `apps/extension` | `apps/extension/.playwright/` | Playwright (chromium + extension load)     |
| `apps/mobile`    | `apps/mobile/.maestro/`       | Maestro (iOS Simulator / Android emulator) |

Each suite has its own `README.md` (setup) and `AGENTS.md` (conventions,
known failure modes) — read those before extending a suite. Secrets stay in
gitignored `<suite>/.env.test` with a committed `.env.test.example`.
Suite-local outputs (`screenshots/`, `snapshots/`, `reports/`, `profiles/`,
`fixtures/`) are gitignored. Cross-suite code belongs in `packages/shared`
or `packages/ui` only when more than one suite needs it.

Before running a Maestro flow, read `apps/mobile/.maestro/AGENTS.md` and run
it through `apps/mobile/.maestro/run.sh`, one run at a time: the runner holds
the preconditions (secrets, backend, Metro, device lock, a time limit) that a
bare `maestro test` skips.

## i18n

Every user-facing string must exist in both English and Spanish translation
files, referenced via `t('key.path')` — hardcoded copy breaks localization
for half the user base. Follow the `i18n-authoring` skill; never guess a
translation.

## Skills — detailed how-to

Repo-local skills carry the detailed workflows this file intentionally does
not duplicate. The canonical body of each skill is
`.agent/skills/<name>/SKILL.md` (mirrored for specific tools in
`.claude/skills/` and `.codex/skills/`). When a task matches a skill's
scope, open its `SKILL.md` and follow it.

| Skill                       | Use for                                                                                              |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| `salmon-repo-rules`         | Placement, ownership, boundary, export, and audit decisions (detailed matrices in its `references/`) |
| `api-service-authoring`     | Shared API services in `packages/shared/src/api/services` (caching, DI adapters, client selection)   |
| `shared-test-authoring`     | Vitest tests for `packages/shared` (hooks, services, blockchain, crypto, config)                     |
| `ui-component-scaffold`     | Shared DOM components in `packages/ui`, incl. cross-platform contract flow                           |
| `ui-test-authoring`         | Tests for `packages/ui` components                                                                   |
| `mobile-component-scaffold` | React Native components in `apps/mobile`, incl. contract + mobile implementation                     |
| `mobile-test-authoring`     | Jest tests for `apps/mobile`                                                                         |
| `e2e-test-labels`           | Stable `testID` / `data-testid` / a11y labels so Maestro and Playwright can select elements          |
| `i18n-authoring`            | Adding, changing, or auditing user-facing copy and translation keys                                  |

Usage: load only what the task needs (read the relevant `SKILL.md` and only
the reference files it points to); if several skills apply, state which and
in what order; if a skill cannot be applied cleanly, say so and continue
with the closest fallback.

For Solana Kit / Wallet Standard work, agents can install the official
Solana Foundation dev skill: `npx skills add solana-foundation/solana-dev-skill`.

Optional MCP servers for Solana work — acceleration, not requirements: the
Foundation's hosted docs server (https://mcp.solana.com — live
Solana/Anchor/Kit documentation lookup) and Helius's MCP
(`claude mcp add helius npx helius-mcp@latest` — DAS/asset queries).

## Folder guidance

- Nested `AGENTS.md` files exist only in folders with real ownership
  boundaries or platform-specific constraints; they refine — never
  contradict — this file.
- Prefer package-level or app-level guidance over file-by-file instruction
  clutter.

## Documentation rules

- Put durable repo docs in `docs/`.
- Keep docs responsibility-oriented: ownership and package-boundary
  guidance over file-by-file inventories, unless the task explicitly asks
  for file-level documentation.
