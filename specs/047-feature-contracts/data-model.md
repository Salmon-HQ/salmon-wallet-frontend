# Data model: Feature contracts in the wallet frontend

Six entities: the contract (hand-written YAML, two kinds), the Powerup manifest (existing, read only), the uncovered list and the network declarations (constants in the check), the Powerup-id exceptions (a constant in `check-architecture`), and the generated output (pages, a Markdown index, a JSON index). Worked contracts: [`contracts/memo.contract.yaml`](./contracts/memo.contract.yaml) (a Powerup that talks only to the backend), [`contracts/payments.contract.yaml`](./contracts/payments.contract.yaml) (a Powerup that reads the Solana node, plus hand-offs), [`contracts/transaction-history.contract.yaml`](./contracts/transaction-history.contract.yaml) (a flow). The JSON index's shape is [`contracts/index.example.json`](./contracts/index.example.json).

## Join keys across the two repositories and the knowledge base

| Key               | Form                                                                                                                                      | Where it comes from                                                                                                                                     | Joins                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Route key**     | `<METHOD> <path>`, `{name}` for a parameter, `<chain>-{env}` for the network part (`GET /v1/solana-{env}/account/{address}/transactions`) | Derived from the code (research R5); written by hand only in a contract's `backendRoutes`, where it must match a derived key by shape                   | A frontend contract or uncovered entry → the backend contract whose `trigger` has the same shape. A backend `{param}` right after `/v1/` matches any `<chain>-{env}` (the balance route)                                                                                                                                                                                                                                                |
| **Feature id**    | kebab-case, equal to the file stem; unique in this repository                                                                             | The contract                                                                                                                                            | Pages and index entries in this repository only. A frontend feature does **not** reuse a backend id: one frontend flow can call several backend triggers (history calls the Solana and the Bitcoin routes; only the Solana one has a backend contract, `solana-transaction-enrichment`), and the later cross-check needs "which backend contracts does this flow touch", which the route keys answer without a second hand-kept mapping |
| **Powerup id**    | The manifest's `id`                                                                                                                       | `packages/shared/src/powerups/<id>/manifest.ts`, read by the parser                                                                                     | Contract id, folder name and file stem must all equal it; the backend's Powerup registry and availability table use the same id                                                                                                                                                                                                                                                                                                         |
| **Outside party** | One of `salmon-backend`, `solana-node`, `ethereum-node`, or `host:<hostname>`                                                             | Fixed vocabulary in the check; hosts from the manifest's `endpoints` or from a resolved direct call                                                     | "What leaves the device and to whom": a frontend `leavesDevice[].to` names the party; for `salmon-backend` the backend contract of each route names its own outside systems, so the two indexes chain device → Salmon backend → provider                                                                                                                                                                                                |
| **Network id**    | `solana-mainnet`, `solana-devnet`, `bitcoin-mainnet`, `bitcoin-testnet`, `ethereum-mainnet`, `ethereum-sepolia`                           | The literal unions `SolanaNetworkId`, `BitcoinNetworkId`, `EthereumNetworkId` in `packages/shared/src/types/blockchain.ts:66,73,80`, read by the parser | The backend's `src/constants/networks.js` ids (the backend has no Ethereum network)                                                                                                                                                                                                                                                                                                                                                     |

Party display names, used on pages: `salmon-backend` → "Salmon backend"; `solana-node` → "Solana node chosen by the backend"; `ethereum-node` → "Ethereum node at a fixed public address"; `host:x` → `x`.

## Feature contract — fields common to both kinds

One YAML file, `<id>.contract.yaml`, read with `load` from js-yaml. Keys are checked by hand-written code, no schema library.

| Field           | Type                                     | Required          | Checked  | Rule                                                                                                                                                                                                                                                                                                                           |
| --------------- | ---------------------------------------- | ----------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `version`       | integer                                  | yes               | yes      | Only `1` is known; any other value is refused naming the known versions.                                                                                                                                                                                                                                                       |
| `owner`         | non-empty string                         | yes               | reviewed | The person who answers whether the page is still right.                                                                                                                                                                                                                                                                        |
| `id`            | kebab-case string                        | yes               | yes      | Equals the file stem; unique across contracts.                                                                                                                                                                                                                                                                                 |
| `kind`          | `powerup` \| `flow`                      | yes               | yes      | Decides which other keys are allowed. An unknown kind stops all further judging of the file.                                                                                                                                                                                                                                   |
| `summary`       | one sentence                             | yes               | reviewed | Plain language.                                                                                                                                                                                                                                                                                                                |
| `backendRoutes` | list of route keys                       | yes (may be `[]`) | yes      | Equals, both ways and by shape, the route keys the contract's reachable code calls (R5). An unresolved network part in the code fails with "type the parameter or declare it in `NETWORK_OF`".                                                                                                                                 |
| `networkNode`   | `none` \| `{ reads, at?, why }`          | yes               | partly   | `reads`: list of node method keys (`getTransaction`), equal both ways to the node calls the reachable code makes (R7); `at`: `file#symbol` of a step outside the chain that makes them (history's subscription), included in the walk; `why` reviewed. `none`: the reachable code makes no node call.                          |
| `handoffs`      | list of `{ at: file#symbol, via: file }` | no (default `[]`) | yes      | Extra walk starts reached at run time (R4); `via`'s walk reaches `at`. In a Powerup contract, used for reads through an account object.                                                                                                                                                                                        |
| `leavesDevice`  | list of `{ what, to }`                   | yes               | partly   | `to` is a party (above). Every party the reachable code reaches has an entry, and every entry's party is reached: `salmon-backend` ⇔ `backendRoutes` non-empty; `solana-node` ⇔ `networkNode` not `none`; `host:x` ⇔ x is an origin the code reaches (and, for a Powerup, one of its manifest's `endpoints`). `what` reviewed. |
| `storage`       | list of `{ key, field?, use, what }`     | yes (may be `[]`) | partly   | `key` is a member name of `STORAGE_KEYS` (`packages/shared/src/storage/types.ts`); `use` is `read` \| `write` \| `read-write`; `field` and `what` reviewed. Completeness is reviewed (the check proves existence, not that nothing else is read).                                                                              |
| `inMemory`      | sentence                                 | no                | reviewed | What is kept only in memory, and for how long.                                                                                                                                                                                                                                                                                 |
| `onFailure`     | list of `{ when, outcome, copy? }`       | yes               | partly   | `copy`: translation keys, each present in `packages/shared/src/locales/en/translation.json`, or for a key whose first segment is a Powerup's `locales`, in `packages/shared/src/powerups/<ns>/locales/en.json`. `when`, `outcome` reviewed.                                                                                    |

Validation that applies to the whole file, before anything else and before anything is rendered (the backend's two review findings, carried from the start):

- Valid YAML and a mapping; unknown top-level keys fail (a typo is never ignored); each required key present.
- `version` known; `kind` known.
- Each value has its type, and inside every nested mapping only the keys of these tables are allowed, each with its type (`texts`, `mapping`, `mappings`, `mappingOrNone`, as the backend's `TYPES`).
- No string anywhere is secret-shaped (`looksSecret`, research R13): no `://`, no host followed by a path, no 20+ character token run with a digit.
- A file that fails any of these is not judged further and not rendered; while one fails, the uncovered list and the generated files are not compared (the backend's R11), so the one finding to fix is the one shown.

`file#symbol` references: `file` is a repository path that exists; `symbol` is a top-level name or `Class.member`, declared in that file (not merely re-exported).

## Powerup contract (`kind: powerup`)

Location: `packages/shared/src/powerups/<id>/<id>.contract.yaml`, beside `manifest.ts` (FR-001). Discovery: the registry's `MANIFESTS` (`packages/shared/src/powerups/registry.ts:21`) names the manifests; each manifest's folder must hold exactly one contract whose `id` equals the manifest's `id`. A manifest without a contract fails ("add `<id>.contract.yaml` beside the manifest"); a Powerup contract whose folder has no manifest in the registry fails.

Allowed keys: the common ones. Not allowed (FR-003): `networks`, `permissions`, `endpoints`, `programs`, `requires`, `entries` — these are read from the manifest and shown on the page as "from the manifest".

Checks specific to a Powerup:

| Rule                   | How                                                                                                                                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reachable code         | Walk from every top-level symbol of the folder's files, every importer outside the folder (its screens, R8), and `handoffs`.                                                                                    |
| Programs, non-empty    | A reached file in the folder has the property `allowedPrograms: <m>.programs`, where `<m>` is the binding imported from `./manifest`. Today: `memo/useMemoScreenLogic.ts:43`, `swap/useSwapScreenLogic.ts:361`. |
| Programs, empty        | No reached file in the folder references `useRequestSignature` (`core/confirmation/SignatureRequestContext`). Today: payments, skr.                                                                             |
| Outside origins        | Every `direct <host>` the reachable code makes has `https://<host>` in the manifest's `endpoints`, and every endpoint is reached. Today: all four declare `endpoints: []` and reach none.                       |
| Networks of the routes | The chain of each `<chain>-{env}` in `backendRoutes` is a chain of the manifest's `networks`.                                                                                                                   |

## Flow contract (`kind: flow`)

Location: next to the file of the first step of its first chain (FR-001); history: `packages/shared/src/hooks/transaction-history.contract.yaml`, beside `useTransactions.ts`. Discovery: every `*.contract.yaml` under `packages/*/src`, `apps/*/src`, `apps/mobile/app`.

Extra keys:

| Field        | Type                                    | Required | Checked  | Rule                                                                                                                                                                                                                                                                                                                                                                           |
| ------------ | --------------------------------------- | -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `entries`    | `{ mobile?, extension? }`, at least one | yes      | yes      | `mobile`: `{ route, file }`; `file` is under `apps/mobile/app/`, `route` equals the Expo Router path of `file` (groups `(…)` removed, `index` dropped). `extension`: `{ file, page? }`; `page` is a member of the `PageView` union in `apps/extension/src/pages/home/pages.ts`. In both, the walk from every top-level symbol of `file` reaches the first step of every chain. |
| `alsoFrom`   | list of `file`                          | no       | yes      | Other screens that start the flow (history: Send's recent recipients); each exists and its walk reaches a first step.                                                                                                                                                                                                                                                          |
| `chains`     | list of `{ name, steps }`               | yes      | partly   | `name` is a chain (`solana`, `bitcoin`, `ethereum`). `steps`: ordered list of `{ at: file#symbol, handoff?: { via: file } }`. Each `at` exists; each step reaches the next by the walk, or by its `handoff` (R4). The order as a description of the flow is reviewed.                                                                                                          |
| `networks`   | list of network ids                     | yes      | yes      | Each a wallet network id; non-empty; every chain named in `chains` has at least one network here.                                                                                                                                                                                                                                                                              |
| `notOffered` | sentence                                | no       | reviewed | Code that exists for a chain the backend does not serve (history: Ethereum).                                                                                                                                                                                                                                                                                                   |

Reachable code of a flow: the walk from every step's `at`, `networkNode.at` and `handoffs`. The entries are not walk starts (a screen reaches much more than the flow).

## Uncovered list

`UNCOVERED_FLOWS` in `scripts/check-contracts.mjs`, sorted, checked both ways with `againstList` (FR-010): an enumerated unit that no flow contract declares and the list does not hold fails ("add a flow contract; adding to the list needs the owner's agreement"); an entry whose unit is declared by a flow contract or no longer exists fails ("delete it from the list"). A unit is a backend route key, a `solana-node <method>`, an `ethereum-node <file>#<symbol>`, or a `direct <host>` / `direct <file>#<symbol>` (research R5, R7). Initial content, from the run in research R10: **51 entries**.

```js
export const UNCOVERED_FLOWS = [
  'GET /v1/bitcoin-{env}/account/{address}/balance',
  'GET /v1/bitcoin-{env}/account/{address}/utxo',
  'GET /v1/chart/{coinId}',
  'GET /v1/chart/{platform}/contract/{address}',
  'GET /v1/coin/{coinId}',
  'GET /v1/coin/{platform}/contract/{address}',
  'GET /v1/dapp/metadata',
  'GET /v1/ethereum-{env}/account/{address}/balance',
  'GET /v1/ethereum-{env}/account/{address}/tokens',
  'GET /v1/ethereum-{env}/account/{address}/transactions',
  'GET /v1/ethereum-{env}/tokens/metadata',
  'GET /v1/exchange-rates',
  'GET /v1/networks',
  'GET /v1/solana-{env}/account/{address}/balance',
  'GET /v1/solana-{env}/account/{address}/stakes',
  'GET /v1/solana-{env}/ft/search',
  'GET /v1/solana-{env}/ft/swap/build',
  'GET /v1/solana-{env}/ft/verified',
  'GET /v1/solana-{env}/nft',
  'GET /v1/solana-{env}/powerups/availability',
  'GET /v1/solana-{env}/powerups/{id}/build',
  'GET /v1/solana-{env}/skr/stake',
  'POST /v1/events',
  'POST /v1/solana-{env}/nft/{mintAddress}',
  'POST /v1/solana-{env}/nft/{mintAddress}/transfer',
  'direct api.ethplorer.io',
  'direct packages/shared/src/api/services/bitcoin.ts#fetchTransactionHex',
  'direct packages/shared/src/api/services/bitcoin.ts#postToRelay',
  'direct www.salmonwallet.io',
  'ethereum-node packages/shared/src/blockchain/ethereum/EthereumAccount.ts#EthereumAccount',
  'solana-node decompileTransactionMessageFetchingLookupTables',
  'solana-node fetchEncodedAccount',
  'solana-node fetchMaybeAddressLookupTable',
  'solana-node fetchMaybeToken',
  'solana-node fetchMint',
  'solana-node getAccountInfo',
  'solana-node getBalance',
  'solana-node getBlockHeight',
  'solana-node getEpochInfo',
  'solana-node getFeeForMessage',
  'solana-node getLatestBlockhash',
  'solana-node getMultipleAccounts',
  'solana-node getRecentPrioritizationFees',
  'solana-node getSignatureStatuses',
  'solana-node getSignaturesForAddress',
  'solana-node getSlot',
  'solana-node getTokenAccountsByOwner',
  'solana-node getTransaction',
  'solana-node isBlockhashValid',
  'solana-node sendTransaction',
  'solana-node simulateTransaction',
];
```

The two Bitcoin relay calls stay keyed by `file#symbol` because their URLs come from a function over `config/bitcoin-relays.ts`; resolving them to `direct mempool.space` and `direct blockstream.info` is a later refinement, not needed by any first contract.

## Network declarations

`NETWORK_OF` in `scripts/check-contracts.mjs`: `file#symbol` → chain, for a call whose network part the code does not type (research R5). Checked both ways: a call that resolves on its own, or no longer exists, makes its entry stale ("delete it"); a new unresolved call fails ("type the parameter `SolanaNetworkId` / `BitcoinNetworkId` / `EthereumNetworkId`; adding here needs the owner's agreement"). Initial content: the 12 sites of research R5 (bitcoin ×3, ethereum ×3, solana ×6). It only shrinks.

## Powerup-id exceptions (US2)

`KNOWN_POWERUP_ID_LITERALS` in `scripts/check-architecture.mjs`, entries `'<file> <id>'`, checked both ways with `againstList`. `POWERUP_ID_LIST_OWNERS = ['packages/shared/src/analytics/events.ts']` is the permanent, documented exception (the closed analytics list guarded by its own test), skipped by the rule. Initial content of the shrinking list: empty if the US2 pull request replaces the 17 lines with the manifests' ids (the plan's default); otherwise the 10 pairs `HomePage.tsx skr`, `(tabs)/index.tsx skr`, `powerupBodies.tsx memo|payments|skr|swap`, `apps/mobile/src/powerups/index.ts memo|payments|skr|swap`.

## Generated page (`docs/features/<id>.md`)

Sections in order; each fact row says `check` or `reviewer` (FR-014).

1. `# <id>` and one line: generated from `<contract path>` by `pnpm generate:contracts`; never edit by hand.
2. The `summary`.
3. Where it starts: one row per app — the screens (Powerup: discovered importers; flow: `entries` and `alsoFrom`), `check`.
4. Flow diagram: a fenced `mermaid` block, `flowchart TD`. Nodes: entry per app `([…])`; each step `[…]` labelled `file#symbol`; each backend route `{{…}}`, grouped under a `salmon-backend` party node; the Solana node `{{…}}` with its methods; each outside host; each storage key `[(…)]`; each failure outcome `[/…/]`. Edges: entry → first step; step → step solid when an import carries it, dashed `-.->|"handed over at run time, wired in <via>"|` for a hand-off; a step → each route or node method its own walk reaches first (the deepest step whose walk reaches it, as the backend's `deepest`). Every label is quoted, `"` becomes `#quot;`, and pipes and backslashes are escaped (the backend's `label` and `cell`).
5. Facts table `| Fact | Value | Checked by |`: kind, owner, networks (Powerup: from the manifest), permissions, endpoints, programs by constant name and requires (Powerup, "from the manifest", `check`), backend routes, node reads, steps, order of the steps (`reviewer`), hand-offs (`check` for the wiring, `reviewer` for the meaning).
6. What leaves the device: table `| What | To | Checked by |`.
7. On the device: storage rows and `inMemory`.
8. On failure: `when` → `outcome`, with each copy key and its English text read from the locale file.
9. What the check cannot judge: the fixed list (order of steps, plain sentences, completeness of storage and failures, the walk's over- and under-approximation of research R2, that country and platform availability is the backend's availability table and never declared here).

## Index (`docs/features/README.md`)

`| Feature | Kind | Starts on | Networks | Sends to | Owner |`, one row per contract sorted by id, each linking its page; then "Flows without a contract yet: N" with the count of `UNCOVERED_FLOWS`.

## JSON index (`docs/features/index.json`)

Machine-readable twin of the index, for the cross-repository check and the knowledge base (shape: [`contracts/index.example.json`](./contracts/index.example.json)). Top level, in this key order: `format` (1), `repository`, `features` (sorted by id), `uncovered` (sorted). Each feature, in this key order: `id`, `kind`, `version`, `owner`, `contract` (path), `page` (path), `networks`, `screens` (`{ mobile: [...], extension: [...] }`), `backendRoutes`, `nodeReads`, `parties`. Lists sorted unless order means something. The backend will need a file of the same `format`; not changed now.

## State of a hand-written id (US2) and of a network declaration

```text
literal id in Powerup-aware code --(US2 PR replaces it with <m>.id)--> no finding
literal id listed as exception   --(code fixed)--> check fails: "is fixed, delete it"
NETWORK_OF entry                 --(parameter typed)--> check fails: "resolves on its own, delete it"
uncovered unit                   --(flow contract declares it)--> check fails: "is covered, delete it"
```
