# Quickstart: proving the architecture blueprint

Commands run from the repository root with Node 24 (`.nvmrc`). In a Claude Code shell, put Node 24 first: `export PATH="$HOME/Library/Application Support/Herd/config/nvm/versions/node/v24.21.0/bin:$PATH"`. Saved outputs go to a scratch folder outside the repository (`$S` below), never into it.

## 0. Baseline (before Story 1)

`baseline.md` holds the suite totals and check answers at `eb664499`. Save, in addition, what Story 1 must reproduce:

```sh
S=$(mktemp -d)
node scripts/check-architecture.mjs > $S/arch.txt 2>&1; echo "exit $?" >> $S/arch.txt
node scripts/check-architecture.mjs --no-types > $S/arch-no-types.txt 2>&1; echo "exit $?" >> $S/arch-no-types.txt
node scripts/check-contracts.mjs > $S/contracts.txt 2>&1; echo "exit $?" >> $S/contracts.txt
node -e "import('./scripts/check-architecture.mjs').then(a => console.log(a.check(process.cwd(), { apiClient: [], network: [], powerupIds: [] }).map(e => e.split('\n')[0]).join('\n')))" > $S/raw.txt
wc -w AGENTS.md CLAUDE.md > $S/words.txt
```

`raw.txt` holds every finding with every list emptied: 4 lines today (the two backend-call and two network-call files), which is what the rules find before their lists are applied.

## Story 1: same verdict from the blueprint

```sh
node scripts/check-architecture.mjs 2>&1 | diff - <(head -1 $S/arch.txt)          # only the summary line's wording differs
node -e "import('./scripts/check-architecture.mjs').then(a => { const l = a.loadBlueprint(process.cwd()); for (const r of l.blueprint.rules) r.exceptions = []; console.log(a.check(process.cwd(), l).map(e => e.split('\n')[0]).join('\n')) })" | diff - $S/raw.txt
node scripts/check-contracts.mjs 2>&1 | diff - <(head -1 $S/contracts.txt)          # byte-identical
node --test scripts/check-architecture.test.mjs && node --test scripts/check-contracts.test.mjs
git grep -nE "packages/|apps/|apiClient|fetch|axios|events\.ts" scripts/check-architecture.mjs   # SC-001: no rule data left; only comments and how code is read
pnpm generate:architecture && node scripts/check-architecture.mjs                    # page written, then clean
printf '\nx\n' >> docs/ARCHITECTURE-RULES.md && node scripts/check-architecture.mjs; git checkout docs/ARCHITECTURE-RULES.md   # fails naming the page and pnpm generate:architecture
pnpm generate:architecture && md5 -q docs/ARCHITECTURE-RULES.md && pnpm generate:architecture && md5 -q docs/ARCHITECTURE-RULES.md   # two equal sums
```

## Story 2: the zero rules

```sh
node scripts/check-architecture.mjs        # workspace import, entry folder import, network call in a screen, mobile context name: 0 each
node --test scripts/check-architecture.test.mjs   # one fixture per rule fails it, including shared importing ../../ui/src/... by a relative path
pnpm lint                                  # the ESLint boundary blocks are untouched and still answer (FR-016)
```

## Story 3: four lists paid to zero

After each payment, its list is empty in `architecture.yaml` and the check passes; then the gate. Per item, the proof research.md R5 names: the five retargeted mocks of `useAvailableNetworks` (grep them: `git grep -n "hooks/useAvailableNetworks'" -- '*.test.*'` lists only the hook's own tests afterwards), the six extension mocks of `@salmon/shared/utils/account` turned into partial mocks of `@salmon/shared` (`git grep -n "shared/utils/account"` prints nothing), the font mocks of `apps/mobile/__tests__/root-layout.test.tsx`, and `pnpm check:parity` after the component folder moves. The fonts are proven by `pnpm --filter @salmon/mobile export:check` and by the fonts drawn in a Maestro smoke run.

## Story 4: renames

Per workspace pull request, from `renames.tsv` (rows of that workspace, twins and tests included):

```sh
awk -F'\t' 'NR>1 && $1 ~ /^packages\/shared\// {print $1"\t"$2}' specs/048-architecture-blueprint/renames.tsv | while IFS=$'\t' read -r from to; do mkdir -p "$(dirname "$to")"; git mv "$from" "$to"; done
```

Then rewrite the importers (`pnpm typecheck` lists every one left), the string-path mocks (column 6 of `renames.tsv` counts them per file), and each file in column 7 (`eslint.config.js` door patterns become `*-account`, `knip.json`, `apps/mobile/index.js`, `scripts/check-dom-parity.mjs`, `scripts/check-contracts.mjs` and its test, the feature contracts, then `pnpm generate:contracts`, then the prose). Proof: `git grep -nE "<old base name>"` for each renamed base prints only `specs/`; `pnpm lint` with a fixture import of an account class from a Powerup still failing; the gate. No rename is case-only, so no two-step `git mv` is needed.

## Story 5: the pull-request rules

On a test pull request into the integration branch: add an entry to any `exceptions` list; `blueprint exemption lists do not grow` fails naming it; add the label `blueprint-exception`; it passes. Remove the `## Clean-context review` section from the description; `clean-context review verdict` fails naming `docs/REVIEW-CRITERIA.md`. Locally:

```sh
git show origin/feat/048-architecture-blueprint:architecture.yaml > $S/base.yaml && node scripts/check-architecture.mjs --grown-since $S/base.yaml
```

## Story 6: screens reach keys and storage through hooks

On its own branch. First the tests of research.md R6 ("Test to write first"), run green against today's code and committed alone; then each move, after which the same tests pass unchanged; then the check reports the list at its stated number; then the gate and the end-to-end runs below; then the owner's phone test, recorded in the pull request before merge.

## 7 and 8: imports between shared folders

```sh
pnpm check:cycles        # the one that decides: "No circular dependency found!"
node scripts/check-architecture.mjs
```

## Gate (after every story)

```sh
pnpm --filter @salmon/shared test && pnpm --filter @salmon/ui test && pnpm --filter @salmon/extension test && pnpm --filter @salmon/mobile test   # totals at or above baseline.md
pnpm turbo run typecheck lint
pnpm check:architecture && pnpm check:architecture:test
pnpm check:contracts && pnpm check:contracts:test
pnpm check:parity && pnpm check:parity:test
pnpm check:cycles && pnpm check:dead-code && pnpm check:single-kit && pnpm check:i18n && pnpm check:backend-routes
pnpm format:check
pnpm --filter @salmon/extension build
pnpm --filter @salmon/mobile export:check
```

The mobile suite prints its test noise only with `--silent=false`; a pass is the summary line.

## End to end

Both suites need the backend running locally and the test wallets funded; neither runs in CI on these stories. What each guide states, in its order:

### Extension (Playwright), `apps/extension/.playwright/README.md` and `AGENTS.md`

1. Chromium for the pinned Playwright: `pnpm --filter @salmon/extension exec playwright install chromium` (if it times out, the guide gives the manual unzip into `~/Library/Caches/ms-playwright/chromium-<rev>/` with an `INSTALLATION_COMPLETE` file).
2. The backend (`salmon-api`) on `127.0.0.1:3001`, from the sibling checkout `../salmon-wallet-backend`, which the devnet fixture script also reads (`SALMON_BACKEND_DIR` otherwise).
3. `apps/extension/.playwright/.env.test` from `.env.test.example`: password, seeds A and B, both addresses.
4. A development build pointed at by `dist/chrome-mv3`: `cd apps/extension && pnpm build --mode development && ln -sfn chrome-mv3-dev dist/chrome-mv3`. A real `dist/chrome-mv3` folder is a production build, and the runner would load it; the global setup refuses a build older than its sources.
5. Run headless, so no window takes the screen and no mouse movement resets the auto-lock: `SALMON_E2E_HEADLESS=1 pnpm --filter @salmon/extension e2e`; on-chain specs only with `SALMON_E2E_ONCHAIN=1`. The suite is serial (`workers: 1`).

The global setup stops before any spec, naming the fix, when a secret is missing, the build is missing or stale, Chromium is missing, or `scripts/devnet-fixtures.cjs` cannot fund Wallet A (it stops naming the faucet when Wallet B is under 0.5 SOL).

### Mobile (Maestro), `apps/mobile/.maestro/README.md` and `AGENTS.md`

1. Maestro CLI installed (`$HOME/.maestro/bin/maestro`).
2. The backend on `127.0.0.1:3001`: every flow needs it, account creation and recovery included; `run.sh` refuses to start when it is down.
3. `apps/mobile/.maestro/.env.test` from `.env.test.example`: `SALMON_TEST_PASSWORD`, `SALMON_TEST_SEED_A`, `SALMON_TEST_SEED_B`, both wallet addresses, and `SALMON_SEED_VAULT_PIN` for the Seeker emulator.
4. The device: the iPhone simulator with the Expo dev build installed (`pnpm --filter @salmon/mobile ios`), or the Android emulator, unlocked (`apps/mobile/.maestro/android-unlock.sh --device emulator-5554`; `run.sh` refuses a locked one and re-applies `adb reverse tcp:3001 tcp:3001` itself).
5. Metro, started without `--no-dev`: `pnpm --filter @salmon/mobile start`. `run.sh` checks `http://localhost:8081/status`, waits for the first bundle build, and refuses a production bundle (the Seed Vault flows need `__DEV__`).
6. Always through the runner, from anywhere: `apps/mobile/.maestro/run.sh suites/smoke.yaml`; state-changing flows (`suites/actions.yaml`, `flows/actions/...`) only when the owner authorizes the run, after checking the wallets' balance and the NFT fixture. Seed Vault flows run on the Seeker emulator: `run.sh --device emulator-5554 flows/actions/seed-vault/...`, with wallet A's seed loaded once into the simulator (`flows/actions/seed-vault/import-test-seed.yaml`).

Fault flows (not needed by these stories) also need `scripts/e2e-fault-proxy.mjs` and Metro started with `EXPO_PUBLIC_API_URL=http://127.0.0.1:3101`.
