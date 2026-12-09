# Solana Foundation grant, Milestone 1: technical implementation report

This report covers the five deliverables of Milestone 1 ("Kit / Wallet Readiness") as they exist in this repository: what each one does, where it lives, which release first carried it, how to verify it, and its known limits. It is a ground-truth document: every statement can be checked against the code and the commands below.

Audience: Solana Foundation reviewers, dApp developers integrating with Salmon, and contributors.

## Summary

| Deliverable                         | Where it runs                       | Earliest tagged release that carries it                        | Detail                                                         |
| ----------------------------------- | ----------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------- |
| Solana Kit integration              | Extension and mobile app            | extension 0.11.2                                               | [`SOLANA_KIT_MIGRATION.md`](SOLANA_KIT_MIGRATION.md)           |
| Off-chain message signing (OCMS v1) | Extension                           | extension 0.11.2                                               | [`OFF_CHAIN_MESSAGE_SIGNING.md`](OFF_CHAIN_MESSAGE_SIGNING.md) |
| Seeker: Mobile Wallet Adapter       | Mobile app, Android                 | mobile 1.4.0                                                   | [Below](#seeker-mobile-wallet-adapter)                         |
| Seeker: Seed Vault                  | Mobile app, Android with Seed Vault | mobile 1.4.0                                                   | [Below](#seed-vault)                                           |
| v1 transactions                     | Extension                           | extension 0.14.0 (dApps, Devnet sends), 0.15.0 (Mainnet sends) | [Below](#v1-transactions)                                      |
| Durable nonce warning               | Extension and mobile app            | extension 0.18.0, mobile 1.4.0                                 | [Below](#durable-nonce-warning)                                |

Extension releases are tagged `extension/v<version>` and published as [GitHub releases](https://github.com/Salmon-HQ/salmon-wallet-frontend/releases). User-visible changes per release are in [`CHANGELOG.md`](../CHANGELOG.md). The code is open source under Apache-2.0.

Public announcements:

- Solana Kit migration: <https://x.com/salmonwallet/status/2088035108230246610>
- Off-chain message signing, with a video of the flow: <https://x.com/salmonwallet/status/2086803241094754650>

## Seeker: Mobile Wallet Adapter

On Android, a dApp reaches a wallet through Mobile Wallet Adapter (MWA): it asks the system for a Solana wallet, the user picks one, and that wallet approves and signs. Salmon answers that call, so it works with dApps on the Solana Seeker and on any Android phone.

### What a dApp can ask

| MWA request                                    | What Salmon does                                                                                                                                        |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `authorize`                                    | Shows the dApp's name, icon and address, the network it asks for and the account it will see. On approval returns the address and a fresh `auth_token`. |
| `authorize` with a Sign-In With Solana payload | Builds the sign-in message itself, bound to the dApp's origin, and returns it signed together with the authorization.                                   |
| `reauthorize`, `deauthorize`                   | Checks the token against the trusted-apps list; a disconnect removes the dApp from it.                                                                  |
| `sign_messages`                                | Signs each payload after the transaction-lookalike guard: bytes that decode as a transaction are refused.                                               |
| `sign_transactions`                            | Previews what the transactions do, signs only what was previewed, and returns them with every other signature untouched.                                |
| `sign_and_send_transactions`                   | Same preview and signature, then sends through Salmon's own RPC connection and returns the signatures.                                                  |

Salmon advertises up to 10 transactions and 10 messages per request, and transaction versions `legacy` and `0`.

### How it is built

- **One approval path for both apps.** `packages/shared/src/utils/mwa-sign.ts` composes MWA signing from the same `approveSolana*` functions the extension uses. Nothing in the MWA code touches a key directly, so the extension's rules (sign only what was shown, refuse transaction lookalikes, sign-in bound to the requesting origin) hold on mobile without a second implementation.
- **Checks before the user is asked anything.** `mwaPrecheck` (`packages/shared/src/utils/mwa.ts`) requires a network Salmon is on, a declared identity, an account that can sign, a live authorization and a payload count within what Salmon advertised.
- **Authorization is tied to trust.** A request is authorized only while the user keeps trusting the dApp, for the account it was shown, with the token it was given. Revoking the trusted app, switching account or presenting another token all fail (`isMwaAuthorizationValid`).
- **Identity verification.** The dApp's claimed website is checked against the calling Android package. A dApp whose identity cannot be verified is shown as "Unverified app claiming to be" its site, and each of its requests needs Hold to Approve. Nothing can be approved while the check runs.
- **Connections that do not dead-end.** A dApp asking for the other supported network (Mainnet or Devnet) gets an offer to switch and then the usual connect approval. A dApp that reaches Salmon before any wallet exists is told so, with a button that opens Salmon to create or import one. An unsupported network is refused with an explanation.
- **Locked wallet.** A request that arrives while Salmon is locked asks for the password or biometrics first.

The native side is Solana Mobile's `@solana-mobile/mobile-wallet-adapter-walletlib` 1.4.5, which bundles the Android `mobile-wallet-adapter-walletlib` 2.0.2 (MWA 2.0). The app's Android entry point for dApp requests is a dedicated activity whose React root is `apps/mobile/src/mwa/MwaRoot.tsx`.

### Limits

- Android only. iOS has no Mobile Wallet Adapter.
- Transaction version `1` is not advertised over MWA. The shared decoding and signing code reads v1; advertising it and testing it on a device is planned work.
- The OCMS envelope is not offered over MWA, because the protocol defines no method for it (see [`OFF_CHAIN_MESSAGE_SIGNING.md`](OFF_CHAIN_MESSAGE_SIGNING.md#mobile)).
- The React Native wallet library lets a wallet answer only "declined", "too many payloads", "invalid signatures" or "authorization not valid". An unsupported network therefore reaches the dApp as "declined"; the user is told the real reason on Salmon's screen.

## Seed Vault

Every Solana Seeker ships with Seed Vault: the phone keeps the recovery phrase inside secure hardware, and apps never see it. An app asks Seed Vault to sign, and Seed Vault asks the user to confirm with a fingerprint or PIN on a screen the app cannot draw over.

A Seeker owner adds their existing Seed Vault wallet to Salmon without typing or revealing a recovery phrase. Salmon keeps doing what it does (preview what a transaction will do, warn, refuse what is unsafe), and every signature is produced by Seed Vault.

### How it is built

- **The key never enters Salmon.** A Seed Vault account is a signer (`createSeedVaultSigner`, `packages/shared/src/blockchain/solana/seed-vault-signer.ts`) that holds an address, Seed Vault's access token for the seed and a derivation path. Each signature is requested from Seed Vault. Because it has the same shape as every other account's signer, sends, swaps, NFT transfers and dApp requests work with a Seed Vault account without their own code path.
- **Every signature is checked.** A signature that is not 64 bytes, or that does not verify against the account's address over exactly the bytes that were sent, is rejected. A stored address that is not the key Seed Vault used is caught there.
- **Batches.** Seed Vault guarantees at least three signatures per confirmation. A larger batch is split, so the user may confirm more than once; every payload is signed exactly once, in order.
- **One file talks to the native module.** `apps/mobile/src/seed-vault/bridge.ts` wraps Solana Mobile's `@solana-mobile/seed-vault-lib` 0.4.1: is Seed Vault here, authorize a seed, list its accounts, sign.
- **Standard permission only.** The build declares `com.solanamobile.seedvault.ACCESS_SEED_VAULT`, which a third-party wallet requests at runtime, and strips the privileged permission from the merged manifest (`apps/mobile/plugins/withSeedVault.js`).
- **Only where it exists.** "Use Seed Vault" appears only on a device that reports Seed Vault. Elsewhere a Seed Vault account can be read but every signature fails as unavailable.

### Limits

- Solana accounts only, on devices with Seed Vault.
- Salmon cannot export or back up a Seed Vault account's key: it never has it. Recovery is Seed Vault's own.

## v1 transactions

Transaction version `1` (SIMD-0385) raises the size limit from 1232 to 4096 bytes and moves the compute budget and the priority fee into the message header.

- **From dApps.** The extension decodes, previews, signs and sends v1 transactions a dApp hands it, and advertises `supportedTransactionVersions: ['legacy', 0, 1]` on `solana:signTransaction` and `solana:signAndSendTransaction` (`apps/extension/src/wallet-standard/wallet.ts`). Legacy, v0 and v1 messages decode through one codec.
- **Size is checked before the key is used.** A message that could not fit on the wire once its signature slots are added (1232 bytes for legacy and v0, 4096 for v1) is refused at decode time (`buildTransactionFromEncodedMessage`, `packages/shared/src/utils/dapp-approval.ts`). A version the wallet cannot decode is reported as unsupported, not as malformed.
- **Co-signers are preserved.** Signing a v1 transaction fills Salmon's signature slot and leaves every other signature byte for byte. A transaction whose bytes differ from the approved message is not sent.
- **Resource settings come from the header.** For a v1 message the preview reads the compute limit and priority fee from the message's own configuration. ComputeBudget instructions are no-ops in v1, so reading them would report the wrong numbers.
- **The wallet's own sends.** Send builds a v1 transaction on Mainnet and Devnet (`SOLANA_TRANSACTION_VERSION`, `packages/shared/src/blockchain/solana/networks.ts`). The priority fee is expressed as v1 wants it: one total figure in lamports for the whole transaction.
- **Message signing.** The transaction-lookalike guard recognises v1 messages, so v1 transaction bytes cannot be passed off as a plain message.

### Limits

- Transactions the backend API builds for the wallet (swap, NFT transfer and burn, Powerups) are v0. The wallet decodes and signs them the same way.
- v1 over Mobile Wallet Adapter is not advertised (see above).

## Durable nonce warning

A transaction that uses a durable nonce never expires. Whoever holds the user's signature can submit it later, at a time they choose. On a dApp request that is the single most important thing the approval screen can say.

- **Detection.** The network recognises a durable-nonce transaction by its first instruction: System `AdvanceNonceAccount`. The wallet checks exactly that, on legacy, v0 and v1 messages (`opensWithAdvanceNonce`, `packages/shared/src/blockchain/solana/transaction-request-checks.ts`).
- **It comes first.** The check runs before any simulation, and a batch is flagged when any of its transactions uses a durable nonce.
- **What the user sees.** The screen says: "This signature never expires, so the site can submit the transaction later, at a time it chooses." A plain click cannot approve it: the button becomes Hold to Approve.
- **Both apps.** The detection and the approval rule live in shared code (`previewSolanaApprovalEffects`, `dappTransactionGate`), so the extension and the mobile app, including requests that arrive over Mobile Wallet Adapter, behave the same.

The same Hold to Approve rule covers every dApp transaction the wallet cannot fully preview: one that runs a program other than System, Compute Budget, SPL Token, Token-2022, Associated Token or Memo, a batch, a transaction that would fail, a delegation, or a preview that could not run.

Salmon itself does not create durable-nonce transactions.

## Verifying

Unit and component tests, from the repo root:

```bash
pnpm --filter @salmon/shared test    # approval layer, MWA signing, Seed Vault signer, v1, durable nonce
pnpm --filter @salmon/ui test        # approval screens
pnpm --filter @salmon/mobile test    # MWA session and request screens, Seed Vault bridge
pnpm --filter @salmon/extension test # Wallet Standard features, injected provider
```

Where each deliverable is tested:

| Deliverable           | Tests                                                                                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile Wallet Adapter | `packages/shared/src/utils/mwa.test.ts`, `mwa-sign.test.ts`; `apps/mobile/src/mwa/*.test.ts(x)`                                                                                                             |
| Seed Vault            | `packages/shared/src/blockchain/solana/seed-vault-signer.test.ts`; `apps/mobile/src/seed-vault/bridge.test.ts`                                                                                              |
| v1 transactions       | `packages/shared/src/utils/dapp-approval.test.ts` ("version 1 transactions"); `packages/shared/src/blockchain/solana/solana-transfer.test.ts`; `apps/extension/src/wallet-standard/wallet-standard.test.ts` |
| Durable nonce warning | `packages/shared/src/blockchain/solana/transaction-request-checks.test.ts`; `packages/shared/src/utils/dapp-approval.test.ts`                                                                               |

Tests against a live cluster (`*.live.test.ts`, `*.devnet.test.ts`) send a real v1 transaction larger than 1232 bytes through the approval path and read it back from the cluster as version `1`.

End-to-end flows on an Android emulator with Solana Mobile's Seed Vault simulator are in `apps/mobile/.maestro/flows/actions/seed-vault/` (add a Seed Vault wallet, onboard with Seed Vault, send from it, connect and sign from a dApp). The setup is in `apps/mobile/.maestro/README.md`.

The Solana dApp Store build is the `dapp-store` profile in `apps/mobile/eas.json` (`pnpm --filter @salmon/mobile build:dapp-store`).
