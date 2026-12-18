# Off-chain message signing (OCMS)

This document describes Salmon Wallet's implementation of OCMS v1 (Off-Chain Message Signing) for Solana, and the defensive hardening applied to the legacy `signMessage` path. It is a ground-truth document: it states what is implemented and wired into the running apps, and does not promise coverage that does not exist.

Audience: open-source contributors working on this codebase, dApp developers integrating with Salmon, and reviewers evaluating it as a security feature.

## Status at a glance

| Layer                                                                                              | Status                                                                    |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| OCMS v1 build/sign/verify/parse primitive (`packages/shared`)                                      | Implemented                                                               |
| Approval-layer functions for `solana:signOffchainMessage` (`packages/shared`)                      | Implemented                                                               |
| Approval UI for OCMS messages (`packages/ui`)                                                      | Implemented                                                               |
| Required-signatory guard on OCMS signing (`packages/shared`)                                       | Implemented                                                               |
| `solana:signOffchainMessage` Wallet Standard feature + injected-provider wiring (`apps/extension`) | Implemented                                                               |
| Native `solana:signIn` (SIWS)                                                                      | Implemented, extension and mobile                                         |
| Transaction-lookalike guard on plain `signMessage`                                                 | Implemented, extension and mobile                                         |
| OCMS envelope on mobile (Mobile Wallet Adapter)                                                    | Not offered: the protocol has no method for it. See [Mobile](#mobile)     |
| Solana stack                                                                                       | `@solana/kit` 8. See [`SOLANA_KIT_MIGRATION.md`](SOLANA_KIT_MIGRATION.md) |

## What OCMS is

OCMS v1 is a wire format for signing arbitrary off-chain messages with a Solana keypair, such that the resulting signature cannot be confused with a transaction signature. It is specified in [SRFC 38](https://github.com/solana-foundation/SRFCs/discussions/3) and implemented by Anza's official `@solana/offchain-messages` package, which Salmon depends on directly (`@solana/offchain-messages` in `packages/shared/package.json`) rather than re-implementing the encoding.

Every OCMS v1 buffer is prefixed with a fixed 16-byte signing domain: the byte `0xff` followed by the 15-byte ASCII string `"solana offchain"`. A real Solana transaction message cannot begin with those bytes. A versioned message's first byte is the high bit plus the version number (`0x80` for v0, `0x81` for v1), so `0xff` would name a version that does not exist; a legacy message's first byte is the required-signer count, which no real transaction sets to `255`. This is what makes an off-chain message signature structurally impossible to replay as a transaction signature: the bytes it was computed over do not parse as a transaction message in the first place, and vice versa.

The same domain separation is exposed at the Wallet Standard level as the `solana:signOffchainMessage` feature ([anza-xyz/wallet-standard PR #92](https://github.com/anza-xyz/wallet-standard)), alongside a related feature, `solana:signIn` ([PR #93](https://github.com/anza-xyz/wallet-standard)) for Sign-In With Solana (SIWS). Salmon implements both natively.

## The problem it solves

Wallets historically expose a generic `signMessage(bytes)` call with no structural constraint on what `bytes` may contain. A dApp can hand the wallet bytes that are actually a serialized, unsigned Solana transaction message and ask the wallet to sign them as if they were an arbitrary message (for example a login challenge). If the wallet signs blindly, the resulting `ed25519` signature is, bit for bit, a valid signature over that transaction message. The dApp (or anyone who intercepts the signature) can then attach it to the transaction and submit it on-chain, moving funds or invoking instructions the user never knowingly approved as a transaction. The user only ever saw a "sign this message" prompt, typically rendered as opaque bytes or a hex dump, with no fee, instruction, or recipient information to raise suspicion.

This is the "transaction-lookalike" or blind-signing attack. It exists because plain `signMessage` provides no way to distinguish "this dApp wants me to sign an arbitrary message" from "this dApp wants me to sign a transaction, but is asking through the message endpoint to bypass the transaction-approval UI." OCMS's domain-separated buffer removes this ambiguity for any signer that adopts it: an OCMS signature can never be reinterpreted as a transaction signature, so there is nothing to disguise.

## How Salmon implements it

### OCMS v1 primitive: `packages/shared/src/blockchain/solana/offchain-message.ts`

| Export                                             | Responsibility                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `buildOffchainMessageV1(content, signers)`         | Builds the domain-separated signing buffer for UTF-8 message `content` and the given `Address[]` signers, via Anza's `compileOffchainMessageV1Envelope`. Rejects non-UTF-8 content (OCMS v1 only supports UTF-8 message content).                                                                                                                                                         |
| `signOffchainMessage(account, content, signers)`   | Calls `buildOffchainMessageV1`, then signs the resulting buffer with the account's signer. Returns `{ signature, buffer }`. **Refuses to sign (throws) when `account` is not among `signers`**, so the wallet never produces a signature over an OCMS message whose required-signatory list omits the actual signer. The `requiredSigners` list is dApp-supplied and therefore untrusted. |
| `verifyOffchainMessage(buffer, signature, signer)` | Verifies an `ed25519` signature over a buffer produced by `buildOffchainMessageV1`, via kit's `verifySignature`. The `signature` argument is untrusted, so it is narrowed with `isSignatureBytes` first: a wrong-length signature is simply an invalid one and reports `false` rather than throwing.                                                                                      |
| `parseOffchainMessageV1(buffer)`                   | Decodes a signing buffer back into its structured `OffchainMessageV1` (version, required signatories, content) via Anza's `getOffchainMessageV1Decoder`. Throws on a malformed buffer (wrong domain, wrong version, unsorted or duplicate signatories).                                                                                                                                   |

Signing and verification intentionally use `@solana/kit`'s `signBytes` / `verifySignature`, rather than the package's own `signOffchainMessageEnvelope` / `verifyOffchainMessageEnvelope` helpers. Those helpers require a complete `CryptoKeyPair`, while the account deliberately carries only a signer whose private key is non-extractable, which is all `signBytes` needs. The domain-separated encoding (`compileOffchainMessageV1Envelope` / `getOffchainMessageV1Decoder`) still comes from the official package; only the signing and verification primitive is swapped.

### Approval layer: `packages/shared/src/utils/dapp-approval.ts`

| Export                                                                     | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `approveSolanaSignOffchainMessage(account, data, requiredSigners, origin)` | Approves a `solana:signOffchainMessage` request. Builds and signs the OCMS buffer via `signOffchainMessage`, and returns a payload that is field-name-compatible with the Wallet Standard PR #92 output shape (`signedOffchainMessage`, `signature`, `signatureType`), except `signedOffchainMessage` and `signature` are bs58-encoded strings rather than raw `Uint8Array`, because every payload in this module crosses the extension bridge as JSON. `signatureType` is always `'ed25519'`. |
| `parseOffchainMessageForApproval(data, requiredSigners)`                   | Rebuilds the OCMS buffer from the raw request and decodes it for the approval screen, so the UI previews exactly the bytes that will be signed rather than a separately derived decode that could drift from it. Throws if `data` is not valid UTF-8 or `requiredSigners` are not well-formed base58 addresses.                                                                                                                                                                                |
| `isTransactionLookalike(bytes)`                                            | Returns `true` if `bytes` decode as a compiled Solana transaction message (legacy, v0 or v1). Used to detect the blind-signing attack on the plain `signMessage` path, where OCMS's domain separation does not apply.                                                                                                                                                                                                                                                                          |
| `TransactionLookalikeMessageError`                                         | Thrown by `approveSolanaSignMessage` when `isTransactionLookalike` returns `true` for the requested bytes. Its message tells the caller to use `signTransaction` or `solana:signOffchainMessage` instead.                                                                                                                                                                                                                                                                                      |
| `approveSolanaSignMessage(account, data, origin)`                          | Calls `isTransactionLookalike(data)` first and throws `TransactionLookalikeMessageError` instead of signing if the bytes deserialize as a transaction.                                                                                                                                                                                                                                                                                                                                         |

Coverage lives in `packages/shared/src/utils/dapp-approval.test.ts`. `isTransactionLookalike` is tested against real legacy, v0 and v1 messages, truncated messages, plain UTF-8 text, and an empty buffer, and the classification corpus pins every answer, including that a version this build cannot decode is still refused when the bytes are not valid UTF-8, while non-ASCII text (which also starts with a high byte) stays signable. `approveSolanaSignMessage` is tested for the normal-signing case and for rejecting v0 and v1 transaction bytes. `approveSolanaSignOffchainMessage` is tested for producing a signature that `verifyOffchainMessage` accepts.

### Request and payload types: `packages/shared/src/types/dapp-approval.ts`

- `DAppSignOffchainMessageRequest`: `{ id, method: 'signOffchain', params: { data?: number[], requiredSigners?: string[] } }`, part of the `DAppApprovalRequest` union. `requiredSigners` are base58 addresses, matching how every other identifier in this module crosses the bridge boundary.
- `DAppSignOffchainMessageApprovalPayload`: `{ signedOffchainMessage: string, signature: string, signatureType: 'ed25519' }`, the return type of `approveSolanaSignOffchainMessage`.

### Approval UI: `packages/ui/src/components/DAppSignMessageApprovalView/DAppSignMessageApprovalView.tsx`

A single component handles both the plain `sign` request and the OCMS `signOffchain` request. The mode is inferred from whether the `requiredSigners` prop is set.

- **OCMS mode** (`requiredSigners` present): calls `parseOffchainMessageForApproval(data, requiredSigners)` and renders the decoded `content` plus the list of required signer addresses. The card label reads "Off-chain message (OCMS)". If parsing fails, it falls back to the raw message box.
- **Plain mode** (`requiredSigners` absent): calls `isTransactionLookalike` on the raw bytes. If it returns `true`, the component renders a red "Signing blocked" banner explaining that the app is trying to get a transaction signed as a plain message, and disables the Sign button. Otherwise it renders the decoded message text for signing. Sign-in text is not recognized on this path: sign-in is the dedicated `solana:signIn` route.

Component behavior for both modes is covered by `packages/ui/src/components/DAppSignMessageApprovalView/DAppSignMessageApprovalView.test.tsx`.

## Browser extension

- **`solana:signOffchainMessage` and `solana:signIn` are exposed through the injected provider and registered as Wallet Standard features.** The injected provider (`apps/extension/src/lib/solana-provider.ts`) implements `signOffchainMessage` and `signIn` alongside `connect`, `signMessage`, and the transaction methods. `apps/extension/src/wallet-standard/wallet.ts` registers the `solana:signOffchainMessage` (v1) and `solana:signIn` (v1.1.0, including PR #93's `useOffchainMessage` input and `signedMessageFormat` output) features, so any Wallet Standard dApp can discover and invoke them.
- **Approval routing handles both methods.** The message-approval page (`DAppSignMessageApprovalPage.tsx`) listens for `'sign'` and `'signOffchain'`, switching the shared view into OCMS mode when `requiredSigners` is present. A dedicated sign-in route (`apps/extension/src/pages/dapp/DAppSignInApprovalPage.tsx`) handles `'signIn'`, previewing the exact SIWS message the wallet builds from the real requesting origin.
- **The transaction-lookalike warning renders before the user acts.** The message-approval page passes the raw `data` into `DAppSignMessageApprovalView`, so the red "Signing blocked" banner and the disabled Sign button appear on screen, in addition to the hard refusal that `approveSolanaSignMessage` throws.

## Mobile

On Android the app answers dApps through Mobile Wallet Adapter (see [`SOLANA_FOUNDATION_MILESTONE_1.md`](SOLANA_FOUNDATION_MILESTONE_1.md#seeker-mobile-wallet-adapter)). That protocol defines `sign_messages` for raw bytes and Sign-In With Solana inside `authorize`; it defines no method that carries an OCMS request. So on mobile:

- `sign_messages` goes through `approveSolanaSignMessage` (`packages/shared/src/utils/mwa-sign.ts`), which means the transaction-lookalike guard applies exactly as in the extension.
- Sign-In With Solana goes through `approveSolanaSignIn`, bound to the requesting dApp's origin.
- The OCMS envelope (`solana:signOffchainMessage`) is not offered. It becomes available on mobile when Mobile Wallet Adapter defines a method for it.

## Testing

### Unit tests

The crypto primitives, the transaction-lookalike guard, and both approval-view modes are covered by unit tests (Vitest). Run them per package:

```
pnpm --filter @salmon/shared test    # OCMS/SIWS primitives, approval layer, guards
pnpm --filter @salmon/ui test        # approval-view components
```

Key files: `packages/shared/src/blockchain/solana/offchain-message.test.ts`, `sign-in.test.ts`, `packages/shared/src/utils/dapp-approval.test.ts`, and `packages/ui/src/components/DAppSignMessageApprovalView/DAppSignMessageApprovalView.test.tsx` / `DAppSignInApprovalView.test.tsx`.

### Manual end-to-end

The repo ships a self-contained dApp harness that drives the full flow (connect, `signMessage` with plain text and with a transaction-lookalike, `signOffchainMessage`, and `signIn` including a domain-mismatch case) against a real running wallet. Signing is local `ed25519`, so no backend is required for the signing itself; you only need an onboarded, unlocked wallet.

Production dApps discover the wallet as a Wallet Standard wallet named "Salmon" (via `getWallets()`). The harness calls the injected provider directly, which is the simplest way to exercise every method by hand. It lives at `apps/extension/.playwright/scripts/test-dapp.html` and is a development tool, not part of the shipped wallet.

The extension injects `window.salmon` into pages it matches (`https://*`, `http://localhost`, `http://127.0.0.1`, **not** `file://`), so the harness is a standalone page served over `localhost`.

1. `pnpm --filter @salmon/extension build`.
2. `chrome://extensions` → enable Developer mode → **Load unpacked** → `apps/extension/dist/chrome-mv3`.
3. Open the extension and onboard or unlock a wallet.
4. Serve the harness over http and open it, for example `cd apps/extension/.playwright/scripts && python3 -m http.server 8080`, then visit `http://localhost:8080/test-dapp.html`.

Each approval opens in a dedicated popup window that closes automatically after you approve or reject. With another Solana wallet installed, the harness targets `window.salmon` specifically, so connect always opens Salmon.

### What to expect

| Action                            | Expected result                                                                                                      |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Connect                           | Returns the active account address                                                                                   |
| `signMessage` (text)              | Returns a 64-byte `ed25519` signature                                                                                |
| `signMessage` (transaction bytes) | Blocked: red "Signing blocked" banner, Sign disabled; only Reject is possible                                        |
| `signOffchainMessage`             | Returns a signed buffer whose first 16 bytes are the OCMS domain (`ff 73 6f 6c 61 6e 61 20 6f 66 66 63 68 61 69 6e`) |
| `signIn` (real origin)            | Returns the signed SIWS message and account; with the OCMS toggle, `signedMessageFormat.kind === 'offchainMessage'`  |
| `signIn` (mismatched domain)      | Refused: domain-mismatch banner, approval disabled                                                                   |

## Benefits

- **Users** cannot be tricked into producing a transaction signature by approving what looks like an innocuous message. This applies to the OCMS path by construction (domain separation), and to the plain `signMessage` path by the `isTransactionLookalike` guard, which refuses to sign outright rather than warning after the fact.
- **dApps** gain a standardized off-chain signing primitive built on Anza's official codec, rather than each wallet inventing its own message format. A signature produced this way is verifiable by any party that implements the same OCMS v1 decoder.
- **Ecosystem**: Salmon's `solana:signOffchainMessage` support is interoperable with any dApp or wallet adapter written against the Wallet Standard feature (PR #92), without wallet-specific integration code.

## Backward compatibility

- The plain `signMessage` request (`method: 'sign'`) stays. The OCMS specification itself keeps `signMessage` as a distinct, still-valid capability: OCMS is additive, not a replacement. Salmon's only restriction on that path is refusing transaction-lookalike bytes.
- Sign-in is the native `solana:signIn` feature (Wallet Standard PR #93), implemented in `packages/shared/src/blockchain/solana/sign-in.ts`. The wallet does not try to recognize sign-in text inside `signMessage`; a dApp that wants sign-in uses `solana:signIn`, where the wallet builds the message itself and binds the `domain` line to the real requesting origin. dApp-claimed domains that differ are refused (`SiwsDomainMismatchError`).

## Reference index

| Path                                                                                          | What it is                                                                                                                      |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/src/blockchain/solana/offchain-message.ts`                                   | OCMS v1 build/sign/verify/parse primitive, including the required-signatory guard on `signOffchainMessage`                      |
| `packages/shared/src/blockchain/solana/sign-in.ts`                                            | Native SIWS (`solana:signIn`) primitive: builds the message, binds `domain` to the real origin, refuses domain/address mismatch |
| `packages/shared/src/utils/dapp-approval.ts`                                                  | Approval-layer functions for the OCMS, SIWS, and plain `signMessage` paths, plus the transaction-lookalike guard                |
| `packages/shared/src/utils/dapp-approval.test.ts`                                             | Unit tests for the guard and the approval functions                                                                             |
| `packages/shared/src/utils/mwa-sign.ts`                                                       | Mobile Wallet Adapter signing, composed from the same approval functions                                                        |
| `packages/shared/src/types/dapp-approval.ts`                                                  | `DAppSignOffchainMessageRequest` / `DAppSignInRequest` and the rest of the approval-flow type union                             |
| `packages/ui/src/components/DAppSignMessageApprovalView/DAppSignMessageApprovalView.tsx`      | Dual-mode message approval UI (OCMS content view, plain-text view, transaction-lookalike warning)                               |
| `packages/ui/src/components/DAppSignInApprovalView/DAppSignInApprovalView.tsx`                | SIWS approval UI (message preview + domain-mismatch warning)                                                                    |
| `packages/ui/src/components/DAppSignMessageApprovalView/DAppSignMessageApprovalView.test.tsx` | Component tests for the message approval-view modes                                                                             |
| `apps/extension/src/lib/solana-provider.ts`                                                   | Injected extension provider: exposes `signOffchainMessage` and `signIn`                                                         |
| `apps/extension/src/wallet-standard/wallet.ts`                                                | Extension Wallet Standard adapter: registers the `solana:signOffchainMessage` and `solana:signIn` features                      |
| `apps/extension/src/pages/dapp/DAppSignMessageApprovalPage.tsx`                               | Extension approval page: handles `sign` and `signOffchain`                                                                      |
| `apps/extension/src/pages/dapp/DAppSignInApprovalPage.tsx`                                    | Extension `solana:signIn` approval page                                                                                         |

External references:

- [SRFC 38: Off-chain message signing](https://github.com/solana-foundation/SRFCs/discussions/3)
- [`@solana/offchain-messages`](https://www.npmjs.com/package/@solana/offchain-messages) (Anza)
- Wallet Standard [`solana:signOffchainMessage`](https://github.com/anza-xyz/wallet-standard) (PR #92)
- Wallet Standard [`solana:signIn`](https://github.com/anza-xyz/wallet-standard) / SIWS (PR #93)
