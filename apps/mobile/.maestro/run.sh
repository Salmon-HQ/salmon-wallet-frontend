#!/usr/bin/env bash
#
# Runner for the mobile Maestro suite. Does what playwright.config.ts + env.ts
# do for the web and extension suites: load suite-local secrets, refuse to run
# against a half-ready environment, and hand Maestro a fully specified command.
#
#   ./run.sh suites/smoke.yaml
#   ./run.sh flows/smoke/settings/about.yaml
#   ./run.sh --device emulator-5554 suites/smoke.yaml
#   ./run.sh --shard-split=2 suites/smoke.yaml     # split across 2 devices
#   ./run.sh --release flows/...                    # an installed release APK: no Metro
#
# Any flag it does not recognise is forwarded to `maestro test` untouched.
set -euo pipefail

# Screenshot paths inside the flow YAML are cwd-relative, so the suite only
# behaves when Maestro runs from here. Anchoring to the script's own directory
# means the runner works from anywhere.
SUITE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SUITE_DIR"

RED=$'\033[31m'; YELLOW=$'\033[33m'; GREEN=$'\033[32m'; DIM=$'\033[2m'; OFF=$'\033[0m'
die() { printf '%s✖ %s%s\n' "$RED" "$1" "$OFF" >&2; exit 1; }
warn() { printf '%s! %s%s\n' "$YELLOW" "$1" "$OFF" >&2; }
ok() { printf '%s✓ %s%s\n' "$GREEN" "$1" "$OFF"; }

API_URL="${SALMON_API_URL:-http://127.0.0.1:3001}"
API_PORT="${API_URL##*:}"

command -v maestro >/dev/null 2>&1 || die "maestro not on PATH. Install: curl -Ls https://get.maestro.mobile.dev | bash"

# ---------------------------------------------------------------- secrets ----
# Maestro hands a flow only the shell variables prefixed MAESTRO_, so each value
# is exported under that prefix — never passed as `-e KEY=value`, which puts
# seeds and the password in the process list for anything that runs `ps`.
# Forgetting one does not fail: the flow interpolates
# the literal string "undefined", types it into the seed field, and dies many
# steps later on an unrelated selector. Fail here instead, naming the variable.
[[ -f .env.test ]] || die ".env.test missing. Copy .env.test.example and fill it in."
set -a; . ./.env.test; set +a

REQUIRED=(
  SALMON_TEST_PASSWORD
  SALMON_TEST_SEED_A
  SALMON_TEST_SEED_B
  SALMON_TEST_WALLET_A_ADDR
  SALMON_TEST_WALLET_B_ADDR
)
MISSING=()
for key in "${REQUIRED[@]}"; do
  [[ -n "${!key:-}" ]] || MISSING+=("$key")
done
[[ ${#MISSING[@]} -eq 0 ]] || die "Missing in .env.test: ${MISSING[*]}"

for key in "${REQUIRED[@]}"; do
  export "MAESTRO_$key=${!key}"
done
# Optional: only the flows that need them read these, so a missing one is not
# fatal here (the Seed Vault flows need the simulator anyway).
for key in SALMON_SEED_VAULT_PIN SALMON_SEED_VAULT_ADDR; do
  [[ -n "${!key:-}" ]] && export "MAESTRO_$key=${!key}"
done

# ----------------------------------------------------------------- device ----
DEVICE=""
RELEASE=0
PASSTHROUGH=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --device|--udid) DEVICE="$2"; shift 2 ;;
    --device=*|--udid=*) DEVICE="${1#*=}"; shift ;;
    --release) RELEASE=1; shift ;;
    *) PASSTHROUGH+=("$1"); shift ;;
  esac
done
[[ ${#PASSTHROUGH[@]} -gt 0 ]] || die "Nothing to run. Pass a flow or suite, e.g. ./run.sh suites/smoke.yaml"

# An Android device id is either "emulator-N" or a raw adb serial. Everything
# else (a simulator UDID, or no --device at all with a booted simulator) is iOS.
IS_ANDROID=0
if [[ -n "$DEVICE" ]]; then
  [[ "$DEVICE" == emulator-* ]] && IS_ANDROID=1
elif command -v adb >/dev/null 2>&1 && adb devices 2>/dev/null | grep -q "device$"; then
  IS_ANDROID=1
fi

# The Android emulator resolves 127.0.0.1 to itself, not to this host, so the
# app cannot see the backend without a port mapping — and the mapping does not
# survive an emulator reboot. Re-applying it is idempotent and cheap.
if [[ $IS_ANDROID -eq 1 ]] && command -v adb >/dev/null 2>&1; then
  ADB=(adb)
  [[ -n "$DEVICE" ]] && ADB=(adb -s "$DEVICE")
  if "${ADB[@]}" reverse "tcp:$API_PORT" "tcp:$API_PORT" >/dev/null 2>&1; then
    ok "adb reverse tcp:$API_PORT → host"
  else
    warn "adb reverse failed; the app may not reach the backend from the emulator"
  fi
  # Gboard's "Try out your stylus" card opens over the app on the first text
  # field and hides every selector under it.
  "${ADB[@]}" shell settings put secure stylus_handwriting_enabled 0 >/dev/null 2>&1 || true
fi


# ---------------------------------------------------------------- backend ----
# Account creation and recovery call the API, so every flow needs it — including
# the ones that need no funds. Without it the app burns the axios timeout on
# "Recovering Account" and then blames the seed phrase, which reads as a suite
# full of real failures. Refuse to start instead of producing that noise.
#
# Retried and generous: serverless-offline is slow to answer its first request,
# and a false negative here costs a whole confusing run.
backend_up() {
  for _ in 1 2; do
    curl -s -o /dev/null --max-time 10 "$API_URL" 2>/dev/null && return 0
    sleep 1
  done
  return 1
}

if backend_up; then
  ok "backend reachable at $API_URL"
else
  die "backend unreachable at $API_URL.
    Every flow needs it — recovery calls the API and fails without it.
    Start it, or point SALMON_API_URL somewhere that is up."
fi

# ------------------------------------------------------------------ metro ----
# The dev build loads its JS from Metro. When Metro is down the dev launcher has
# no server entry to tap, so every flow dies inside dev-launcher-pass.yaml on a
# selector — which reads as a broken suite rather than a missing bundler.
# A release build carries its bundle, so --release skips Metro, the bundle and
# the dev-build checks below.
METRO_URL="${SALMON_METRO_URL:-http://localhost:8081/status}"
if [[ $RELEASE -eq 1 ]]; then
  ok "release build: no Metro needed"
elif curl -s -m 5 "$METRO_URL" 2>/dev/null | grep -q "packager-status:running"; then
  ok "Metro bundler running"
else
  die "Metro is not running at ${METRO_URL%/status}.
    The dev build loads its JS from it; without it the dev launcher has nothing
    to open and every flow fails on a selector. Start it with:
      pnpm --filter @salmon/mobile start"
fi

# ------------------------------------------------------------------ single ---
# Maestro's device forwarder binds a fixed port (7001): a second run against
# the same machine fails in seconds with an IOException that reads like a
# broken flow. Refuse instead, naming the run that holds it.
LOCK_DIR="${TMPDIR:-/tmp}/salmon-maestro.lock"
# A runner killed with -9 leaves its lock behind. Free it once that run is gone
# and no Maestro JVM is left holding the device.
if ! kill -0 "$(cat "$LOCK_DIR/pid" 2>/dev/null)" 2>/dev/null && ! pgrep -f maestro.cli.AppKt >/dev/null; then
  rm -rf "$LOCK_DIR"
fi
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  die "another Maestro run holds $LOCK_DIR (pid $(cat "$LOCK_DIR/pid" 2>/dev/null || echo '?')).
    Wait for it, or remove the directory if that run is gone."
fi
echo $$ > "$LOCK_DIR/pid"
trap 'rm -rf "$LOCK_DIR"' EXIT

# ------------------------------------------------------------------ device ---
if [[ $IS_ANDROID -eq 1 ]]; then
  [[ "$("${ADB[@]}" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]] \
    || die "no booted Android device${DEVICE:+ ($DEVICE)}. Boot the emulator first."
  ok "Android device booted"
  # Behind a screen lock Android keeps app storage sealed: the app reads as not
  # installed and every flow fails on its first selector.
  [[ "$("${ADB[@]}" shell dumpsys user 2>/dev/null | grep -m1 -o 'RUNNING_[A-Z_]*')" == "RUNNING_UNLOCKED" ]] \
    || die "the Android device is locked. Unlock it with the PIN in .env.test (SALMON_SEED_VAULT_PIN):
      $SUITE_DIR/android-unlock.sh${DEVICE:+ --device $DEVICE}"
  ok "Android device unlocked"
fi

# ------------------------------------------------------------------ bundle ---
# The dev launcher waits on Metro's first build of the bundle (tens of
# seconds on a cold cache) and the first flow reads that as a hang. Build it
# here. In this monorepo the entry is apps/mobile/index — /index.bundle 404s.
PLATFORM=$([[ $IS_ANDROID -eq 1 ]] && echo android || echo ios)
if [[ $RELEASE -eq 0 ]]; then
BUNDLE_URL="${METRO_URL%/status}/apps/mobile/index.bundle?platform=$PLATFORM&dev=true&minify=false"
BUNDLE_CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 300 "$BUNDLE_URL" 2>/dev/null || true)
[[ "$BUNDLE_CODE" == "200" ]] || die "Metro could not build the $PLATFORM bundle (HTTP ${BUNDLE_CODE:-none}).
    Open $BUNDLE_URL to see the error."
ok "Metro bundle built for $PLATFORM"
fi

# -------------------------------------------------------------- installed ---
# A dev build made for another Expo SDK loads this checkout's bundle and
# fails at runtime in ways that look like app bugs. Compare the SDK baked
# into the installed build with the checkout's.
if [[ $IS_ANDROID -eq 1 && $RELEASE -eq 0 ]]; then
  APK_PATH=$("${ADB[@]}" shell pm path io.salmonwallet.app 2>/dev/null | head -1 | sed 's/^package://' | tr -d '\r')
  [[ -n "$APK_PATH" ]] || die "io.salmonwallet.app is not installed. Build it: pnpm --filter @salmon/mobile android"
  TMP_APK=$(mktemp -t salmon-apk)
  "${ADB[@]}" pull "$APK_PATH" "$TMP_APK" >/dev/null 2>&1
  INSTALLED_CONFIG=$(unzip -p "$TMP_APK" assets/app.config 2>/dev/null)
  rm -f "$TMP_APK"
  INSTALLED_SDK=$(sed -n 's/.*"sdkVersion":"\([0-9]*\)\..*/\1/p' <<<"$INSTALLED_CONFIG")
  EXPECTED_SDK=$(node -p "require('$SUITE_DIR/../../../node_modules/expo/package.json').version.split('.')[0]")
  [[ "$INSTALLED_SDK" == "$EXPECTED_SDK" ]] || die "the installed build is for Expo SDK ${INSTALLED_SDK:-unknown}; this checkout is SDK $EXPECTED_SDK.
    Rebuild it: rm -rf apps/mobile/android && pnpm --filter @salmon/mobile android"
  ok "installed build matches Expo SDK $EXPECTED_SDK"
  # Without the quiet dev menu, a sheet covers the first screen at launch and
  # a floating tools button covers the settings gear on every screen.
  [[ "$INSTALLED_CONFIG" == *withQuietDevMenu* ]] || die "the installed build predates the quiet dev menu (plugins/withQuietDevMenu.js).
    Rebuild it: pnpm --filter @salmon/mobile android"
  ok "installed build opens without the dev menu"
fi

# ------------------------------------------------------------- seed vault ---
# The Seed Vault and dApp flows fail on their first Seed Vault screen when a
# precondition is missing, which reads as a broken flow. Check what can be seen
# from here; README.md, "Seeker emulator", covers the rest.
if [[ "${PASSTHROUGH[*]}" == *seed-vault* || "${PASSTHROUGH[*]}" == *seeker* ]]; then
  [[ $IS_ANDROID -eq 1 ]] || die "Seed Vault flows run on an Android emulator; pass --device emulator-5554."
  [[ -n "${SALMON_SEED_VAULT_PIN:-}" ]] || die "Missing in .env.test: SALMON_SEED_VAULT_PIN (the Seed Vault and screen-lock PIN)."
  "${ADB[@]}" shell pm path com.solanamobile.seedvaultimpl 2>/dev/null | grep -q '^package:' \
    || die "the Seed Vault simulator is not installed on the device. See README.md, \"Seeker emulator\"."
  # The app accepts the simulator only when __DEV__ is true (src/seed-vault/bridge.ts).
  [[ $RELEASE -eq 0 ]] || die "a release build never offers the Seed Vault simulator; run these flows on the dev build."
  curl -s -m 10 -H 'expo-platform: android' -H 'accept: application/expo+json,application/json' "${METRO_URL%/status}" 2>/dev/null | grep -q 'dev=true' \
    || die "Metro serves a production bundle (started with --no-dev), and the app then hides Seed Vault.
    Restart it without --no-dev."
  ok "Seed Vault simulator installed, development bundle"
fi

# ------------------------------------------------------------ devnet ------
# Every flow that sends or views funds or NFTs does it on devnet. This keeps
# Wallet A funded (topped up from B) and holding the NFT fixture (a transfer
# moves it to B; the next run mints another), and stops the run, naming the
# faucet, when B runs low. The secrets reach it through the environment.
# Store captures (flows/store/) read staged data from store-assets' proxy and
# never touch devnet, so a run of only those skips it.
STORE=0 OTHER=0
for arg in "${PASSTHROUGH[@]}"; do
  case $arg in
    *flows/store/*) STORE=1 ;;
    *flows/*|*suites/*) OTHER=1 ;;
  esac
done
if [[ $STORE -eq 1 && $OTHER -eq 0 ]]; then
  ok "devnet fixtures skipped: store captures only"
else
  FIXTURE_OUT=$(node --no-deprecation "$SUITE_DIR/../../../scripts/devnet-fixtures.cjs" 2>&1) || die "$FIXTURE_OUT"
  ok "$FIXTURE_OUT"
fi

# ------------------------------------------------------------------- swap ----
# A backend that does not offer Swap leaves it out of the catalogue, and the
# Swap flow then fails on a selector. A local backend knows no country and
# refuses Swap until it is started with AVAILABILITY_COUNTRY_OVERRIDE.
# The smoke suite includes the Swap flow, so it needs such a backend whole.
SWAP=0
for arg in ${PASSTHROUGH[@]+"${PASSTHROUGH[@]}"}; do
  case "$arg" in
    *smoke/swap* | *suites/smoke* | *flows/smoke | *flows/smoke/ | *flows | *flows/) SWAP=1 ;;
  esac
done
if [[ $SWAP -eq 1 ]]; then
  SWAP_URL="$API_URL/local/v1/solana-mainnet/powerups/availability"
  # The backend answers per platform, and reads a missing header as iOS.
  AVAILABILITY=$(curl -s --max-time 10 -H "X-Salmon-Platform: $PLATFORM" "$SWAP_URL" 2>/dev/null || true)
  case "$AVAILABILITY" in
    *'"id":"swap","enabled":true'*) ok "backend offers Swap on $PLATFORM" ;;
    *'"id":"swap","enabled":false'*)
      die "this backend does not offer Swap on $PLATFORM, which the Swap flow needs.
    Start the local backend with AVAILABILITY_COUNTRY_OVERRIDE=AR."
      ;;
    *) die "could not read whether this backend offers Swap: $SWAP_URL" ;;
  esac
fi

# ----------------------------------------------------------------- faults ----
# A flow under flows/faults makes one backend request fail and asserts what the
# screen says. That needs the fault proxy between the app and the backend: with
# no proxy the request succeeds and the flow fails on its notice, reading like
# an app bug. Rules left by a run that died would fail every later flow, so
# they are cleared before the run and when it ends.
FAULT_PROXY_URL="${FAULT_PROXY_URL:-http://127.0.0.1:3101}"
clear_faults() { curl -s -o /dev/null -w '%{http_code}' --max-time 5 -X DELETE "$FAULT_PROXY_URL/__faults" 2>/dev/null || true; }
for arg in "${PASSTHROUGH[@]}"; do
  if [[ $arg == *flows/faults/* ]]; then
    [[ "$(clear_faults)" == "204" ]] || die "fault proxy not running at $FAULT_PROXY_URL.
    Start it (node scripts/e2e-fault-proxy.mjs) and start Metro with
    EXPO_PUBLIC_API_URL=$FAULT_PROXY_URL so the app talks to the backend through it."
    export MAESTRO_FAULT_PROXY_URL="$FAULT_PROXY_URL"
    trap 'clear_faults >/dev/null; rm -rf "$LOCK_DIR"' EXIT
    ok "fault proxy running, rules cleared"
    break
  fi
done

# ------------------------------------------------------------------- run -----
CMD=(maestro)
[[ -n "$DEVICE" ]] && CMD+=(--device "$DEVICE")
CMD+=(test "${PASSTHROUGH[@]}")

# A hung driver call once held a run for seven minutes before failing. The
# limit turns a hang into a named failure; raise it for a whole suite.
RUN_LIMIT="${SALMON_MAESTRO_TIMEOUT:-900}"
TIMEOUT_BIN="$(command -v timeout || command -v gtimeout || true)"
[[ -n "$TIMEOUT_BIN" ]] || warn "no timeout command (brew install coreutils): a hung run will not be stopped"

# Maestro 2 writes what `takeScreenshot` captures under its own run folder
# (~/.maestro/tests/<run>/<flow>/takeScreenshot/<path>), not under the cwd.
# Copy this run's captures to ./screenshots, where the flows say they go.
RUN_MARK="$(mktemp -t salmon-maestro-run)"
collect_screenshots() {
  find "$HOME/.maestro/tests" -type d -path '*/takeScreenshot/screenshots' -newer "$RUN_MARK" 2>/dev/null |
    while read -r dir; do cp -R "$dir/." "$SUITE_DIR/screenshots/"; done
  rm -f "$RUN_MARK"
}

printf '%s→ maestro test %s%s\n' "$DIM" "${PASSTHROUGH[*]}" "$OFF"
code=0
if [[ -n "$TIMEOUT_BIN" ]]; then
  "$TIMEOUT_BIN" "$RUN_LIMIT" "${CMD[@]}" || code=$?
else
  "${CMD[@]}" || code=$?
fi
collect_screenshots
[[ $code -eq 124 ]] && die "the run passed ${RUN_LIMIT}s and was stopped (SALMON_MAESTRO_TIMEOUT raises the limit)"
exit $code
