# dapp-approval

Generated from `packages/shared/src/hooks/dapp-approval.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Lets a website (in the browser extension) or another app on an Android phone, the Seeker included (through Mobile Wallet Adapter), connect to the active Solana account, and asks the user before each message, sign-in or transaction it wants signed; the wallet shows the address of the site or app that is asking, warns in the extension's connect window when the site is reached without a secure connection (plain http, a site on the user's own machine excepted), and previews what a transaction would do, signs on the device only after the user approves, and hands back only the account's address and what it signed, or broadcasts the transaction itself when the site asks it to. The extension also asks the Salmon backend for the name and icon of the site, only when the user accepted analytics, and the window then loads that icon from the address in the answer. The name and the icon are text and an image the site itself publishes, which the wallet does not check; the icon's address is any https address the site chose, on any host, and the site's own address always shows beside them.

## Where it starts

The check proves each screen reaches the first step of a chain.

| App | Screen | Checked by |
| --- | --- | --- |
| Browser extension | `apps/extension/src/pages/dapp/DAppTransactionApprovalPage.tsx` | check |
| Browser extension | `apps/extension/src/pages/dapp/DAppConnectPage.tsx`, also starts it | check |
| Browser extension | `apps/extension/src/pages/dapp/DAppSignMessageApprovalPage.tsx`, also starts it | check |
| Browser extension | `apps/extension/src/pages/dapp/DAppSignInApprovalPage.tsx`, also starts it | check |
| Mobile app | `apps/mobile/src/mwa/MwaRoot.tsx`, also starts it | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["packages/shared/src/hooks/useSolanaTransactionApproval.ts#useSolanaTransactionApproval"]
  n2["packages/shared/src/utils/dapp-approval.ts#loadSolanaTransactionApprovalDetails"]
  n3["packages/shared/src/api/services/network.ts#getNetworks"]
  n4["packages/shared/src/utils/dapp-approval.ts#previewSolanaApprovalEffects"]
  n5["packages/shared/src/hooks/useTokenCatalog.ts#useTokenCatalog"]
  n6["packages/shared/src/api/services/tokens.ts#getTokenList"]
  n7["packages/shared/src/hooks/useDAppMetadata.ts#useDAppMetadata"]
  n8["packages/shared/src/api/services/dapp.ts#getMetadata"]
  n9["packages/shared/src/hooks/useSolanaDAppSigner.ts#useSolanaDAppSigner"]
  n10["packages/shared/src/utils/dapp-approval.ts#approveSolanaTransactionRequest"]
  n11["apps/extension/src/pages/dapp/useDAppApproval.ts#trackDAppApproval"]
  n12["packages/shared/src/analytics/client.ts#trackEvent"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/dapp/metadata"}}
    u1{{"GET /v1/networks"}}
    u2{{"GET /v1/solana-{env}/ft/verified"}}
    u3{{"POST /v1/events"}}
  end
  subgraph g1["Solana node chosen by the backend"]
    u4{{"getFeeForMessage"}}
    u5{{"getMultipleAccounts"}}
    u6{{"sendTransaction"}}
    u7{{"simulateTransaction"}}
  end
  d0[("TRUSTED_APPS")]
  d1[("CONNECTION")]
  d2[("NETWORK_ID")]
  d3[("UNCONFIRMED_PHRASES")]
  d4[("ANALYTICS_CONSENT")]
  f0[/"No window opens; the site hears that it is not connected and has to connect again. A window that opens anyway refuses the same way when the active account changed meanwhile."/]
  f1[/"No window opens and the site's request is refused."/]
  f2[/"The request is not answered, or is refused, and no window opens."/]
  f3[/"The window says so and Approve stays off; the wallet never switches network on a site's word."/]
  f4[/"The window says the review is unavailable and Approve stays off."/]
  f5[/"Approve stays off, so a reflex click or a click the site planned cannot sign."/]
  f6[/"The window explains it, and Approve becomes a button the user has to hold. A transaction the preview cannot judge is not blocked."/]
  f7[/"The window says signing is blocked, Approve stays off, and the wallet refuses to sign it."/]
  f8[/"The wallet refuses to sign it, and the sign-in window says why."/]
  f9[/"Nothing is signed; the window closes and the site hears that the approval failed."/]
  f10[/"The window closes and the site hears a generic failure; the reason stays on the device."/]
  f11[/"A sheet says the request was refused and why."/]
  f12[/"The site is shown as an unverified claim in red, and approving costs a hold; while the check runs, nothing can be approved."/]
  f13[/"A sheet says the switch did not happen and the request is refused."/]
  f14[/"A sheet says to create or import one, with a button that opens Salmon."/]
  f15[/"The app hears a refusal at once and nothing is shown."/]
  a0 --> n1
  a0 --> n7
  a0 --> n9
  a0 --> n11
  a1 --> n1
  a1 --> n7
  a1 --> n9
  a1 --> n11
  n1 --> n2
  n2 --> n3
  n1 --> n4
  n1 --> n5
  n5 --> n6
  n7 --> n8
  n9 --> n10
  n11 --> n12
  n8 --> u0
  n3 --> u1
  n4 --> u1
  n1 --> u1
  n10 --> u1
  n1 --> u2
  n6 --> u2
  n12 --> u3
  n2 --> u4
  n1 --> u4
  n1 --> u5
  n4 --> u5
  n10 --> u6
  n1 --> u7
  n4 --> u7
  n1 -.->|"read-write"| d0
  n1 -.->|"read"| d1
  n1 -.->|"read"| d2
  n1 -.->|"read-write"| d3
  n1 -.->|"read"| d4
  n1 -.->|"In the extension, a site the user never connected, whose grant was revoked, or that was approved for another account than the active one asks for a signature (a sign-in excepted)."| f0
  n1 -.->|"In the extension, another approval window is already open, or the user turned down this site or tab less than 30 seconds ago."| f1
  n1 -.->|"The page asking has no address of its own (a sandboxed frame) or asks for a method the wallet does not know."| f2
  n1 -.->|"In the extension, the transaction names another network than the active one."| f3
  n1 -.->|"The transaction cannot be decoded, or uses a format this version does not read."| f4
  n1 -.->|"The preview is still running, or the window has not been in front long enough with the pointer or the keyboard focus moved onto Approve."| f5
  n1 -.->|"The preview says the network would reject the transaction, cannot tell what it does (several transactions in one request, a transaction that never expires, programs it cannot read, the node unreachable), or shows it granting someone the right to move the account's tokens."| f6
  n1 -.->|"The site asks the extension to sign a message whose bytes read as a Solana transaction."| f7
  n1 -.->|"A sign-in, or a message written as one, names another site than the one asking."| f8
  n1 -.->|"In the extension, the site asks to send a transaction whose bytes differ from the one shown for approval."| f9
  n1 -.->|"Signing or sending fails after the user approved in the extension."| f10
  n1 -.->|"On Android, the app asks for a network Salmon does not offer, one where the active wallet has no account, does not say which site it is, or the active wallet only watches balances."| f11
  n1 -.->|"On Android, Salmon cannot confirm that the calling app belongs to the site it names (Digital Asset Links, the Android check that an app and a website share an owner)."| f12
  n1 -.->|"On Android, a connecting app asks for a network the wallet holds but is not on, and switching fails."| f13
  n1 -.->|"On Android, there is no wallet yet."| f14
  n1 -.->|"On Android, a request other than a connect carries no token, one the wallet did not hand this site for the active account, or more than 10 transactions or messages."| f15
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaTransactionApproval.ts#useSolanaTransactionApproval` → `packages/shared/src/utils/dapp-approval.ts#loadSolanaTransactionApprovalDetails` → `packages/shared/src/api/services/network.ts#getNetworks` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaTransactionApproval.ts#useSolanaTransactionApproval` → `packages/shared/src/utils/dapp-approval.ts#previewSolanaApprovalEffects` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaTransactionApproval.ts#useSolanaTransactionApproval` → `packages/shared/src/hooks/useTokenCatalog.ts#useTokenCatalog` → `packages/shared/src/api/services/tokens.ts#getTokenList` | check |
| Steps, solana | `packages/shared/src/hooks/useDAppMetadata.ts#useDAppMetadata` → `packages/shared/src/api/services/dapp.ts#getMetadata` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaDAppSigner.ts#useSolanaDAppSigner` → `packages/shared/src/utils/dapp-approval.ts#approveSolanaTransactionRequest` | check |
| Steps, solana | `apps/extension/src/pages/dapp/useDAppApproval.ts#trackDAppApproval` → `packages/shared/src/analytics/client.ts#trackEvent` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | `GET /v1/dapp/metadata`, `GET /v1/networks`, `GET /v1/solana-{env}/ft/verified`, `POST /v1/events` | check |
| Node reads | `getFeeForMessage`, `getMultipleAccounts`, `sendTransaction`, `simulateTransaction` | check |
| Why it reads the node | To describe a transaction before the user decides, the wallet asks the node, on the active network, for the fee of each transaction in the request (up to 20; above that the fee is shown as unknown), and simulates a single transaction with every signature slot empty, reading the accounts it touches, to preview what it would do to the account's balances; nothing is signed for the preview. When the site asked the wallet to send what it signed, the wallet broadcasts it with only the send options it accepts (skip the preflight check, preflight commitment, retries, minimum slot) and hands back the signature as soon as the node takes it (when the node's answer is lost, the signature the wallet computed); it does not wait for the verdict, which the site follows itself. | reviewer |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| In the extension, and only when the user accepted analytics: the address of the site asking (its scheme, host and port, such as a site's https address), to read the name and icon it is shown under, with the platform the app runs on; each approval window asks again, because a window keeps nothing from the one before. That is a list of the sites the user approves things for, arriving from the same internet address as the wallet's other requests. Without consent nothing is asked, and the window shows the site's address and a globe. The Mobile Wallet Adapter screen never asks. | Salmon backend | reviewer (what), check (to) |
| For a transaction: the active network, to read the token catalogue, whose verified entries name the tokens in the preview (any other token shows its address), and a request for the backend's list of networks, asked once per extension window or app run; each with the platform and no address. Outside a developer's local build, a node address in that list is used only when it is https and on a host the wallet already knows. | Salmon backend | reviewer (what), check (to) |
| Only with the user's analytics consent under its current text, the events dapp_connected, dapp_message_signed (a message or, in the extension, a sign-in) and dapp_transaction_signed, once the approval succeeded, with the install's random id, the session id, the platform and the app version, and the time it happened (only the day for dapp_transaction_signed). Never the site, the address or the transaction. | Salmon backend | reviewer (what), check (to) |
| The transactions the site wrote, before they are signed, to price their fees and simulate them, with the accounts they touch (of a request with several transactions only the first is simulated, and for each of the others the accounts it may change are read, to say what it is able to move); then, only when the site asked the wallet to send them, the signed transactions. Messages and sign-ins never reach the node. The private key never leaves the device. | Solana node chosen by the backend | reviewer (what), check (to) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `TRUSTED_APPS` | - | read-write | The connected sites and apps, per network and per site address (scheme, host and port): the name and icon they are shown under and the account address the user approved; for a Mobile Wallet Adapter app also the random token it was handed. Connecting writes it, and so does approving a sign-in in the extension; the settings list of connected sites, or an app's disconnect, removes the site from every network. The extension's background reads it before a connect or a signing request opens a window. | check (key), reviewer (the rest) |
| `CONNECTION` | - | read | The active account's chain, network and address, which the extension's background compares with a site's grant: a site approved for another account is not connected. | check (key), reviewer (the rest) |
| `NETWORK_ID` | - | read | The active network; a site the extension trusts on it is connected without a window. | check (key), reviewer (the rest) |
| `UNCONFIRMED_PHRASES` | - | read-write | The wallets whose recovery phrase check was skipped; approving their first transaction waits for the check, and passing it removes the wallet from the list. | check (key), reviewer (the rest) |
| `ANALYTICS_CONSENT` | - | read | Whether the user accepted analytics: it decides whether the site's name and icon are asked for and whether the events are sent. | check (key), reviewer (the rest) |

In memory only (reviewer): The request, its preview and its fee are kept in memory only, for as long as the approval is on screen. A site's name and icon and the token catalogue are reused for 5 minutes, and the list of networks for the whole run, inside one extension window or app run only. The extension's background keeps in memory the one approval window that may be open, and for 30 seconds each site and tab whose request the user turned down; restarting the background forgets both.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- In the extension, a site the user never connected, whose grant was revoked, or that was approved for another account than the active one asks for a signature (a sign-in excepted). → No window opens; the site hears that it is not connected and has to connect again. A window that opens anyway refuses the same way when the active account changed meanwhile.
- In the extension, another approval window is already open, or the user turned down this site or tab less than 30 seconds ago. → No window opens and the site's request is refused.
- The page asking has no address of its own (a sandboxed frame) or asks for a method the wallet does not know. → The request is not answered, or is refused, and no window opens.
- In the extension, the transaction names another network than the active one. → The window says so and Approve stays off; the wallet never switches network on a site's word. Copy: `dapp.network_mismatch` "This site built the transaction for {{requested}}, but your wallet is on {{active}}. Switch networks and try again."
- The transaction cannot be decoded, or uses a format this version does not read. → The window says the review is unavailable and Approve stays off. Copy: `dapp.transaction_unavailable` "Review unavailable", `dapp.decode_error` "This transaction could not be decoded. Do not approve unless you trust this site."
- The preview is still running, or the window has not been in front long enough with the pointer or the keyboard focus moved onto Approve. → Approve stays off, so a reflex click or a click the site planned cannot sign. Copy: `dapp.approve_arming_hint` "To turn this button on, move the pointer onto it or move the keyboard focus."
- The preview says the network would reject the transaction, cannot tell what it does (several transactions in one request, a transaction that never expires, programs it cannot read, the node unreachable), or shows it granting someone the right to move the account's tokens. → The window explains it, and Approve becomes a button the user has to hold. A transaction the preview cannot judge is not blocked. Copy: `dapp.effects_would_fail_title` "This transaction would fail", `dapp.effects_undetermined_title` "Salmon could not determine what this does", `dapp.effects_approval_title` "Spending permission", `dapp.hold_to_approve` "Hold to Approve"
- The site asks the extension to sign a message whose bytes read as a Solana transaction. → The window says signing is blocked, Approve stays off, and the wallet refuses to sign it. Copy: `dapp.sign_message_tx_lookalike_title` "Signing blocked"
- A sign-in, or a message written as one, names another site than the one asking. → The wallet refuses to sign it, and the sign-in window says why. Copy: `dapp.siws_domain_mismatch_title` "Domain mismatch"
- In the extension, the site asks to send a transaction whose bytes differ from the one shown for approval. → Nothing is signed; the window closes and the site hears that the approval failed.
- Signing or sending fails after the user approved in the extension. → The window closes and the site hears a generic failure; the reason stays on the device.
- On Android, the app asks for a network Salmon does not offer, one where the active wallet has no account, does not say which site it is, or the active wallet only watches balances. → A sheet says the request was refused and why. Copy: `dapp.mwa_refused_title` "Request refused", `dapp.mwa_network_unsupported` "This app asked for {{requested}}. Salmon works with Solana Mainnet and Devnet only, so the request was refused.", `dapp.mwa_network_not_held` "This app asked for {{network}}, but the active wallet has no account there. Switch to a wallet that does and try again.", `dapp.mwa_identity_missing` "This app did not say which site it is, so Salmon cannot show you who is asking. The request was refused.", `dapp.mwa_watch_only` "The active wallet only watches balances, so it cannot connect or sign. Switch to a wallet that holds its keys and try again."
- On Android, Salmon cannot confirm that the calling app belongs to the site it names (Digital Asset Links, the Android check that an app and a website share an owner). → The site is shown as an unverified claim in red, and approving costs a hold; while the check runs, nothing can be approved. Copy: `dapp.mwa_unverified` "Salmon could not confirm that this request comes from {{origin}}. Approve only if you opened that app or site yourself.", `dapp.mwa_unverified_origin` "Unverified app claiming to be {{origin}}"
- On Android, a connecting app asks for a network the wallet holds but is not on, and switching fails. → A sheet says the switch did not happen and the request is refused. Copy: `dapp.mwa_switch_failed` "Salmon could not switch to {{target}}, so the request was refused. Ask again from the app or site."
- On Android, there is no wallet yet. → A sheet says to create or import one, with a button that opens Salmon. Copy: `dapp.mwa_no_wallet_title` "No wallet yet", `dapp.mwa_no_wallet_message` "Create or import a wallet in Salmon, then come back and connect."
- On Android, a request other than a connect carries no token, one the wallet did not hand this site for the active account, or more than 10 transactions or messages. → The app hears a refusal at once and nothing is shown.

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
