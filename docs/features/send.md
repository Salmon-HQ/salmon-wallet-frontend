# send

Generated from `packages/shared/src/hooks/send.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Sends SOL, a Solana token or bitcoin from the active account to an address (on Solana, also to a domain name) and signs the transfer on the device. On Solana it broadcasts the transfer to the Solana node and shows the receipt only once the network confirms it; on Bitcoin it hands the signed transaction to a public relay, never to the Salmon backend, and shows the receipt once a relay accepts it.

## Where it starts

The check proves each screen reaches the first step of a chain.

| App | Screen | Checked by |
| --- | --- | --- |
| Browser extension | `apps/extension/src/pages/home/HomePage.tsx`, page `send` | check |
| Mobile app | `apps/mobile/app/(app)/send/_layout.tsx`, also starts it | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["packages/shared/src/hooks/useSendFlowState.ts#useSendFlowState"]
  n2["packages/shared/src/hooks/useSendTransaction.ts#useSendTransaction"]
  n3["packages/shared/src/blockchain/solana/solana-account.ts#SolanaAccount.transfer"]
  n4["packages/shared/src/blockchain/solana/transfer.ts#createTransfer"]
  n5["packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.transfer"]
  n6["packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.broadcast"]
  n7["packages/shared/src/api/services/bitcoin.ts#broadcastTransaction"]
  n8["packages/shared/src/api/services/bitcoin.ts#postToRelay"]
  n9["packages/shared/src/blockchain/solana/solana-account.ts#SolanaAccount.estimateTransferFee"]
  n10["packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.requiresMemo"]
  n11["packages/shared/src/hooks/useRecipientWarning.ts#useRecipientWarning"]
  n12["packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.validateDestinationAccount"]
  n13["packages/shared/src/hooks/useAddressValidation.ts#useAddressValidation"]
  n14["packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.estimateTransferFee"]
  n15["packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.getUtxos"]
  n16["packages/shared/src/api/services/bitcoin.ts#fetchUtxos"]
  n17["packages/shared/src/api/services/bitcoin.ts#fetchTransactionHex"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/bitcoin-{env}/account/{address}/utxo"}}
    u1{{"POST /v1/events"}}
  end
  subgraph g1["Solana node chosen by the backend"]
    u2{{"fetchEncodedAccount"}}
    u3{{"fetchMaybeToken"}}
    u4{{"fetchMint"}}
    u5{{"getAccountInfo"}}
    u6{{"getEpochInfo"}}
    u7{{"getFeeForMessage"}}
    u8{{"getLatestBlockhash"}}
    u9{{"getRecentPrioritizationFees"}}
    u10{{"getSignatureStatuses"}}
    u11{{"getTokenAccountsByOwner"}}
    u12{{"sendTransaction"}}
    u13{{"simulateTransaction"}}
  end
  u14{{"mempool.space"}}
  u15{{"blockstream.info"}}
  u16{{"core.noventia.app"}}
  d0[("UNCONFIRMED_PHRASES")]
  d1[("PENDING_TRANSACTIONS")]
  d2[("ANALYTICS_FIRST_SEND")]
  f0[/"The recipient step shows why under the field and Continue stays disabled."/]
  f1[/"The review shows a warning and the user can still confirm."/]
  f2[/"Nothing is signed; #quot;Send failed#quot; with the reason, and Retry or Back to wallet."/]
  f3[/"#quot;Send failed#quot; with the reason and, when the network said more, its own words on the line below; Retry sends the same transfer again, Back to wallet leaves."/]
  f4[/"Nothing is signed; #quot;Send failed#quot; with the reason, and Retry or Back to wallet."/]
  f5[/"#quot;Send failed#quot; and, on the line below, the wallet's or the relay's own words; Retry sends the same transfer again, Back to wallet leaves."/]
  f6[/"#quot;Send unconfirmed#quot;, with no Retry because the money may already be moving; nothing follows the transaction afterwards."/]
  f7[/"#quot;Send unconfirmed#quot;, with no Retry because the money may already be moving; the banner follows the signature until the network answers."/]
  a0 --> n1
  a1 --> n1
  n1 --> n2
  n2 -.->|"handed over at run time, wired in packages/shared/src/blockchain/solana/factory.ts"| n3
  n3 --> n4
  n2 -.->|"handed over at run time, wired in packages/shared/src/blockchain/bitcoin/factory.ts"| n5
  n5 --> n6
  n6 -.->|"handed over at run time, wired in packages/shared/src/api/services/bitcoin.ts"| n7
  n7 --> n8
  n2 -.->|"handed over at run time, wired in packages/shared/src/blockchain/solana/factory.ts"| n9
  n2 -.->|"handed over at run time, wired in packages/shared/src/blockchain/solana/solana-account.ts"| n10
  n1 --> n11
  n11 -.->|"handed over at run time, wired in packages/shared/src/blockchain/solana/solana-account.ts"| n12
  n13 -.->|"handed over at run time, wired in packages/shared/src/blockchain/solana/solana-account.ts"| n12
  n2 -.->|"handed over at run time, wired in packages/shared/src/blockchain/bitcoin/factory.ts"| n14
  n14 --> n15
  n15 -.->|"handed over at run time, wired in packages/shared/src/api/services/bitcoin.ts"| n16
  n5 -.->|"handed over at run time, wired in packages/shared/src/api/services/bitcoin.ts"| n17
  n16 --> u0
  n2 --> u1
  n4 --> u2
  n9 --> u2
  n4 --> u3
  n9 --> u3
  n10 --> u3
  n4 --> u4
  n9 --> u4
  n4 --> u5
  n9 --> u5
  n10 --> u5
  n12 --> u5
  n4 --> u6
  n9 --> u6
  n9 --> u7
  n4 --> u8
  n9 --> u8
  n4 --> u9
  n9 --> u9
  n3 --> u10
  n12 --> u11
  n4 --> u12
  n4 --> u13
  n8 --> u14
  n17 --> u14
  n8 --> u15
  n17 --> u15
  n1 --> u16
  n1 -.->|"read-write"| d0
  n1 -.->|"read-write"| d1
  n1 -.->|"read-write"| d2
  n1 -.->|"The recipient is not an address, a domain name does not resolve (a node that cannot be asked while resolving a name reads as a name that does not resolve), a .sol name is used while those names are paused, or the node cannot be asked about an address."| f0
  n1 -.->|"The fee cannot be estimated."| f1
  n1 -.->|"The recipient's token account requires a note on every incoming transfer."| f2
  n1 -.->|"On Solana, the node refuses the transaction, the network rejects it, or its blockhash expires before it lands."| f3
  n1 -.->|"On Bitcoin, the transaction behind one of the account's coins cannot be read from either relay."| f4
  n1 -.->|"On Bitcoin, the account holds too little for the amount and the fee, or a relay refuses the signed transaction."| f5
  n1 -.->|"On Bitcoin, neither relay can be reached or says it took the signed transaction, or the first relay gives no answer and the second refuses the transaction as one it already has."| f6
  n1 -.->|"On Solana, the transaction was broadcast but the network could not be asked whether it landed."| f7
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet`, `bitcoin-mainnet`, `bitcoin-testnet` | check |
| Steps, solana | `packages/shared/src/hooks/useSendFlowState.ts#useSendFlowState` → `packages/shared/src/hooks/useSendTransaction.ts#useSendTransaction` → `packages/shared/src/blockchain/solana/solana-account.ts#SolanaAccount.transfer` → `packages/shared/src/blockchain/solana/transfer.ts#createTransfer` | check |
| Steps, bitcoin | `packages/shared/src/hooks/useSendFlowState.ts#useSendFlowState` → `packages/shared/src/hooks/useSendTransaction.ts#useSendTransaction` → `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.transfer` → `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.broadcast` → `packages/shared/src/api/services/bitcoin.ts#broadcastTransaction` → `packages/shared/src/api/services/bitcoin.ts#postToRelay` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | `GET /v1/bitcoin-{env}/account/{address}/utxo`, `POST /v1/events` | check |
| Node reads | `fetchEncodedAccount`, `fetchMaybeToken`, `fetchMint`, `getAccountInfo`, `getEpochInfo`, `getFeeForMessage`, `getLatestBlockhash`, `getRecentPrioritizationFees`, `getSignatureStatuses`, `getTokenAccountsByOwner`, `sendTransaction`, `simulateTransaction` | check |
| Walk also starts at | `packages/shared/src/hooks/useAddressValidation.ts#useAddressValidation` | check |
| Why it reads the node | The recipient step asks the node whether the address holds anything; the transfer reads the token's rules and the recipient's token account, prices the fee, broadcasts the signed transaction and asks the node whether it landed. simulateTransaction runs only on a dry run, which Send never asks for. The node is the one the backend's network list names. The app accepts it when its host is a public Solana cluster or any host under Triton's rpcpool.com domain, so any Triton customer's node passes, not Salmon's alone; pinning Salmon's exact host would leave installed versions without a node if that host changes. | reviewer |
| Hand-off | `packages/shared/src/hooks/useSendTransaction.ts#useSendTransaction` → `packages/shared/src/blockchain/solana/solana-account.ts#SolanaAccount.transfer`, wired in `packages/shared/src/blockchain/solana/factory.ts` | check |
| Hand-off | `packages/shared/src/hooks/useSendTransaction.ts#useSendTransaction` → `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.transfer`, wired in `packages/shared/src/blockchain/bitcoin/factory.ts` | check |
| Hand-off | `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.broadcast` → `packages/shared/src/api/services/bitcoin.ts#broadcastTransaction`, wired in `packages/shared/src/api/services/bitcoin.ts` | check |
| Hand-off | `packages/shared/src/hooks/useSendTransaction.ts#useSendTransaction` → `packages/shared/src/blockchain/solana/solana-account.ts#SolanaAccount.estimateTransferFee`, wired in `packages/shared/src/blockchain/solana/factory.ts` | check |
| Hand-off | `packages/shared/src/hooks/useSendTransaction.ts#useSendTransaction` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.requiresMemo`, wired in `packages/shared/src/blockchain/solana/solana-account.ts` | check |
| Hand-off | `packages/shared/src/hooks/useRecipientWarning.ts#useRecipientWarning` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.validateDestinationAccount`, wired in `packages/shared/src/blockchain/solana/solana-account.ts` | check |
| Hand-off | `packages/shared/src/hooks/useAddressValidation.ts#useAddressValidation` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.validateDestinationAccount`, wired in `packages/shared/src/blockchain/solana/solana-account.ts` | check |
| Hand-off | `packages/shared/src/hooks/useSendTransaction.ts#useSendTransaction` → `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.estimateTransferFee`, wired in `packages/shared/src/blockchain/bitcoin/factory.ts` | check |
| Hand-off | `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.getUtxos` → `packages/shared/src/api/services/bitcoin.ts#fetchUtxos`, wired in `packages/shared/src/api/services/bitcoin.ts` | check |
| Hand-off | `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.transfer` → `packages/shared/src/api/services/bitcoin.ts#fetchTransactionHex`, wired in `packages/shared/src/api/services/bitcoin.ts` | check |
| Hand-offs as calls made at run time | each hand-off: the first symbol calls the second while the app runs | reviewer |
| Not offered | An Ethereum transfer path exists in the code, but the backend offers no Ethereum network. | reviewer |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| Only with the user's analytics consent, the events send_completed (the chain family and whether the send succeeded) and, once per install, first_send_completed, with the install's random id, the session id, the platform, the app version and the day. Never the address, the amount or the token. On Solana, a send whose outcome is unknown reports nothing; on Bitcoin, it is reported as not succeeded. | Salmon backend | reviewer (what), check (to) |
| On Bitcoin, the sender's address and its network, to list the coins it can spend, once to estimate the fee and again to send; with the platform the app runs on. | Salmon backend | reviewer (what), check (to) |
| The recipient's address or domain name, the sender's address and the token, to check the recipient and read the accounts and fees the transfer needs; then the signed transaction, sent again every 2 seconds until the network gives its verdict. The private key never leaves the device; on a Seeker whose key lives in Seed Vault, Seed Vault signs. | Solana node chosen by the backend | reviewer (what), check (to) |
| On Bitcoin, before signing: the identifier of the transaction behind each coin the account can spend, to read that transaction whole, a few at a time. Then the signed transaction itself, which shows the sender's address, the recipient's address, the amount, the change that returns to the sender and the fee. mempool.space is a public service that is not Salmon's; like any server, it also sees the device's internet address. | mempool.space | reviewer (what), check (to) |
| The same, only when mempool.space cannot be reached or gives no usable answer; when mempool.space refuses the signed transaction, the refusal is final and the transaction does not go here. blockstream.info is a public service that is not Salmon's; like any server, it also sees the device's internet address. | blockstream.info | reviewer (what), check (to) |
| On Solana, only in a build with a Noventia key and, in the extension, only once the user has allowed the host (asked once; that it was asked is kept on the device): when the review opens, and again when the token is changed on it, the sender's address, the recipient's address, the token's mint (absent for SOL) and the amount, asking what the recipient is. Before it, when the amount step opens, one request with no key and no body, to open the connection. Neither carries cookies. Noventia is a service that is not Salmon's; like any server, it also sees the device's internet address. A collectible is not checked. When Noventia does not answer within 2.5 seconds, answers an error or answers something the app cannot read, the review says the address was not checked and the user can still confirm. | core.noventia.app | reviewer (what), check (to) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `UNCONFIRMED_PHRASES` | - | read-write | The wallets whose recovery phrase check was skipped; their first send waits for the check, and passing it removes the wallet from the list. | check (key), reviewer (the rest) |
| `PENDING_TRANSACTIONS` | - | read-write | A send whose outcome is unknown, so the banner keeps following its signature after the app closes. | check (key), reviewer (the rest) |
| `ANALYTICS_FIRST_SEND` | - | read-write | Whether first_send_completed was already reported; read and written only with analytics consent. | check (key), reviewer (the rest) |

In memory only (reviewer): The token, the recipient, the amount, the fee estimate and Noventia's answers about the send in progress are kept in memory only, and dropped when the user leaves the flow or finishes it.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- The recipient is not an address, a domain name does not resolve (a node that cannot be asked while resolving a name reads as a name that does not resolve), a .sol name is used while those names are paused, or the node cannot be asked about an address. → The recipient step shows why under the field and Continue stays disabled. Copy: `send.validation.invalid` "Invalid address format", `send.validation.invalid_domain` "Could not resolve domain name", `send.validation.sol_domain_paused` "“.sol” names are paused while SNS moves to “.sns”. Use the same name with .sns.", `send.validation.network_error` "Could not verify address. Check your connection."
- The fee cannot be estimated. → The review shows a warning and the user can still confirm. Copy: `send.fee_estimate_failed` "Fee could not be estimated"
- The recipient's token account requires a note on every incoming transfer. → Nothing is signed; "Send failed" with the reason, and Retry or Back to wallet. Copy: `transaction.sendFailed` "Send failed", `transaction.errors.memoRequired` "This recipient's token account requires a note on every incoming transfer. Add one and send again."
- On Solana, the node refuses the transaction, the network rejects it, or its blockhash expires before it lands. → "Send failed" with the reason and, when the network said more, its own words on the line below; Retry sends the same transfer again, Back to wallet leaves. Copy: `transaction.sendFailed` "Send failed", `transaction.errors.insufficientFunds` "Insufficient balance for this transaction.", `transaction.errors.insufficientFeeSol` "You need a small amount of SOL to pay the network fee. Add SOL to this account and try again.", `transaction.errors.insufficientRent` "This transfer would leave an account below the minimum SOL it needs to stay open. Send a little less, or add SOL.", `transaction.errors.expired` "The network took too long to confirm. Try again.", `transaction.errors.networkBusy` "The network is congested or the node did not answer. Try again in a moment.", `transaction.errors.programRejected` "The program refused this transaction. Nothing was sent.", `transaction.errors.accountFrozen` "This token account is frozen by the token's issuer, so it cannot be moved.", `transaction.errors.nonTransferable` "This token cannot be transferred — its issuer made it non-transferable.", `transaction.errors.generic` "The transaction failed. Please try again.", `actions.retry` "Retry", `transaction.continue` "Back to wallet"
- On Bitcoin, the transaction behind one of the account's coins cannot be read from either relay. → Nothing is signed; "Send failed" with the reason, and Retry or Back to wallet. Copy: `transaction.sendFailed` "Send failed", `transaction.errors.inputUnavailable` "We could not read one of your Bitcoin inputs right now. Nothing was sent — please try again in a moment.", `actions.retry` "Retry", `transaction.continue` "Back to wallet"
- On Bitcoin, the account holds too little for the amount and the fee, or a relay refuses the signed transaction. → "Send failed" and, on the line below, the wallet's or the relay's own words; Retry sends the same transfer again, Back to wallet leaves. Copy: `transaction.sendFailed` "Send failed", `transaction.errors.generic` "The transaction failed. Please try again.", `actions.retry` "Retry", `transaction.continue` "Back to wallet"
- On Bitcoin, neither relay can be reached or says it took the signed transaction, or the first relay gives no answer and the second refuses the transaction as one it already has. → "Send unconfirmed", with no Retry because the money may already be moving; nothing follows the transaction afterwards. Copy: `transaction.sendUnconfirmed` "Send unconfirmed", `transaction.errors.broadcastUnknown` "We could not confirm the broadcast. Your transaction may already be on its way — check your activity before sending again."
- On Solana, the transaction was broadcast but the network could not be asked whether it landed. → "Send unconfirmed", with no Retry because the money may already be moving; the banner follows the signature until the network answers. Copy: `transaction.sendUnconfirmed` "Send unconfirmed", `transaction.errors.broadcastUnknown` "We could not confirm the broadcast. Your transaction may already be on its way — check your activity before sending again."

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
