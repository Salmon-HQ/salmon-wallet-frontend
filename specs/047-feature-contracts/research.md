# Research: Feature contracts in the wallet frontend

Every number below comes from a run on branch `feat/047-feature-contracts` at `cbe761b6`, Node 24.21.0, TypeScript 5.9.3, on an Apple M4 Pro. The prototypes were throwaway scripts outside the repository; the commands that reproduce each figure are in [quickstart.md](./quickstart.md#reproduce-the-plan-figures).

The backend did this first (`salmon-wallet-backend`, spec 023, `scripts/check-contracts.mjs`). Each decision says where it reuses that design and where the frontend differs, and why.

## R1. How the check reads TypeScript: the compiler's parser, no type checker

**Decision**: `scripts/check-contracts.mjs` reads every source file with `ts.createSourceFile` (the TypeScript parser only, no program, no type checker) and walks the syntax tree. No regex ever reads a source.

**Rationale**:

- Measured: parsing the 1,395 production `.ts`/`.tsx` files under `packages/*/src`, `apps/*/src` and `apps/mobile/app`, enumerating every backend call, every Solana node call and every `fetch`, and walking the four Powerups and the history chains takes **0.53 s wall** (three runs: 0.53, 0.53, 0.54).
- The parser removes four classes of bug the backend's two reviews found in its regex reader, by construction: comments are not nodes, a string inside a comment is not a literal, a template literal without interpolation is a `NoSubstitutionTemplateLiteral`, and an identifier in a type position (`import type`, a type annotation, an interface) is a type node, so it never counts as a use.
- `typescript` 5.9.3 is already installed (declared by `packages/shared`, `packages/ui`, `apps/extension`, `apps/mobile`); declaring it at the root (`~5.9.2`) resolves to the same package and adds nothing to the lockfile's package list.

**Alternatives considered**:

- Regexes plus "the existing module resolution of `scripts/check-architecture.mjs`": the frontend's `check-architecture.mjs` has no module resolution (it runs two regexes over every file, `scripts/check-architecture.mjs:62-76`); only the backend's has `resolveModule`. The resolution has to be written either way, and regexes would have to re-solve comments, strings, templates and types that the parser already solves.
- The type checker for the walk: one program per tsconfig costs 0.7–1.4 s each before any work (R6), for no gain, because the walk needs names, not types.

## R2. The walk follows symbols, not files

**Decision**: a node of the walk is `file#symbol`: a top-level function, class, variable or enum, or a class member written `Class.member`. From a symbol the walk follows the value identifiers its body uses: a local top-level symbol, or an imported binding resolved through every barrel (`export *`, `export { a } from`, `import * as`) to the file that declares it. `this.member` inside a member follows to `Class.member`. A class's `extends` clause is followed (it runs); `implements` is not. Entering a file also follows its module-level statements that are not declarations (side effects). Reaching a class counts as reaching each of its members.

**Rationale**: the apps import almost everything from the `@salmon/shared` barrel, so a file-level walk (the backend's choice, `check-contracts.mjs:589-609` in the backend) reaches the whole package from any screen. Measured with the symbol walk: memo reaches 44 symbols, swap 148, skr 73, payments 87; the routes each reaches are exactly the ones read in the code (R9). A whole-file start at `SolanaReadAccount.ts` instead of `SolanaReadAccount.getRecentTransactions` pulls in four node methods (`getAccountInfo`, `getBalance`, `getEpochInfo`, `getTokenAccountsByOwner`) the history never calls, which is why contracts name symbols.

**Where it still over-approximates, said on every page**: inside one symbol every referenced identifier counts, whether or not the branch runs; a member reached as `this.x` counts even if only one caller path uses it.

**Where it under-approximates, said on every page**: a call through an object the code receives at run time (an account's `getRecentTransactions`, an injected `fetchTransactions` function) has no import behind it, so the walk cannot follow it. R4 is how a contract declares those hand-offs so they are checked instead of invisible.

## R3. Module resolution

**Decision**: relative specifiers; `@salmon/shared[/x]` → `packages/shared/src[/x]`; `@salmon/ui[/x]` → `packages/ui/src[/x]`; `@/x` → `apps/extension/src/x` from extension files and `apps/mobile/x` from mobile files (the `paths` of `apps/extension/tsconfig.json` and `apps/mobile/tsconfig.json`). Candidates in order: as written if it ends in `.ts`/`.tsx`, then `.ts`, `.tsx`, `/index.ts`, `/index.tsx`. A bare package specifier is outside the repository and is not followed. Results are cached per (directory, specifier, app).

**Rationale**: these are every alias the tsconfigs declare; with the caches the full run stays at 0.53 s (without them the screen discovery of R8 alone took 1.8 s).

**Not followed on purpose**: the Metro and WXT aliases that swap a Powerup entry for its `.off` twin; the walk reads the build with Powerups on, which is the one that calls anything.

## R4. Hand-offs: the links no import carries

**Decision**: a step of a chain may carry `handoff: { via: <file> }`. The check proves a hand-off by walking every top-level symbol of `via` and requiring that walk to reach the step's symbol (or its class). The page draws the link dashed, labelled "handed over at run time, wired in `<via>`", and marks the link as reviewed.

**Rationale**: the history chain has four links that no import carries, measured:

| Link                                                                                                     | Import reaches next | `utils/account.ts` reaches next |
| -------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------- |
| `useTransactions` → `SolanaReadAccount.getRecentTransactions`                                            | no                  | yes                             |
| `SolanaReadAccount.getRecentTransactions` → `transactions.ts#getRecentTransactions`                      | yes                 | —                               |
| `transactions.ts#getRecentTransactions` → `api/services/solana.ts#getSolanaTransactions`                 | no                  | yes                             |
| `useTransactions` → `BitcoinAccount.getRecentTransactions`                                               | no                  | yes                             |
| `BitcoinAccount.getRecentTransactions` → `api/services/bitcoin.ts#fetchBitcoinAccountRecentTransactions` | no                  | yes                             |

`packages/shared/src/utils/account.ts:206,230` builds every account with `bitcoinApiFunctions` / `solanaApiFunctions`, and `api/services/solana.ts:166-168` maps `fetchTransactions: getSolanaTransactions`. So "the module does not reach the next one" (FR-007) is checkable for every link: by import, or by the wiring file named in the contract.

The same mechanism lets a Powerup declare what it reaches through an account object: payments calls `useBalance` (reached, measured), which calls `account.getBalance()` (`hooks/useBalance.ts:118`), which calls the injected balance fetcher. With two hand-offs declared, payments reaches `GET /v1/solana-{env}/account/{address}/balance`; without them the page would hide it.

**Alternatives considered**: following any method call by name to every class member of that name (finds the account call, but also every `.get` on a Map); the type checker's call resolution (an interface method resolves to the interface, not the implementation, so it does not solve it either).

## R5. Route keys derived from the code

**Decision**: a backend call is a call of `apiClient.<method>` / `staticApiClient.<method>`, or of `get`/`post`/`put`/`patch`/`del` imported from `packages/shared/src/api/client.ts`, plus a `fetch` whose URL ends in a constant path that starts with `/v1/` (the analytics ingest). Its key is `<METHOD> <path>`:

- a string literal or a template without interpolation is the path as written;
- an interpolation becomes `{name}`, where `name` is the identifier or the last property name of the expression (`${coinId}` → `{coinId}`), so parameter names come from the code; keys are compared by shape (every `{…}` equal), exactly as the backend's `shape()` does;
- the segment right after `/v1/` is the network part. A literal network id (`/v1/solana-mainnet/skr/stake`) becomes `solana-{env}`. An interpolated one becomes `<chain>-{env}` when the parameter it reads is annotated `SolanaNetworkId`, `BitcoinNetworkId` or `EthereumNetworkId`, or has a literal default (`networkId: string = 'ethereum-mainnet'`); otherwise it is unresolved and must be declared in `NETWORK_OF` (R6 of the data model), a list in the check keyed by `file#symbol` that only shrinks. Its fix is to give the parameter the chain's network id type, a type-only change.

**Measured on the current code** (26 call sites):

| How the key resolved                                                                                     | Call sites |
| -------------------------------------------------------------------------------------------------------- | ---------- |
| No network part (`/v1/chart/…`, `/v1/coin/…`, `/v1/dapp/metadata`, `/v1/exchange-rates`, `/v1/networks`) | 7          |
| Network part from the parameter's type or default                                                        | 6          |
| Literal network id normalized to `{env}`                                                                 | 1          |
| Unresolved: `networkId: string`, declared in `NETWORK_OF`                                                | 12         |

The 12 unresolved sites: `api/services/bitcoin.ts` `fetchUtxos`, `fetchBitcoinAccountBalance`, `fetchBitcoinAccountRecentTransactions`; `api/services/ethereum.ts` `getSalmonApiTokenBalances`, `fetchEthereumAccountBalance`, `fetchEthereumAccountRecentTransactions`; `api/services/powerups.ts#getPowerupAvailability`; `api/services/solana-nft.ts#getSolanaNfts`; `api/services/solana.ts#fetchSolanaAccountBalance`; `api/services/staking.ts#getStakeAccounts`; `powerups/backend/api.ts#buildPowerup`; `powerups/swap/api.ts#buildSwap`.

A first argument that is neither a literal nor a template (a variable URL) is unresolved too and is a finding until the call is rewritten or the key is declared; today there are none.

**Against the backend's route table** (23 keys from the backend's `routeTable`, run read-only on `salmon-wallet-backend` `staging`): of the frontend's 27 route keys, 20 equal a backend key; 3 are the balance route per chain (`/v1/solana-{env}/…/balance`, `/v1/bitcoin-{env}/…/balance`, `/v1/ethereum-{env}/…/balance`), which the backend serves once as `GET /v1/{param}/account/{address}/balance`; 3 are Ethereum routes the backend does not serve (`…/account/{address}/tokens`, `…/account/{address}/transactions`, `/v1/ethereum-{env}/tokens/metadata`); 1 is `POST /v1/events`, which the backend's `docs/openapi.yaml` documents and another Lambda function serves. The join rule for the later cross-repository check is therefore "equal shape, and a backend segment `{param}` right after `/v1/` matches any `<chain>-{env}`"; it is written in data-model.md and not implemented here.

## R6. The Powerup-id rule (US2) needs the type checker, and lives in `check-architecture`

**Decision**: rule 3 of `scripts/check-architecture.mjs`. A string literal whose text is a Powerup id (read from the manifests), outside `packages/shared/src/powerups/` and outside `packages/shared/src/analytics/events.ts` (the documented closed list), in a file that imports Powerup code (a specifier containing `powerups`), is a finding when the type it is compared with or passed to accepts any string (`checker.isTypeAssignableTo(string, partner)`: `string`, a wider type or `any`). The partner is the other operand of `===`/`!==`/`==`/`!=`, the `switch` expression of a `case`, the type after `satisfies`, or the contextual type otherwise (the parameter, the array of `.includes`). A partner typed `PowerupId` or a union that holds it (`HomeSubTabKey`) is accepted: the literal stays written and the compiler rejects a misspelt or renamed id against it. A partner whose union accepts neither every string nor every id (`TransactionType`) is another meaning of the word and is skipped. This replaces the first form of the rule, which flagged every partner that accepted every Powerup id and expected the literal to be replaced by `<x>Manifest.id`: the build with Powerups compiled off aliases `powerups/index.ts` to `index.off.ts`, which exports no manifest, so an app importing one would break that build or carry Powerup code into it (owner decision, 2026-12-10, tasks.md T031). The parser finds candidate files first (0.3 s); only those are type-checked, one program per tsconfig (`packages/shared`, `apps/extension`, `apps/mobile`) with `PowerupId` taken from `packages/shared/src/powerups/registry.ts`. TypeScript is loaded relative to the script, not the scanned root, so fixture repositories work.

**Measured against the spec's list** (34 lines, 12 files; the spec's 18 genuine lines in 5 files):

| Rule                                                                                 | Genuine lines found (of 17 judged; `events.ts` excluded on purpose)                     | Other-meaning uses flagged                                                                                                            |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| PowerupId fits the partner type, any partner                                         | 17                                                                                      | 2 (`blockchain/solana/transfer-request.ts:119` `case 'memo'` and `:147` `push('memo', …)`, the Solana Pay field, both typed `string`) |
| PowerupId fits the partner type, `string` partners excluded                          | 4 (the two `tab.key === 'skr'` and two `setActiveSubTab('skr')`, typed `HomeSubTabKey`) | 0                                                                                                                                     |
| **Chosen**: PowerupId fits; `string` partners only in files that import Powerup code | **17**                                                                                  | **0**                                                                                                                                 |

Of those 17, the chosen rule as decided on 2026-12-10 flags 13: the two `tab.key === 'skr'` and two `setActiveSubTab('skr')` already have a `HomeSubTabKey` partner. Hits of the first form by file: `apps/extension/src/pages/home/powerupBodies.tsx` 5, `apps/extension/src/pages/home/HomePage.tsx` 4, `apps/mobile/app/(app)/(tabs)/index.tsx` 4, `apps/mobile/src/powerups/index.ts` 4. Not flagged: `transaction.type === 'memo'` (partner `TransactionType`), `case 'memo'` in `utils/transactions.ts` (`TransactionType`), `transaction.action === 'swap'` (`TransactionAction | undefined`), the review row `key: 'memo'` (`"memo" | "requestedBy" | "for"`), every literal in a type position, and the comment in `hooks/useStaking.ts:4`.

Run time: 3.25 s and 2.52 s wall in two runs (three programs: 0.77–1.09 s, 0.72–0.75 s, 0.90–1.28 s).

**Rationale for the home**: the rule is a list that only shrinks about where a value may be written, which is what `check-architecture` holds; it ships as its own pull request without the contract check; and it keeps `check:contracts` under one second. **Ceiling**: the "imports Powerup code" heuristic would miss a `string`-typed id in a file that reaches Powerups only through a parent's props; the fix for such a miss is the same as for a hit (type the value `PowerupId`). A literal with no partner at all (`const id = 'swap'`) is not judged either.

**Alternatives considered**: type-less matching by the other operand's name (`id`, `key`, `tab`) — misses `powerupAllowlist.enabled.includes('skr')` and flags any field called `id`.

## R7. Solana node reads, outside origins, and the Ethereum provider

**Decision**: a Solana node call is `x.<m>(…).send()` (key `solana-node <m>`), `x.<m>(…).subscribe()` (key `solana-node <m>`), or a call to a function imported from `@solana/*`, `@solana-program/*`, `@solana-name-service/*` or `@onsol/*` with an argument named like `rpc` (key `solana-node <function>`). Other direct calls: `fetch(<url>)` whose URL resolves to a constant `https://` origin (key `direct <host>`), otherwise `direct <file>#<symbol>`; `new JsonRpcProvider(…)` (key `ethereum-node <file>#<symbol>`).

**Measured**: 29 `.send()`/`.subscribe()` sites over 17 methods; 5 library helpers (`fetchEncodedAccount`, `fetchMaybeToken`, `fetchMint`, `fetchMaybeAddressLookupTable`, `decompileTransactionMessageFetchingLookupTables`); 5 production `fetch` sites (plus `api/test-backend.ts`, used only by tests and skipped); 1 `JsonRpcProvider`. Reached by the Powerups: swap `getMultipleAccounts`; payments `getSignaturesForAddress`, `getTransaction`; memo and skr none.

**Why a node read is declared by method**: the node is one outside party, but each method is a different thing the device sends (an address, a reference key, a signed transaction), which is what "what leaves the device" needs. The node's address is never written: it is chosen by the backend's network list at run time (`blockchain/solana/networks.ts`).

## R8. Which code a Powerup is

**Decision**: a Powerup's reachable code is the walk from every top-level symbol of every file in `packages/shared/src/powerups/<id>/`, plus every file outside that folder that imports one of its symbols (its screens), plus the hand-offs its contract declares. Its entry screens per app are those importers: `apps/mobile/**` is mobile; `packages/ui/**` and `apps/extension/**` are the extension.

**Measured**: memo → `apps/mobile/src/components/MemoScreen/MemoScreen.tsx`, `packages/ui/src/components/MemoPage/MemoPage.tsx`; swap → `SwapScreen.tsx`, `SwapPage.tsx`; skr → `SkrScreen.tsx`, `SkrPage.tsx`; payments → `PaymentsScreen.tsx`, `PaymentsHistorySheet.tsx`, `PaymentsPage.tsx`, `PaymentsHistoryPage.tsx`. Adding the screens adds no route to any Powerup today.

## R9. What each Powerup reaches (the first contracts' checked values)

| Powerup  | Backend routes reached                                                                                                                                                           | Solana node                                 | Through a hand-off                                                          |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------- |
| memo     | `GET /v1/solana-{env}/powerups/{id}/build`                                                                                                                                       | none                                        | —                                                                           |
| swap     | `GET /v1/solana-{env}/ft/swap/build`, `GET /v1/solana-{env}/ft/search`, `GET /v1/solana-{env}/ft/verified`                                                                       | `getMultipleAccounts`                       | —                                                                           |
| skr      | `GET /v1/solana-{env}/skr/stake`, `GET /v1/chart/{coinId}`, `GET /v1/chart/{platform}/contract/{address}`, `GET /v1/coin/{coinId}`, `GET /v1/coin/{platform}/contract/{address}` | none                                        | —                                                                           |
| payments | none by import                                                                                                                                                                   | `getSignaturesForAddress`, `getTransaction` | `GET /v1/solana-{env}/account/{address}/balance` via `useBalance` → account |

Swap's `ft/verified` comes from `useSwapScreenLogic.ts:489` `useTokenCatalog(…)` → `hooks/useTokenCatalog.ts:52` `getTokenList`; the spec did not list it.

No Powerup reaches `POST /v1/events` by import: `trackEvent` queues the event and the HTTP transport is injected at app start (`analytics/transport.ts#createHttpTransport`). Analytics is its own flow on the uncovered list; a Powerup contract does not declare it.

## R10. The uncovered list (FR-010)

**Decision**: `UNCOVERED_FLOWS` in `scripts/check-contracts.mjs`, checked both ways against the enumeration with `againstList` (exported from `check-architecture.mjs`, where it is a private function today, `scripts/check-architecture.mjs:79-87`). A unit is covered when a **flow** contract declares it; a Powerup contract declaring a route does not cover it, because the route may serve other screens too (swap and Home's token list both reach `ft/verified`). Owner's decision, 2026-12-10, replaces this: a Powerup contract covers a unit it declares while no app code outside every Powerup reaches it, so `ft/verified` stays listed (data-model "Powerup contract", "Coverage").

**Measured initial content**: 54 units enumerated, 3 covered by `transaction-history` (`GET /v1/solana-{env}/account/{address}/transactions`, `GET /v1/bitcoin-{env}/account/{address}/transactions`, `solana-node logsNotifications`), **51 entries**: 25 backend routes (including `POST /v1/events`), 4 direct calls, 1 Ethereum provider, 21 Solana node calls. The full list is in data-model.md.

## R11. Generated output: pages, a Markdown index and a JSON index

**Decision**: `node scripts/check-contracts.mjs --write` (`pnpm generate:contracts`) writes `docs/features/<id>.md` per contract, `docs/features/README.md` and `docs/features/index.json`; without `--write` it renders in memory and fails on any difference, missing file or orphan file under `docs/features/`. `docs/features/` goes into `.prettierignore` (the backend does the same, its `.prettierignore`), because `pnpm format:check` and the pre-commit `prettier --check` would otherwise rewrite the tables and then disagree with the generator.

**Why a JSON index**: the later cross-repository check, the company knowledge base and an agent need the route keys, parties, screens and networks without parsing Markdown tables. One file, `docs/features/index.json`, sorted and with a fixed key order, carries every contract and the uncovered list. The backend needs the same file later, with the same top-level shape, so the cross-check reads two files of one format; that is recorded here and not done in the backend now.

**Determinism**: no dates, no absolute paths, contracts sorted by id, lists sorted where order carries no meaning (routes, node methods, parties) and kept as written where it does (chain steps, failures); `JSON.stringify(value, null, 2)` plus one newline. Checked by a test that renders twice and compares bytes.

## R12. One script, and drift against the backend's

**Decision**: one script, `scripts/check-contracts.mjs`, with exported pure functions and `--write`, like the backend; rule 3 of `check-architecture.mjs` for US2 (R6). The two repositories share no package, so the helpers that must behave the same (`looksSecret`, `cell`, `label`, the `finding` format, the page skeleton and `CANNOT_JUDGE` wording) are copied, and each repository's test file carries the same table of inputs and expected outputs for them. A change to one side shows as a test that the other side lacks; the cross-repository check will later compare the two `index.json` formats.

## R13. Secrets and addresses in contracts and pages

**Decision**: reuse the backend's `looksSecret` (any `://`, a host followed by a path, or a run of 20+ `[A-Za-z0-9_+=-]` containing a digit) on every string of a contract and on every generated file. Consequences: outside parties are written as bare hosts (`api.ethplorer.io`), never as URLs; a page names the manifest's programs by constant (`MEMO_PROGRAM`), never by address, because a base58 program address is token-shaped.

## R14. Wiring and time budget

| Where                                                                       | What                                                                                                                                                                                                                                                                                           | Measured or budgeted                                        |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `package.json`                                                              | `check:contracts`, `check:contracts:test`, `generate:contracts`; root devDependencies `js-yaml` `^4.3.2` and `typescript` `~5.9.2` (both already in the lockfile; knip's root workspace takes `scripts/*.mjs` as entries, `knip.json:5`, so an undeclared import would fail `check:dead-code`) | —                                                           |
| `.github/workflows/ci.yml`, job `checks` ("typecheck / lint / test / i18n") | step "Feature contracts" after "Architecture rules": `node --test scripts/check-contracts.test.mjs` then `node scripts/check-contracts.mjs`                                                                                                                                                    | ~0.5 s                                                      |
| `.githooks/pre-commit`                                                      | `pnpm check:contracts` after `pnpm check:architecture`                                                                                                                                                                                                                                         | check 0.53 s; rule 3 adds 2.5–3.3 s to `check:architecture` |
| `AGENTS.md`                                                                 | a rule in "What this repo is" sending "how does X work in the app" to `docs/features/README.md` first; a bullet in the tooling list next to "Architecture"                                                                                                                                     | —                                                           |
| `README.md`, `CONTRIBUTING.md`                                              | one line each next to `pnpm check:architecture`                                                                                                                                                                                                                                                | —                                                           |
