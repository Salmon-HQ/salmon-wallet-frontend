# Salmon Wallet

![React 19](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![React Native 0.83.6](https://img.shields.io/badge/React%20Native-0.83.6-61dafb?logo=react&logoColor=white)
![Node.js 24](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white)
![Solana Web3.js 1.98](https://img.shields.io/badge/@solana%2Fweb3.js-1.98-9945FF?logo=solana&logoColor=white)
![Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)

<img width="160" alt="logo-salmon" src="https://github.com/salmonw/salmon-wallet-v2/assets/35810074/ac99529f-aff7-47c6-b443-4a58b41a998d">

**Open Wallet Infrastructure**

Salmon Wallet is an open-source, self-custodial, community-owned wallet built for Solana and the next generation of open financial networks.

Unlike closed wallet platforms, Salmon is designed around transparency, verifiability, and ecosystem alignment. The goal is simple: provide open wallet infrastructure that users, developers, and communities can trust, inspect, and help shape.

> Open source. Self-custody. Community owned.

---

## Why Salmon?

Wallets are one of the most important pieces of crypto infrastructure.

They control:

- Access to applications
- Transaction signing
- Asset management
- Ecosystem discovery
- Default integrations
- User distribution

Most wallet ecosystems remain controlled by private organizations with closed roadmaps and opaque incentives.

Salmon takes a different approach:

- Open-source by default
- Self-custodial architecture
- Community-owned governance
- Verifiable security model
- Ecosystem-neutral integrations
- Built in public

We believe open ecosystems deserve open wallet infrastructure.

---

## Current Platforms

Salmon currently ships as:

- Browser extension (Chrome side panel; Firefox build available)
- Android app
- iOS app

The web wallet was retired on 2026-09-02; the extension is the only browser surface.

The project launched in 2022 and continues to evolve with a focus on reliability, security, and ecosystem interoperability.

---

## What Is In This Repo

```text
apps/
├── extension/
└── mobile/

packages/
├── shared/
├── ui/
└── assets/

docs/
└── ARCHITECTURE.md

scripts/
└── check-dom-parity.mjs
```

### Applications

| Package          | Description                                    |
| ---------------- | ---------------------------------------------- |
| `apps/extension` | Browser extension built with WXT and React     |
| `apps/mobile`    | Mobile wallet built with Expo and React Native |

### Shared Packages

| Package           | Description                                                                                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared` | Everything that does not draw: API services, blockchain logic, screen-flow hooks and contexts, cross-platform component contracts, storage, crypto, design tokens, motion constants, EN/ES locales |
| `packages/ui`     | The extension's React DOM kit — every component is the twin of one in `apps/mobile`, on the same shared contract                                                                                   |
| `packages/assets` | Shared fonts and image assets                                                                                                                                                                      |

### One app, two renderings

Every screen and kit component exists twice — once in React Native, once on the DOM — on one `*PropsBase` contract in `packages/shared/src/types/ui`. The logic behind a screen lives once in `packages/shared`; each platform is a thin provider plus rendering. `scripts/check-dom-parity.mjs` enforces this in CI (live-mode tokens only, one twin per component and per route, one contract per pair, a duplication ceiling that only goes down). See `docs/ARCHITECTURE.md`.

---

## Tech Stack

|               | Extension                                      | Mobile                           |
| ------------- | ---------------------------------------------- | -------------------------------- |
| **Language**  | TypeScript ~5.9                                | TypeScript ~5.9                  |
| **UI**        | React 19                                       | React 19 / React Native 0.83     |
| **Framework** | WXT 0.21 (MV3 side panel + popup)              | Expo SDK 55                      |
| **Routing**   | page state inside the side panel               | expo-router 55                   |
| **Styling**   | Emotion + `useSemantic()` on the shared tokens | `StyleSheet` + the shared tokens |
| **Testing**   | Vitest + Playwright                            | Jest                             |

Light and dark come from one `createSemantic(mode)` in `packages/shared/src/theme`; the DOM also gets them as CSS variables (`--sw-<group>-<token>`).

**Monorepo tooling:** pnpm Workspaces · Turborepo · ESLint 9

---

## Requirements

- Node.js `^24.15.0` (pinned in `.nvmrc`)
- pnpm `10.x`

This repository uses `workspace:*` dependencies and requires pnpm.

```bash
corepack enable
corepack prepare pnpm@10.34.5 --activate
pnpm install
```

---

## Quick Start

Run all development targets:

```bash
pnpm dev
```

Or run a specific application:

```bash
pnpm extension:dev   # WXT dev build → apps/extension/dist/chrome-mv3-dev
pnpm mobile:start
```

Load the extension in Chrome from `chrome://extensions` → _Load unpacked_ → `apps/extension/dist/chrome-mv3-dev`. The dev build reads `apps/extension/.env` (local backend by default); `pnpm extension:build` bakes `.env.production` and talks to production — check which one you loaded before debugging data.

### Local backend

The API lives in the sibling repo `../salmon-wallet-backend` and runs in Docker on `127.0.0.1:3001`. Both apps' `.env` point there out of the box (`*_SALMON_ENV=local`, `*_API_HOST=127.0.0.1`, `*_API_PORT=3001`).

Mobile native targets:

```bash
pnpm mobile:ios
pnpm mobile:android
```

---

## Environment Setup

Each application includes example environment files:

```text
apps/extension/.env.example
apps/mobile/.env.example
apps/mobile/.env.local.example
```

Copy the relevant file before running locally:

```bash
cp apps/extension/.env.example apps/extension/.env
cp apps/mobile/.env.example apps/mobile/.env
```

Local defaults use `local` environment settings. API URLs can be overridden using the variables documented in each `.env.example`.

---

## Common Commands

```bash
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm test:coverage
```

### Extension

```bash
pnpm extension:build
pnpm extension:build:staging
pnpm extension:build:prod
pnpm extension:build:firefox
pnpm extension:zip:firefox
```

### Mobile

```bash
pnpm mobile -- test
pnpm mobile -- lint
pnpm mobile -- typecheck
```

### Checks CI runs on every PR

```bash
pnpm format:check                       # Prettier
pnpm turbo run typecheck lint test:coverage   # every package, zero lint warnings, coverage floor
pnpm --filter @salmon/extension build   # extension bundles with wxt
pnpm check:i18n                         # EN/ES keys in sync, no orphans
pnpm check:parity                       # the extension is the mobile app on the DOM (see docs/ARCHITECTURE.md)
pnpm check:dead-code                    # no unused export or file, every import declared where it is used (knip)
pnpm check:cycles                       # no import cycle at run time (madge)
pnpm check:audit                        # no high or critical advisory in the lockfile
pnpm check:single-kit                   # one version of @solana/kit and of each @solana-program client in the lockfile
pnpm check:architecture                 # backend calls only under shared/api, fetch and axios only under shared/api and shared/blockchain
pnpm check:contracts                    # each Powerup's contract matches the backend routes, node reads and parties its code reaches
pnpm generate:contracts                 # rebuild docs/features/ from the contracts (never edit those pages by hand)
pnpm check:manifest                     # extension permissions match the reviewed baseline (after an extension build)
pnpm check:no-secrets                   # nothing that looks like a seed phrase or a keypair in tracked files
pnpm check:hidden-unicode               # no zero-width, bidirectional or tag character in tracked files
pnpm check:powerups-bundle apps/extension/dist/chrome-mv3   # a Powerups-off build carries no Powerup (after a build with VITE_POWERUPS=off)
pnpm check:fingerprint                  # mobile native surface unchanged since the last binary, or expo.version bumped
```

---

## Browser Extension Source Build

For reproducible extension build notes, see:

```text
SOURCE_BUILD_INSTRUCTIONS.md
```

Firefox build:

```bash
pnpm --filter @salmon/extension build:firefox
```

Output:

```text
apps/extension/dist/firefox-mv2/
```

---

## Testing

Unit and integration tests live with the package or application that owns the behavior:

- Shared wallet logic → `packages/shared`
- Shared UI → `packages/ui`
- Extension-specific functionality → `apps/extension`
- Mobile-specific functionality → `apps/mobile`

Run all available tests:

```bash
pnpm test
```

E2E suites are application-owned:

```text
apps/extension/.playwright
apps/mobile/.maestro
```

Read the suite-local `README.md` and `AGENTS.md` before extending or running E2E tests.

---

## Architecture Principles

The repository follows a simple ownership model:

- Anything that does not draw — logic, contracts, tokens — belongs in `packages/shared`
- DOM components belong in `packages/ui`, each the twin of a mobile component on a shared contract
- React Native code belongs in `apps/mobile`
- Browser-extension runtime code belongs in `apps/extension`

Before moving code across package boundaries, read:

```text
docs/ARCHITECTURE.md
```

Analytics are pseudonymous and opt-in; the event catalog and privacy posture are documented in [`docs/ANALYTICS.md`](docs/ANALYTICS.md).

### Solana integration reports

How the wallet's Solana features are built, and how to verify each one:

- [`docs/SOLANA_KIT_MIGRATION.md`](docs/SOLANA_KIT_MIGRATION.md): the Solana stack on `@solana/kit`. [Announcement on X](https://x.com/salmonwallet/status/2088035108230246610).
- [`docs/OFF_CHAIN_MESSAGE_SIGNING.md`](docs/OFF_CHAIN_MESSAGE_SIGNING.md): off-chain message signing (OCMS v1) and the transaction-lookalike guard. [Video and thread on X](https://x.com/salmonwallet/status/2086803241094754650).
- [`docs/SOLANA_FOUNDATION_MILESTONE_1.md`](docs/SOLANA_FOUNDATION_MILESTONE_1.md): Mobile Wallet Adapter and Seed Vault on the Solana Seeker, v1 transactions, and the durable nonce warning.

---

## Contributing

We welcome contributors who care about:

- Self-custody
- Open-source infrastructure
- Privacy
- Wallet interoperability
- Solana ecosystem growth

Before opening a PR:

```bash
pnpm format:check
pnpm turbo run typecheck lint test:coverage
pnpm check:i18n
pnpm check:parity
pnpm check:dead-code
pnpm check:cycles
pnpm check:single-kit
pnpm check:architecture
pnpm check:contracts
```

For user-facing copy, update both English and Spanish translations in:

```text
packages/shared/src/locales
```

---

## Security

Never commit:

- Private keys
- Seed phrases
- Secrets
- Production credentials
- Local `.env` files

If you discover a vulnerability, please use responsible disclosure practices and avoid publishing sensitive exploit details publicly.

---

## Vision

Salmon is building more than a wallet.

We're building open wallet infrastructure for users, builders, contributors, and communities that believe crypto should remain open, transparent, and self-sovereign.

Open ecosystems deserve open wallet infrastructure. 🚀

---

## License

Salmon Wallet is released under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). See [LICENSE](LICENSE).
