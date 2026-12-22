# Quickstart: Feature contracts in the wallet frontend

How a contributor works with contracts once the feature has shipped, and how to reproduce the figures this plan is built on.

## Answer "how does X work in the app"

Open `docs/features/README.md`. Each row is a Powerup or a flow, with the screens it starts on, the networks it serves and who receives data; the link opens the page with its flow diagram. Machines read the same data from `docs/features/index.json`.

## Change code that a contract describes

```sh
pnpm check:contracts        # what the code does vs what the contracts say
pnpm generate:contracts     # rewrite docs/features/ from the contracts
```

A finding names the feature, the field and the fix. Change the contract to say what the code does (or change the code), run the generator, commit both. Never edit `docs/features/` by hand: the check fails on any difference.

## Add a Powerup

1. Create `packages/shared/src/powerups/<id>/manifest.ts` and add it to `MANIFESTS` in `registry.ts`.
2. Copy `specs/047-feature-contracts/contracts/memo.contract.yaml` to `packages/shared/src/powerups/<id>/<id>.contract.yaml`, set `id`, `summary`, and run `pnpm check:contracts`: it lists the routes, node reads and parties the code reaches that the contract does not declare.
3. Write down exactly those, the failure copy keys and the storage keys; run `pnpm generate:contracts`.

## Cover a flow that has no contract

1. `pnpm check:contracts` fails with `uncovered flow: <unit>`: the code calls a backend route, node method or outside address that no contract declares.
2. Write `<id>.contract.yaml` beside the first module of the chain (example: `contracts/transaction-history.contract.yaml`). For a link the code makes through an account object or an injected function, add `handoff: { via: <file that builds the object> }`.
3. Run `pnpm check:contracts` until it passes, then `pnpm generate:contracts`, and commit.

## Unresolved network part

A finding "network part `networkId` has no chain type" means a backend call's URL starts `/v1/${networkId}` with `networkId: string`. Type the parameter `SolanaNetworkId`, `BitcoinNetworkId` or `EthereumNetworkId`; if the call already has an entry in `NETWORK_OF`, the check then says to delete it.

## Reproduce the plan figures

All on branch `feat/047-feature-contracts` at `cbe761b6` with Node 24 (`export PATH="$HOME/Library/Application Support/Herd/config/nvm/versions/node/v24.21.0/bin:$PATH"`).

```sh
# TypeScript version used by the prototypes (5.9.3)
node -e "console.log(require('./node_modules/typescript/package.json').version)"

# Powerup ids written by hand outside the Powerup folders: 34 lines in 12 files
grep -rnE "['\"\`](swap|payments|memo|skr)['\"\`]" packages/*/src apps/extension/src apps/mobile/app apps/mobile/src \
  --include='*.ts' --include='*.tsx' | grep -vE "\.test\.|\.spec\.|__tests__|__mocks__|/fixtures/|\.d\.ts" \
  | grep -v "packages/shared/src/powerups/" | wc -l

# Backend call sites: this grep prints 25; the parser finds 26, because the type argument of
# api/services/ethereum.ts:299 (get<Array<…>>) holds a ">" the grep cannot see past.
# fetch sites: 6 lines, 5 production + api/test-backend.ts (tests only)
grep -rnE "\b(apiClient|staticApiClient)\.(get|post|put|patch|delete)\b|[^.\w](get|post)<[^>]*>\(" packages/shared/src \
  --include='*.ts' | grep -vE "\.test\.|api/client\.ts" | wc -l
grep -rn "\bfetch(" packages/*/src apps/*/src --include='*.ts' --include='*.tsx' | grep -vE "\.test\.|^\S+:\s*(\*|//)" | wc -l

# Backend route keys (23), read-only, from the sibling clone
cd ../salmon-wallet-backend && node -e "import('./scripts/check-architecture.mjs').then(async (m) => { const r = (await import('node:module')).createRequire(process.cwd() + '/package.json'); console.log([...new Set(m.routeTable(process.cwd(), r('./src/constants/blockchains.js').BLOCKCHAINS).map((x) => x.key))].sort().join('\n')); })"
```

The walk, enumeration and type-checker timings (0.53 s; 2.5–3.3 s) and the per-Powerup reach tables came from throwaway prototypes of research R1–R10; in the implementation they become the tests' expected values (`scripts/check-contracts.test.mjs` asserts the five first contracts pass on the real tree, and CI prints the run time).
