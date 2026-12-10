# Feature Specification: Feature contracts in the wallet frontend

**Feature Branch**: `feat/047-feature-contracts`

**Created**: 2026-12-10

**Status**: Draft — two questions wait on the owner (FR-010, FR-016); everything else is settled from the code and stated under Assumptions

**Input**: User description: "Feature contracts in the wallet frontend: every user-facing feature of the wallet has one small declaration next to its code, checked by CI against the code, from which a page with a flow diagram is generated, so people and AI agents can answer 'how does X work in the app' without guessing and the documentation cannot drift." Stage 3 of the approved agent-readiness plan; the backend's half is merged (`salmon-wallet-backend`, spec 023, `scripts/check-contracts.mjs`, first contract `solana-transaction-enrichment`).

## Why this exists

Partners, support and the agents they work through ask how a feature of the wallet works: which screen starts it, what it asks the Salmon backend, what leaves the phone or the browser and to whom, what it keeps on the device, and what the user sees when it fails. Today the answer is spread over code comments, the Powerup manifests and the specs, and nothing checks that those agree with the code, so an answer can be confidently wrong.

The rule agreed for the backend holds here: a person or an agent may **write** a contract; only a machine (CI) **judges** whether it matches the code.

## What exists today

These facts, read in the code on 2026-12-10 (counts from the commands listed in the report of this phase), shape the requirements.

- **Four Powerups, one manifest each.** `swap`, `payments`, `memo` and `skr` each have `packages/shared/src/powerups/<id>/manifest.ts`. The registry (`packages/shared/src/powerups/registry.ts`) lists them in offer order and derives the Powerup id type from them, so a manifest is meant to be the one place an id is written.
- **`endpoints` means outside origins, not the Salmon backend.** The manifest type defines `endpoints` as "every external origin the Powerup calls directly … empty when it only talks to the Salmon backend" (`powerups/manifest.ts`), and the disclosure the catalogue shows turns an empty list into "goes to Salmon" (`powerups/disclosure.ts`). All four manifests declare `endpoints: []`, and none of the four Powerup folders names an outside origin. So the field is true by its own definition, but the manifest has no place to say _which_ backend routes a Powerup calls or that it reads the Solana network itself.
- **What each Powerup's own code calls**, by the backend's route keys:
  - `memo`: `GET /v1/solana-{env}/powerups/{id}/build` (`powerups/backend/api.ts`), then core signs and sends.
  - `swap`: `GET /v1/solana-{env}/ft/swap/build` (`powerups/swap/api.ts`) `GET /v1/solana-{env}/ft/search` (`api/services/tokens.ts`) and `GET /v1/solana-{env}/ft/verified` (`hooks/useTokenCatalog.ts`); it also reads mint accounts from the Solana network node (`powerups/swap/useSwapScreenLogic.ts`), then core signs and sends.
  - `skr`: `GET /v1/solana-{env}/skr/stake` (`hooks/useStaking.ts` → `api/services/staking.ts`, always on mainnet) plus the coin price and chart routes (`hooks/useCoinMarketData.ts`).
  - `payments`: no backend route of its own; it watches the Solana network node for the payment's reference key (`powerups/payments/usePaymentsScreenLogic.ts` → `blockchain/solana/transfer-request-settlement.ts`).
  - Several of them also reach shared wallet reads (balance, token list, fiat line). Some of those, and every analytics event (`POST /v1/events`, `analytics/transport.ts`), are reached through an object or a function handed over at runtime, with no import behind the call, so no Powerup's code reaches them by import alone.
- **The Solana node is chosen by the backend at runtime.** The node address in `blockchain/solana/networks.ts` is a public fallback that the backend's network list overwrites with a keyed provider, so it cannot be written in a manifest as a fixed origin.
- **`programs` is enforced at runtime, and checkable statically in part.** `memo` and `swap` pass their own manifest's `programs` as the allowed programs of the transaction they ask core to sign (`useMemoScreenLogic.ts`, `useSwapScreenLogic.ts`); `payments` and `skr` declare `programs: []` and ask for no signature. Whether the list equals the backend's Powerup registry is a cross-repository question.
- **Powerup ids written by hand.** Matching the four ids as plain words in production code outside their own folders finds 34 lines in 12 files; 7 of those files use `memo` or `swap` with another meaning (a transaction type, a Solana Pay request field, a review row, a swap action) or only in a comment. The genuine uses are 18 lines in 5 files: `apps/extension/src/pages/home/powerupBodies.tsx`, `apps/extension/src/pages/home/HomePage.tsx`, `apps/mobile/app/(app)/(tabs)/index.tsx`, `apps/mobile/src/powerups/index.ts`, and `packages/shared/src/analytics/events.ts`. The last one is deliberate: the analytics list of Powerup ids must stay closed, identical to the backend's and present in a build with Powerups compiled out, and its own test compares it with the registry.
- **Availability is the backend's.** Country and platform are decided per request by the backend's availability table (`api/services/powerups.ts`, the `X-Salmon-Platform` header in `api/client.ts`). The manifest's optional `requires` (SKR needs Seed Vault, spec 040) is a device capability, not a country or platform rule, and stays where it is.
- **`scripts/check-architecture.mjs`** reads sources with two patterns and resolves no imports (the backend's script of the same name does); it holds two rules with lists that only shrink (backend client only under `packages/shared/src/api`: 2 entries left; `fetch`/axios only under `api` and `blockchain`: 2 entries left), and its `node:test` file builds throwaway fixture repositories. Both Powerup backend call files (`powerups/backend/api.ts`, `powerups/swap/api.ts`) are on its first list.
- **Transaction history, as the code runs it:**
  - Entry: on mobile the `/activity` route (`apps/mobile/app/(app)/activity.tsx`); on the extension the `activity` page of Home, an in-page state rather than a route (`apps/extension/src/pages/home/HomePage.tsx`, rendered by `packages/ui/src/components/ActivityPage/ActivityPage.tsx`).
  - Chain of modules: `hooks/useTransactions.ts` → the account's `getRecentTransactions` → for Solana `blockchain/solana/SolanaReadAccount.ts` → `blockchain/solana/transactions.ts` → `api/services/solana.ts`; for Bitcoin `blockchain/bitcoin/BitcoinAccount.ts` → `api/services/bitcoin.ts`. Four of those links are not imports: the account object is assembled in `utils/account.ts`, which hands each account the API functions it calls (`api/services/solana.ts` assigns `fetchTransactions: getSolanaTransactions`). A contract declares such a link as a hand-off and names the file that makes it, and the check confirms that file imports the next step or its class. An Ethereum path exists in code (`api/services/ethereum.ts`) but the backend offers no Ethereum network and serves no Ethereum route.
  - Backend routes: `GET /v1/solana-{env}/account/{address}/transactions` (the trigger of the backend contract `solana-transaction-enrichment`) and `GET /v1/bitcoin-{env}/account/{address}/transactions` (on the backend's uncovered list).
  - What leaves the device: the address, the network, the page size (20), the page cursor and the "show unverified tokens" flag go to the Salmon backend with the platform header. On Solana, Home also keeps a subscription open with the network node for every transaction that mentions the address (`hooks/useAccountActivity.ts`), and each notification refreshes the history.
  - On the device: pages are kept in memory for 60 seconds and are not written to storage; the screen reads the "show unverified tokens" preference and the address book (to name the other side of a row).
  - On failure: a "not found" answer shows an empty list; any other failure shows "Failed to load transactions" with a retry; a dropped connection is not logged, other failures are.
  - Also reached from: the recent recipients of Send (`apps/mobile/app/(app)/send/index.tsx`, `packages/ui/src/components/SendPage/StepRecipient.tsx`).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Powerup manifests tell the truth about what they call (Priority: P1)

A reviewer, a partner or an agent reads what a Powerup calls and trusts it, because CI compares the declaration with the calls the Powerup's code really makes. Each Powerup declares the backend routes it calls (by the backend's route keys), whether it reads the Solana network node, the outside origins it calls (`endpoints`), and the programs its transaction may invoke; a mismatch in either direction fails CI.

**Why this priority**: Powerups are the surface partners and contributors build on, and the manifest already exists, so this is the smallest step with the largest trust gain.

**Independent Test**: with only this story in place, CI passes on the current four Powerups, and each fixture below fails with a message naming the Powerup, the field and the fix.

**Acceptance Scenarios**:

1. **Given** the four Powerups as they are, **When** CI runs, **Then** the check passes, and each Powerup's declared backend routes equal the routes its code reaches.
2. **Given** a Powerup whose code starts calling a backend route it does not declare, **When** CI runs, **Then** the check fails naming the Powerup, the route and the file that calls it, and says to declare the route or remove the call.
3. **Given** a Powerup that declares a route, an outside origin or a node read its code no longer reaches, **When** CI runs, **Then** the check fails naming the stale entry.
4. **Given** a Powerup with a non-empty `programs` list whose code does not pass that list to the signing request, or a Powerup with `programs: []` whose code asks core for a signature, **When** CI runs, **Then** the check fails.
5. **Given** a Powerup whose code reaches an outside origin (a fixed `https://` host) not in `endpoints`, **When** CI runs, **Then** the check fails.

---

### User Story 2 - Powerup ids come from the manifests (Priority: P1)

A developer adding or renaming a Powerup changes one manifest, and every other place that writes the id is checked against it by the compiler: the value the id is compared with or passed to is typed `PowerupId` (or a union that holds it), so a misspelt or renamed id fails the build. The apps keep the literal itself, because the build with Powerups compiled off exports no manifest and an app that imported one would break that build or carry Powerup code into it (owner decision, 2026-12-10, tasks.md T031). A rule that understands types tells a Powerup id apart from the same word used with another meaning, and the places that still write an id against a plain `string` are on a list that only shrinks.

**Why this priority**: a hand-written id is a second source of truth that silently breaks when a Powerup is renamed; it pairs with Story 1 because both make the manifest the one record.

**Independent Test**: on the current code the rule reports exactly the genuine hand-written uses (or they are fixed or listed), and none of the known other-meaning uses.

**Acceptance Scenarios**:

1. **Given** code that compares a value meaning a Powerup with a hand-written id (for example `id === 'payments'`, a tab key `=== 'skr'`, an offered-ids list `.includes('skr')`), **When** CI runs, **Then** it is a finding when that value is typed `string` (or wider) in a file that imports Powerup code, and the finding says to type the value `PowerupId`; when the value is typed `PowerupId` or a union that holds it, it is not a finding.
2. **Given** the same words with another meaning (`transaction.type === 'memo'`, the Solana Pay `memo` field, the request review's `memo` row, `action === 'swap'`), **When** CI runs, **Then** none is a finding.
3. **Given** an entry on the exceptions list whose file no longer writes the id against a `string`, **When** CI runs, **Then** the check fails until the entry is deleted.
4. **Given** the analytics list of Powerup ids, **When** CI runs, **Then** it is not a finding, because it is a documented closed list guarded by its own test.

---

### User Story 3 - A verified answer about transaction history (Priority: P2)

A partner, support person or agent opens the generated page for transaction history and reads, without opening code: where it starts in each app, the modules a request passes through, the backend routes it calls (with the same route keys the backend contract uses), what leaves the device and to whom, what it keeps or reads on the device, what the user sees when it fails, and the networks it serves. Every fact a machine checked is marked as checked; the rest is marked as reviewed by a person.

**Why this priority**: it extends contracts beyond Powerups with the flow that pairs with the backend's first contract, so a later cross-repository check has one joined example. Other flows follow one per change.

**Independent Test**: with only the history contract, the check and the generator, CI passes on the current code, and the page answers "what does the app send, to whom, and what does the user see if it fails" from its own text.

**Acceptance Scenarios**:

1. **Given** the history contract and the current code, **When** CI runs, **Then** the check passes.
2. **Given** a change that makes the history chain call a backend route the contract does not declare, **When** CI runs, **Then** the check fails naming the feature, the file and the route.
3. **Given** a contract that names a file, an entry screen, a network, a storage key or a translation key the code does not have, **When** CI runs, **Then** the check fails naming the missing piece.
4. **Given** a declared module that does not import or call the next one in the chain, **When** CI runs, **Then** the check fails naming the broken link.
5. **Given** a new non-Powerup flow without a contract, **When** CI runs, **Then** the check fails unless the flow is on the uncovered list, and the list only shrinks.

---

### User Story 4 - Generated pages that cannot drift (Priority: P2)

Each contract (each Powerup and each covered flow) renders one page with a Mermaid flow diagram and its facts in plain words, plus one index of every covered feature. A page that is stale, missing, hand-edited or without a contract behind it fails CI with the one command that rebuilds it.

**Why this priority**: without it the pages become one more hand-written copy, which is the problem being solved; it is P2 because Stories 1 and 3 already deliver checked declarations.

**Independent Test**: edit one field of a contract without regenerating, CI fails; run the generate command, CI passes; edit a page by hand, CI fails; run the generator twice, the output is byte-identical.

**Acceptance Scenarios**:

1. **Given** a contract edit without regeneration, **When** CI runs, **Then** it fails naming the stale page and the command to run.
2. **Given** a page with no contract behind it, **When** CI runs, **Then** it fails naming the page.
3. **Given** two runs of the generator on the same contracts, **When** the outputs are compared, **Then** they are byte-identical (no dates, no machine paths, stable order).

### Edge Cases

- **A route reached through shared wallet code** (balance, token list, prices, analytics) from a Powerup or a flow: it is declared, either in full or by naming the contract of the shared flow that owns it once that contract exists (the backend's `uses` idea); no reached route is left undeclared.
- **A route whose network part is written literally** (`/v1/solana-mainnet/skr/stake`) or built from a variable (`/v1/${networkId}/…`): both match the backend's route key with `{env}` (`/v1/solana-{env}/skr/stake`), so the later cross-repository check can join on the key.
- **A route the backend does not serve** (the Ethereum history path, the Ethereum token metadata path): the check judges only what this repository can see; the declaration states the network is not offered. Whether the backend serves the route is the cross-repository check's job.
- **The Solana node address is not a fixed origin**: a node read is declared as "the Solana network node chosen by the backend", never as a host, and never in `endpoints`.
- **A screen that is not a route** (the extension's Activity is a page state of Home): the entry is declared as the component file plus its page key, and the check confirms both exist.
- **Country or platform availability**: a contract never declares it; it may name that the backend's availability table decides, and the page links there. A device capability (`requires`) stays in the manifest and the page reads it from there.
- **A value that looks like a secret** (a URL with a key, a token-shaped string) in any contract field: the check refuses it.
- **A Powerup id typed as a plain string** where the type system cannot tell its meaning: the place either gets the derived Powerup id type, uses the manifest's id, or is listed as an exception.
- **The order of modules is wrong but every link exists**: the check passes; the order is reviewed by a person, and the page says so.

## Requirements _(mandatory)_

### Functional Requirements

**Contracts**

- **FR-001**: Each covered feature has exactly one contract file next to its entry code: for a Powerup, `<id>.contract.yaml` in its own folder beside its manifest; for a flow, `<id>.contract.yaml` next to the shared module the flow starts from. A reader who does not program can read it, and the check reads it without running the app.
- **FR-002**: Every contract carries `version` (the contract format's version, `1`; the check refuses one it does not know) and `owner` (the person who answers whether the page is still right). Each other field is marked in the format as either _checked_ (the machine judges it against the code) or _reviewed_ (a person judges it in the pull request).
- **FR-003**: A Powerup's contract never repeats what its manifest already declares (`networks`, `permissions`, `endpoints`, `programs`, `requires`); the check and the page read those from the manifest. The contract adds what the manifest has no place for: the backend routes the Powerup reaches, whether it reads the Solana network node, and the plain-language facts below.
- **FR-004**: A flow contract declares: `id`; `summary` (one plain sentence, reviewed); `entries` (per app, `extension` and `mobile`: the route or the component file plus its page key, checked); `modules` (the ordered chain from the entry to the service that leaves the device, checked for existence and links, order reviewed); `backendRoutes` (method plus the backend's route key, checked); `networkNode` (whether and why it talks to the network node directly, checked); `leavesDevice` (what data goes to whom, reviewed, each destination checked against `backendRoutes`, `networkNode` and the manifest's `endpoints`); `storage` (what it reads or writes on the device, by the storage key or the preference name, checked for existence); `onFailure` (what the user sees, by translation key and outcome, keys checked); `networks` (checked against the wallet's network ids).
- **FR-005**: No contract holds a secret value; the check refuses anything that looks like a URL with credentials, a token or a key in any field.
- **FR-006**: A contract references the existing sources of truth and never copies them: the manifest for Powerup fields, the backend's availability table for country and platform (never declared here), the translation files for copy, the backend's route keys for routes.

**The check**

- **FR-007**: A check runs on every pull request in CI and, if it runs in under 5 seconds, in the pre-commit hook, and fails when:
  - a Powerup's or a flow's reachable code calls a backend route, reads the network node, or calls an outside origin that its contract or manifest does not declare, or the reverse (a declared one the code no longer reaches);
  - a Powerup with a non-empty `programs` list does not pass its own manifest's list to the signing request, or one with `programs: []` asks for a signature;
  - a declared file, entry route, page key, storage key, translation key or network does not exist, or a declared module does not reach the next one;
  - a contract carries an unknown `version`, misses `owner`, or holds a secret-shaped value.
- **FR-008**: "Reachable code" is found by reading the source without running it, following imports from the contract's entry and modules within the repository's own packages. A call the check cannot resolve (a route built from a value it cannot read) is reported as needing a person's declaration, never silently passed.
- **FR-009**: Powerup ids written by hand are findings when the written value means a Powerup; the rule uses type information to tell that meaning apart from the same word in an unrelated closed set. The current genuine uses are either fixed in this feature or listed as exceptions in a list that only shrinks; the analytics closed list of ids is a documented permanent exception. Adding to the exceptions list needs the owner's agreement.
- **FR-010**: Non-Powerup flows that have no contract yet are on an uncovered list kept in the check; it only shrinks (an entry whose flow now has a contract, or no longer exists, fails until deleted), and a new flow without a contract or an entry fails. One flow for this list is one backend route the app calls, written with the route key the backend's contracts use, or one direct call to the network; the check enumerates them from the code, so the list is never kept by hand, and a later cross-repository check can join each entry to a backend contract. The screens that start a flow are declared inside its contract.
- **FR-011**: Every finding names the feature, the field and the piece that disagrees, and says how to fix it, as `check-architecture` does.

**Generated pages**

- **FR-012**: A generator turns each contract into one page with a Mermaid `flowchart` (entry per app, each module, the backend routes, the network node, outside origins, device storage, failure outcomes) and the contract's facts in plain words, plus one index listing every covered feature with its entries, networks and destinations. The output is committed and deterministic.
- **FR-013**: The check regenerates the output in memory and fails when a committed page differs, is missing, or has no contract behind it, naming the page and the command that regenerates.
- **FR-014**: Each page marks which facts the check verified and which a person reviewed.

**First contracts and limits**

- **FR-015**: The first contracts are the four Powerups (Stories 1 and 4) and transaction history (Story 3), stating the facts listed under "What exists today" as the code stands. History declares `GET /v1/solana-{env}/account/{address}/transactions` with exactly the backend contract's route key, so the later cross-repository check joins the two.
- **FR-016**: A Powerup's reads of the Solana network node are declared in its contract and shown on its generated page only. The manifest and what the catalogue tells the user before install do not change in this feature; changing that disclosure is a product and legal decision and a separate task.
- **FR-017**: No change to what the apps do or show: no screen, copy, request or stored value changes because of this feature. Code changes are limited to types, including typing the values hand-written Powerup ids are compared with or passed to as `PowerupId`; the emitted JavaScript of the apps stays byte-identical.
- **FR-018**: The tooling follows the repository's conventions: a `scripts/check-<topic>.mjs` with exported pure functions and a `node:test` suite on fixture repositories, `check:<topic>` and generate scripts in `package.json`, a step in the CI checks job, a line in the README and AGENTS.md tooling list. No paid service; no new package in the lockfile.

### Key Entities

- **Powerup manifest**: the existing runtime record of a Powerup; the contract reads it, never repeats it.
- **Feature contract**: one declaration per Powerup or flow, with checked and reviewed fields.
- **Backend route key**: method plus the backend's path pattern (`GET /v1/solana-{env}/…`); the join key with the backend's contracts.
- **Uncovered list**: flows without a contract yet; only shrinks.
- **Powerup id exceptions list**: places that still write an id by hand; only shrinks, plus one documented permanent exception.
- **Generated page and index**: produced from contracts, never edited by hand.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: For each of the four Powerups and for transaction history, the questions "which backend routes, does it read the network, what leaves the device to whom, what does the user see on failure" are answered from the generated page alone, and every answer matches the code at the commit the page was generated from.
- **SC-002**: Every failure case in FR-007, FR-009, FR-010 and FR-013 has a fixture that makes the check fail with a message naming the piece and the fix, and the current repository passes.
- **SC-003**: The four known other-meaning uses of `memo` and `swap` (transaction type, Solana Pay field, request review row, swap action) are fixtures that produce zero findings.
- **SC-004**: Hand-written Powerup ids outside the Powerup folders go from 18 genuine lines in 5 files to at most the exceptions list plus the analytics closed list, and the list can only shrink.
- **SC-005**: Adding the next flow's contract touches only its contract, the uncovered list and the generated output, with no change to the check or the generator.
- **SC-006**: The check and the generator together run in under 5 seconds on a developer machine.
- **SC-007**: No secret value is present in any contract or generated page (a fixture with a token-shaped value fails).
- **SC-008**: The existing unit suites of both apps and the shared packages pass unchanged, and both apps build.

## Assumptions

- **Powerup contracts sit beside the manifest, not inside it.** The manifest ships in the app bundle and drives the catalogue; routes, modules and failure prose are documentation and stay out of the bundle. The contract reads the manifest's fields instead of copying them.
- **YAML is read with js-yaml**, which the lockfile already resolves (version 4.3.2, pinned through an override); declaring it as a direct development dependency adds no new package. Mermaid renders on GitHub and in Obsidian without new tooling. The TypeScript compiler, already installed, supplies the type information for FR-009.
- **Generated pages live under `docs/features/`** in this repository, as on the backend; the index is `docs/features/README.md`.
- **`owner` is Luca** for every first contract (the vault's rule: code is Luca's).
- **Powerup declarations include every route their code reaches**, including shared wallet reads, because "what it calls" must be the whole truth; once a shared flow has its own contract, the Powerup names that contract instead of repeating its routes.
- **Transaction history is one contract for the Activity screen** covering every chain the screen serves (Solana and Bitcoin), since the user sees one feature; the Solana route is the join with the backend's `solana-transaction-enrichment`. Ethereum is declared as present in code and not offered.
- **The check confirms that pieces exist, that links hold, and that no undeclared call is made**; it cannot confirm the order of steps or the truth of plain sentences. Those are reviewed by a person in the pull request, and the page says so.
- **Out of scope, as later work**: the cross-repository check between this repository's route keys and the backend's contracts (including the backend's Powerup registry programs); pulling the generated pages into the company knowledge base; any UI change, including the catalogue's disclosure; any behaviour change in the apps.
