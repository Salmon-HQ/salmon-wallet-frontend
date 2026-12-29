# AGENTS.md instructions for `.maestro/`

## Responsibility

Maestro end-to-end test suite for `apps/mobile`. Drives the Expo dev
build on iOS Simulator / Android emulator. This is the canonical
home for mobile integration tests.

## Layout rules

- `flows/smoke/<category>/<name>.yaml` — read-only walks. Idempotent.
- `flows/actions/<category>/<name>.yaml` — state-modifying. Each leaf
  flow handles its own `clearState + launchApp + recover` so it can
  run stand-alone.
- `suites/<name>.yaml` — orchestrators. Use `runFlow` to chain leaf
  flows in a deterministic order. Destructive flows go last.
- `subflows/<name>.yaml` — reusable building blocks (recovery,
  navigation helpers). No `clearState`.
- `screenshots/` — gitignored runtime output. Path mirrors the flows
  tree (`screenshots/smoke/auth/...`, `screenshots/actions/send/...`).
  Maestro 2 captures under `~/.maestro/tests/<run>/`; `run.sh` copies each
  run's captures here when it ends.

## Conventions

- **Run through `./run.sh`**, never `maestro test` directly. It anchors the
  cwd, hands every secret to the flow as a `MAESTRO_` variable, re-applies the Android port mapping,
  and refuses to start when the backend is down. Each of those fails silently
  or misleadingly when done by hand; `README.md` explains how. Reach for bare
  `maestro` only to debug the runner itself.
- **Working directory**: `takeScreenshot` paths in the flow YAML are resolved
  relative to the cwd, so anything invoked from elsewhere creates a stray
  `screenshots/` directory. The repo-root `.gitignore` blocks the obvious
  mis-locations defensively (`/.maestro/`, `**/.maestro/screenshots/`), and
  `run.sh` cds to this folder for you.
- **Selectors**: `id:` (testID) > `text:` > `point:` coords. Add a
  testID upstream when an element keeps requiring point taps.
- **Secrets**: live in `.env.test` (gitignored). Document any new
  variable in `.env.test.example`. Never pin literal seed words,
  passwords, or wallet addresses in a tracked YAML file — assert by
  structural property instead: tap the reveal overlay by id, then
  `extendedWaitUntil: notVisible:` that same id. iOS keeps secret text out
  of the hierarchy, so a text assertion on it passes whatever the screen
  shows.
- **Recovery cost**: each action flow re-recovers from seed. Acceptable
  for isolation; the suite orchestrator does not de-dup recoveries.
- **Destructive reset**: `actions/reset/remove-all-wallets.yaml` wipes
  the device. Always last in `suites/actions.yaml`.

- **Conditional steps**: `runFlow: when: visible:` is for dismissing
  something that may or may not be there (a consent screen, a biometric
  prompt). The step a flow exists to prove is never inside one: set the app
  up so the element must appear and assert it, or the flow passes on a
  wallet that never shows it.

## Fault flows

A failure notice ("could not load", "may be out of date") never shows on a
healthy backend, so an ordinary flow cannot prove it. `flows/faults/` holds the
flows that do, one per `onFailure` row of a feature contract:

1. **Declare.** The row names its flow under `seenBy` in the feature's
   `*.contract.yaml`; the flow's first comment names the contract's id and the
   row. `pnpm check:contracts` refuses a `seenBy` whose flow is missing, and
   holds the number of rows without one so it only goes down.
2. **Provoke.** `scripts/e2e-fault-proxy.mjs` (repo root) stands between the
   app and the backend. The flow sets its rules with
   `runScript: scripts/set-faults.js` and `RULES` (status, dropped connection,
   or fields laid over the real answer), before the screen first asks; a rule
   set after the first answer meets the app's cache instead of the failure.
3. **Assert both ways.** Wait for the notice by id, capture it, clear the rules
   (the same script without `RULES`), retry the way the user would, and wait
   for the notice to go. A flow that only sees the failure also passes on a
   backend that is simply down.

Running one: start the proxy (`FAULT_PROXY_UPSTREAM=<backend> node
scripts/e2e-fault-proxy.mjs`), start Metro with
`EXPO_PUBLIC_API_URL=http://127.0.0.1:3101`, and run the flow with
`SALMON_API_URL=http://127.0.0.1:3101 ./run.sh flows/faults/...`. The runner
refuses a fault flow without the proxy and clears the rules before and after.
What the proxy cannot provoke (a write to the device's storage that fails) has
no fault flow yet.

## Pre-flight

Before authorizing `actions/*` flows, check the test wallets' actual
state — balance/NFT via a quick RPC query or the app itself — rather than
assuming the last run left them funded. Wallet A funds Send and is where
the NFT transfer flow expects its fixture to start; the flow is a round trip
(A → B → A), so a run that died between the legs leaves the NFT parked in
Wallet B and the next run has to move it home first.

Missing prerequisite → the flow should skip with a clear message, not fail
cryptically mid-flow. Backend reachable but behaving wrong → fail, never
skip. The backend-down half of that rule is enforced by `run.sh`, which is
this suite's answer to the web and extension suites' `isBackendUp()`: Maestro
has no per-flow skip, so the gate lives in the runner and stops the whole run
instead. Fund prerequisites are still checked by hand.

`flows/smoke/swap/quote.yaml` is the one flow that reads mainnet funds: Swap
exists on mainnet only, so Wallet A needs 0.01 SOL plus fees there. It stops at
the review and never confirms. `run.sh` refuses it, and the smoke suite that
includes it, on a backend that does not offer Swap to the platform under test.

## When extending the suite

1. Decide smoke vs action by whether the flow modifies persistent or
   chain state.
2. Place the YAML under the matching category folder. Create the
   category folder if none fits.
3. If the flow needs new env vars, update both `.env.test` and
   `.env.test.example`.
4. Mirror the flow path under `screenshots/<smoke|actions>/<category>/`.
5. Add a `runFlow` entry to the matching `suites/<smoke|actions>.yaml`
   so the new flow runs as part of the suite.
