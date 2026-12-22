# solana-pay-transaction-request

Generated from `packages/shared/src/hooks/solana-pay-transaction-request.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Pays a shop or service whose payment code or link names its own server instead of a recipient (a Solana Pay transaction request, Solana only): from Send's recipient step the device asks that server for its name and icon, shows the server's domain as the title, with the icon and, under the domain, the name worded as what the merchant says it is called, and waits for the user to press Continue, then sends it the paying account's address and gets back a transaction the merchant wrote; the wallet checks it, previews what it would do, and signs it on the device only after the user confirms on the wallet's own review screen. The merchant's server is whichever one the code names, and like any server it sees the device's internet address; the merchant's icon is loaded from wherever the merchant points, when its address is https at a public name (an IP address or a local name is never loaded). Payment codes that name a recipient and an amount belong to Send, and the Payments Powerup's own page describes its Pay button.

## Where it starts

The check proves each screen reaches the first step of a chain.

| App | Screen | Checked by |
| --- | --- | --- |
| Mobile app | `apps/mobile/app/(app)/send/index.tsx`, route `/send` | check |
| Browser extension | `apps/extension/src/pages/home/HomePage.tsx`, page `send` | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayRequest"]
  n2["packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayTransactionRequest"]
  n3["packages/shared/src/blockchain/solana/transaction-request.ts#fetchMerchantTransaction"]
  n4["packages/shared/src/blockchain/solana/transaction-request-checks.ts#prepareMerchantTransaction"]
  n5["packages/shared/src/utils/dapp-approval.ts#loadSolanaTransactionApprovalDetails"]
  n6["packages/shared/src/api/services/network.ts#getNetworks"]
  n7["packages/shared/src/utils/dapp-approval.ts#previewSolanaApprovalEffects"]
  n8["packages/shared/src/hooks/useTokenCatalog.ts#useTokenCatalog"]
  n9["packages/shared/src/api/services/tokens.ts#getTokenList"]
  n10["packages/shared/src/core/signing/index.ts#signProposal"]
  n11["packages/shared/src/core/broadcast/solana.ts#sendReceivedSolanaTransaction"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/networks"}}
    u1{{"GET /v1/solana-{env}/ft/verified"}}
  end
  subgraph g1["Solana node chosen by the backend"]
    u2{{"decompileTransactionMessageFetchingLookupTables"}}
    u3{{"getBalance"}}
    u4{{"getBlockHeight"}}
    u5{{"getEpochInfo"}}
    u6{{"getFeeForMessage"}}
    u7{{"getLatestBlockhash"}}
    u8{{"getMultipleAccounts"}}
    u9{{"getSignatureStatuses"}}
    u10{{"isBlockhashValid"}}
    u11{{"sendTransaction"}}
    u12{{"simulateTransaction"}}
  end
  u13{{"A server chosen by the payment code or link the user scanned or pasted"}}
  d0[("UNCONFIRMED_PHRASES")]
  d1[("PENDING_TRANSACTIONS")]
  f0[/"The recipient step says the link is malformed and nothing is sent anywhere. A public name that leads to a private address is not caught."/]
  f1[/"The scanner or the field says to open it from Send."/]
  f2[/"The sheet says it cannot pay, before the merchant is contacted."/]
  f3[/"The sheet says the merchant could not be reached, with Try again."/]
  f4[/"The sheet says the merchant could not prepare the payment, adds the merchant's own words (at most 80 characters, control characters removed) when it sent some, and offers Try again."/]
  f5[/"The sheet says the merchant answered something the wallet cannot read, with Try again."/]
  f6[/"The sheet says the merchant's details are malformed and the payment stops."/]
  f7[/"The sheet says the merchant sent a transaction the wallet cannot read; nothing is signed."/]
  f8[/"The sheet names the problem and nothing is signed."/]
  f9[/"The sheet says the payment expired or is meant for another network; nothing is signed."/]
  f10[/"The sheet says the network could not be reached, or that something went wrong, with Try again."/]
  f11[/"The sheet says so and the payment does not open."/]
  f12[/"The review says the transaction would fail and its confirm button stays off."/]
  f13[/"The review warns that there is not enough SOL for the fee and its confirm button stays off."/]
  f14[/"The review explains it and the user has to hold the button to confirm."/]
  f15[/"The review stays open with a note to check it again; nothing is signed until the user confirms the new one."/]
  f16[/"The review says so and nothing is signed or sent."/]
  f17[/"The review says the payment may already be on its way and offers only a way out, so it is never sent twice; the banner keeps following it."/]
  a0 --> n1
  a1 --> n1
  n1 --> n2
  n2 --> n3
  n2 --> n4
  n2 --> n5
  n5 --> n6
  n2 --> n7
  n2 --> n8
  n8 --> n9
  n2 -.->|"handed over at run time, wired in packages/shared/src/core/confirmation/SignatureRequestContext.tsx"| n10
  n10 --> n11
  n2 --> u0
  n6 --> u0
  n7 --> u0
  n2 --> u1
  n9 --> u1
  n2 --> u2
  n4 --> u2
  n2 --> u3
  n11 --> u4
  n11 --> u5
  n2 --> u6
  n5 --> u6
  n2 --> u7
  n4 --> u7
  n10 --> u7
  n2 --> u8
  n7 --> u8
  n10 --> u8
  n11 --> u9
  n2 --> u10
  n4 --> u10
  n11 --> u10
  n11 --> u11
  n2 --> u12
  n7 --> u12
  n10 --> u12
  n3 --> u13
  n2 --> u13
  n1 -.->|"read-write"| d0
  n1 -.->|"read-write"| d1
  n1 -.->|"The link is not https, or names a local address (a number, localhost, a .local name or a name without a dot)."| f0
  n1 -.->|"The link is scanned or pasted where payment links are not taken (the camera of another screen, an NFT send)."| f1
  n1 -.->|"The active account only watches balances."| f2
  n1 -.->|"The merchant's server does not answer within 10 seconds, refuses the connection, redirects, or answers from another address."| f3
  n1 -.->|"The merchant's server answers with an error."| f4
  n1 -.->|"The answer is not readable: larger than 64 KiB, not JSON, no name, or no transaction."| f5
  n1 -.->|"The merchant's icon is missing or is not an https or http address of an svg, png or webp image."| f6
  n1 -.->|"The transaction cannot be decoded or is too large for the network."| f7
  n1 -.->|"The transaction does not ask for this account's signature, already carries one for it, still lacks another party's signature, or carries a signature that does not match."| f8
  n1 -.->|"The merchant's blockhash is no longer valid on the active network, a lookup table it names does not exist there, or the transaction never expires (a durable nonce)."| f9
  n1 -.->|"The Solana node fails, or takes more than 20 seconds over a step, while the payment is prepared; or the wallet itself fails."| f10
  n1 -.->|"Another confirmation is already open."| f11
  n1 -.->|"The simulation says the network would reject the transaction."| f12
  n1 -.->|"The user pays the fee and the account's SOL does not cover the fee and what the preview shows leaving."| f13
  n1 -.->|"The preview cannot tell what the transaction does, or it grants someone the right to move the account's tokens."| f14
  n1 -.->|"At the press, the blockhash has expired; the wallet asks the merchant for the payment again and the new review differs from the one the user read."| f15
  n1 -.->|"Right before signing, the active account is no longer the one the merchant was given, or the blockhash has expired."| f16
  n1 -.->|"The payment was sent and the network could not be asked whether it landed."| f17
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayRequest` → `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayTransactionRequest` → `packages/shared/src/blockchain/solana/transaction-request.ts#fetchMerchantTransaction` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayRequest` → `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayTransactionRequest` → `packages/shared/src/blockchain/solana/transaction-request-checks.ts#prepareMerchantTransaction` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayRequest` → `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayTransactionRequest` → `packages/shared/src/utils/dapp-approval.ts#loadSolanaTransactionApprovalDetails` → `packages/shared/src/api/services/network.ts#getNetworks` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayRequest` → `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayTransactionRequest` → `packages/shared/src/utils/dapp-approval.ts#previewSolanaApprovalEffects` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayRequest` → `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayTransactionRequest` → `packages/shared/src/hooks/useTokenCatalog.ts#useTokenCatalog` → `packages/shared/src/api/services/tokens.ts#getTokenList` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayRequest` → `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayTransactionRequest` → `packages/shared/src/core/signing/index.ts#signProposal` → `packages/shared/src/core/broadcast/solana.ts#sendReceivedSolanaTransaction` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | `GET /v1/networks`, `GET /v1/solana-{env}/ft/verified` | check |
| Node reads | `decompileTransactionMessageFetchingLookupTables`, `getBalance`, `getBlockHeight`, `getEpochInfo`, `getFeeForMessage`, `getLatestBlockhash`, `getMultipleAccounts`, `getSignatureStatuses`, `isBlockhashValid`, `sendTransaction`, `simulateTransaction` | check |
| Why it reads the node | Before the review, the wallet asks the node, on the active network, for what it needs to judge the merchant's transaction. A transaction that arrives with no signature becomes the user's to pay: it gets a fresh blockhash (the stamp that makes a transaction expire after about a minute) and, when it named someone else as the fee payer, the wallet reads the address lookup tables it uses to rebuild it with the user paying. A transaction that arrives signed keeps the merchant's blockhash, and the wallet asks whether it is still valid. Then the fee, a simulation of what the transaction would do to the account's balances with a read of the accounts it touches, and, when the user pays the fee, the account's SOL balance. Right before signing it asks again whether the blockhash is valid and reads the current block height; it then broadcasts the signed transaction and asks whether it landed until the network gives a verdict. signProposal also holds the path a Powerup's transaction takes, which the walk reaches; a merchant's transaction never takes it. | reviewer |
| Hand-off | `packages/shared/src/hooks/useSolanaPayTransactionRequest.ts#useSolanaPayTransactionRequest` → `packages/shared/src/core/signing/index.ts#signProposal`, wired in `packages/shared/src/core/confirmation/SignatureRequestContext.tsx` | check |
| Hand-offs as calls made at run time | each hand-off: the first symbol calls the second while the app runs | reviewer |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| The active network, to read the token catalogue, whose verified entries name the tokens in the preview (any other token shows its address), and a request for the backend's list of networks, asked once per app run; each with the platform the app runs on, and no address. Outside a developer's local build, a node address in that list is used only when it is https and on a host the wallet already knows; anything else keeps the address built into the app. | Salmon backend | reviewer (what), check (to) |
| The transaction the user is asked to sign, before it is signed, to price its fee and simulate it; the accounts, lookup tables and blockhash it names; the paying account's address, to read its SOL balance; then the signed transaction, and its signature until the network gives a verdict. The private key never leaves the device. | Solana node chosen by the backend | reviewer (what), check (to) |
| First a request for the merchant's name and icon, which carries no address; then, only after the user presses Continue on the sheet that names the merchant's domain, the address of the paying account, asking for the transaction to sign; both to the https address the link names, with no cookies and no referring page, the wallet's code adding no header beyond those that say the exchange is JSON, and both refusing a redirect and, in any case, an answer that comes from another host. In the extension the browser itself adds the extension's own address to the request that carries the paying account's address, so the merchant can tell it comes from Salmon's extension. Like any server, it sees the device's internet address. | A server chosen by the payment code or link the user scanned or pasted, called in `packages/shared/src/blockchain/solana/transaction-request.ts#requestJson` | reviewer (what, chosen by), check (to, called in) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `UNCONFIRMED_PHRASES` | - | read-write | The wallets whose recovery phrase check was skipped; their first payment waits for the check, and passing it removes the wallet from the list. | check (key), reviewer (the rest) |
| `PENDING_TRANSACTIONS` | - | read-write | A payment whose outcome is unknown, so the banner keeps following its signature after the app closes. | check (key), reviewer (the rest) |

In memory only (reviewer): The merchant's name, icon address and message, the transaction, its preview and the review are kept in memory only, and dropped when the user closes the sheet or the review, or the payment ends. The token catalogue is reused for up to 5 minutes; the list of networks is asked once per app run. Each request to the merchant gives up after 10 seconds, and each step the wallet's own node does while preparing (the checks, the fee and preview, the balance) after 20.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- The link is not https, or names a local address (a number, localhost, a .local name or a name without a dot). → The recipient step says the link is malformed and nothing is sent anywhere. A public name that leads to a private address is not caught. Copy: `send.request.errors.transactionRequestMalformed` "This payment link is malformed"
- The link is scanned or pasted where payment links are not taken (the camera of another screen, an NFT send). → The scanner or the field says to open it from Send. Copy: `send.request.errors.paymentLinkNotHere` "This is a payment link. Open it from Send."
- The active account only watches balances. → The sheet says it cannot pay, before the merchant is contacted. Copy: `solanaPay.errors.watchOnly` "This account can only watch. Switch to an account with keys to pay."
- The merchant's server does not answer within 10 seconds, refuses the connection, redirects, or answers from another address. → The sheet says the merchant could not be reached, with Try again. Copy: `solanaPay.errors.unreachable` "The merchant could not be reached. Check your connection and try again.", `solanaPay.retry` "Try again"
- The merchant's server answers with an error. → The sheet says the merchant could not prepare the payment, adds the merchant's own words (at most 80 characters, control characters removed) when it sent some, and offers Try again. Copy: `solanaPay.errors.merchantError` "The merchant could not prepare this payment.", `solanaPay.merchantMessage` "The merchant says: {{message}}", `solanaPay.retry` "Try again"
- The answer is not readable: larger than 64 KiB, not JSON, no name, or no transaction. → The sheet says the merchant answered something the wallet cannot read, with Try again. Copy: `solanaPay.errors.unreadable` "The merchant answered something the wallet cannot read.", `solanaPay.retry` "Try again"
- The merchant's icon is missing or is not an https or http address of an svg, png or webp image. → The sheet says the merchant's details are malformed and the payment stops. Copy: `solanaPay.errors.malformedIcon` "The merchant's details are malformed."
- The transaction cannot be decoded or is too large for the network. → The sheet says the merchant sent a transaction the wallet cannot read; nothing is signed. Copy: `solanaPay.errors.malformedTransaction` "The merchant sent a transaction the wallet cannot read."
- The transaction does not ask for this account's signature, already carries one for it, still lacks another party's signature, or carries a signature that does not match. → The sheet names the problem and nothing is signed. Copy: `solanaPay.errors.notForThisAccount` "This transaction does not ask for this account's signature.", `solanaPay.errors.alreadySigned` "This transaction already carries a signature for this account. Nothing was signed.", `solanaPay.errors.missingSignature` "This transaction still needs another party's signature, so it is not safe to sign.", `solanaPay.errors.invalidSignature` "A signature on this transaction does not match. Nothing was signed."
- The merchant's blockhash is no longer valid on the active network, a lookup table it names does not exist there, or the transaction never expires (a durable nonce). → The sheet says the payment expired or is meant for another network; nothing is signed. Copy: `solanaPay.errors.staleOrWrongNetwork` "This payment expired or is meant for another network."
- The Solana node fails, or takes more than 20 seconds over a step, while the payment is prepared; or the wallet itself fails. → The sheet says the network could not be reached, or that something went wrong, with Try again. Copy: `solanaPay.errors.networkUnavailable` "The Solana network could not be reached. Check your connection and try again.", `solanaPay.errors.unexpected` "Something went wrong while preparing this payment. Try again.", `solanaPay.retry` "Try again"
- Another confirmation is already open. → The sheet says so and the payment does not open. Copy: `transaction.errors.confirmationBusy` "Another confirmation is already open."
- The simulation says the network would reject the transaction. → The review says the transaction would fail and its confirm button stays off. Copy: `dapp.effects_would_fail_title` "This transaction would fail"
- The user pays the fee and the account's SOL does not cover the fee and what the preview shows leaving. → The review warns that there is not enough SOL for the fee and its confirm button stays off. Copy: `solanaPay.notEnoughSolForFee` "Not enough SOL for the network fee"
- The preview cannot tell what the transaction does, or it grants someone the right to move the account's tokens. → The review explains it and the user has to hold the button to confirm. Copy: `dapp.effects_undetermined_title` "Salmon could not determine what this does", `dapp.effects_approval_title` "Spending permission"
- At the press, the blockhash has expired; the wallet asks the merchant for the payment again and the new review differs from the one the user read. → The review stays open with a note to check it again; nothing is signed until the user confirms the new one. Copy: `solanaPay.refreshed` "The merchant updated this payment. Check it again."
- Right before signing, the active account is no longer the one the merchant was given, or the blockhash has expired. → The review says so and nothing is signed or sent. Copy: `solanaPay.errors.accountChanged` "The account changed after the merchant prepared this payment. Nothing was signed.", `solanaPay.errors.expired` "This payment expired. Nothing was sent."
- The payment was sent and the network could not be asked whether it landed. → The review says the payment may already be on its way and offers only a way out, so it is never sent twice; the banner keeps following it. Copy: `transaction.errors.broadcastUnknown` "We could not confirm the broadcast. Your transaction may already be on its way — check your activity before sending again."

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
- Who chooses a server chosen at run time (`chosenBy`): the check proves the named function sends a request to an address it cannot read, not where that address comes from.
