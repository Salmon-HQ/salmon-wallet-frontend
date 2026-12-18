# nft

Generated from `packages/shared/src/hooks/nft.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Lists the NFTs (collectibles) the active Solana account holds, opens one, and sends it to another address or burns it (destroys it for good); the backend builds the send or burn transaction, and the device checks it, signs it and broadcasts it to the Solana node itself.

## Where it starts

The check proves each screen reaches the first step of a chain.

| App | Screen | Checked by |
| --- | --- | --- |
| Browser extension | `apps/extension/src/pages/home/HomePage.tsx`, page `home` | check |
| Mobile app | `apps/mobile/app/(app)/(tabs)/index.tsx`, also starts it | check |
| Mobile app | `apps/mobile/app/(app)/nft/[id]/_layout.tsx`, also starts it | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["packages/shared/src/hooks/useSolanaNfts.ts#useSolanaNfts"]
  n2["packages/shared/src/api/services/solana-nft.ts#getSolanaNfts"]
  n3["packages/shared/src/hooks/useNftFlowState.ts#useNftFlowState"]
  n4["packages/shared/src/hooks/useNftTransfer.ts#useNftTransfer"]
  n5["packages/shared/src/blockchain/solana/prepared-transactions.ts#signAndSendPreparedSolanaTransactions"]
  n6["packages/shared/src/core/broadcast/solana.ts#signAndSendSolanaTransaction"]
  n7["packages/shared/src/hooks/useNftBurn.ts#useNftBurn"]
  n8["packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getCredit"]
  n9["packages/shared/src/hooks/useAddressValidation.ts#useAddressValidation"]
  n10["packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.validateDestinationAccount"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/solana-{env}/nft"}}
    u1{{"POST /v1/solana-{env}/nft/{mintAddress}"}}
    u2{{"POST /v1/solana-{env}/nft/{mintAddress}/transfer"}}
    u3{{"POST /v1/events"}}
  end
  subgraph g1["Solana node chosen by the backend"]
    u4{{"fetchMaybeAddressLookupTable"}}
    u5{{"getAccountInfo"}}
    u6{{"getBalance"}}
    u7{{"getEpochInfo"}}
    u8{{"getLatestBlockhash"}}
    u9{{"getMultipleAccounts"}}
    u10{{"getSignatureStatuses"}}
    u11{{"getSlot"}}
    u12{{"getTokenAccountsByOwner"}}
    u13{{"sendTransaction"}}
    u14{{"simulateTransaction"}}
  end
  d0[("SETTINGS, field showUnverifiedTokens")]
  d1[("UNCONFIRMED_PHRASES")]
  d2[("PENDING_TRANSACTIONS")]
  f0[/"#quot;Your collectibles couldn't be loaded right now.#quot; with Retry, never an empty wallet."/]
  f1[/"The NFTs that arrived are listed under a warning that some could not be loaded, with Retry."/]
  f2[/"#quot;No Collectibles#quot;, with a line saying they will appear once some arrive."/]
  f3[/"The grid ends with a line that says how many are hidden as spam and shows them when pressed; the line then says how many on screen are marked as spam and hides them again. The choice lasts until the app closes and does not change the setting."/]
  f4[/"A notice says the NFT was not found, with no Send or Burn."/]
  f5[/"Send and Burn are not offered; a notice says it cannot be sent or burned."/]
  f6[/"Send and Burn are not offered."/]
  f7[/"The review shows the reason under it and Send can be pressed again; when the wallet no longer holds the NFT, it leaves the list."/]
  f8[/"The review says the transaction may already be on its way and does not let it be confirmed again while it stays open; the banner follows the signature until the network answers."/]
  f9[/"The burn review shows the reason and Confirm stays disabled; going back and choosing Burn again prepares a new one. When the wallet no longer holds the NFT, it leaves the list."/]
  a0 --> n1
  a0 --> n3
  a1 --> n1
  a1 --> n3
  n1 --> n2
  n3 --> n4
  n4 --> n5
  n5 --> n6
  n3 --> n7
  n7 --> n5
  n3 -.->|"handed over at run time, wired in packages/shared/src/blockchain/solana/solana-account.ts"| n8
  n9 -.->|"handed over at run time, wired in packages/shared/src/blockchain/solana/solana-account.ts"| n10
  n2 --> u0
  n3 --> u1
  n4 --> u2
  n3 --> u2
  n4 --> u3
  n3 --> u3
  n5 --> u4
  n3 --> u4
  n10 --> u5
  n8 --> u6
  n6 --> u7
  n3 --> u7
  n6 --> u8
  n3 --> u8
  n6 --> u9
  n3 --> u9
  n6 --> u10
  n3 --> u10
  n5 --> u11
  n3 --> u11
  n10 --> u12
  n6 --> u13
  n3 --> u13
  n6 --> u14
  n3 --> u14
  n1 -.->|"read"| d0
  n1 -.->|"read-write"| d1
  n1 -.->|"read-write"| d2
  n1 -.->|"The first page of the list cannot be loaded, after one automatic retry."| f0
  n1 -.->|"A later page fails after earlier ones arrived."| f1
  n1 -.->|"The backend answers that the account holds no NFT."| f2
  n1 -.->|"The backend left NFTs out of the list as spam, and the setting that lists them is off."| f3
  n1 -.->|"On mobile, the NFT opened is not in the list the account holds."| f4
  n1 -.->|"The NFT's issuer locked it to the wallet."| f5
  n1 -.->|"The account is watch-only and cannot sign."| f6
  n1 -.->|"A send fails before it is broadcast or the network refuses it, the backend answers that the wallet no longer holds the NFT, or the transaction the backend built does more than the device allows."| f7
  n1 -.->|"A send or a burn was broadcast but the network could not be asked whether it landed."| f8
  n1 -.->|"The burn cannot be prepared, the account holds too little SOL for the lookup table's rent, or signing or broadcasting the burn fails."| f9
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet` | check |
| Steps, solana | `packages/shared/src/hooks/useSolanaNfts.ts#useSolanaNfts` → `packages/shared/src/api/services/solana-nft.ts#getSolanaNfts` | check |
| Steps, solana | `packages/shared/src/hooks/useNftFlowState.ts#useNftFlowState` → `packages/shared/src/hooks/useNftTransfer.ts#useNftTransfer` → `packages/shared/src/blockchain/solana/prepared-transactions.ts#signAndSendPreparedSolanaTransactions` → `packages/shared/src/core/broadcast/solana.ts#signAndSendSolanaTransaction` | check |
| Steps, solana | `packages/shared/src/hooks/useNftFlowState.ts#useNftFlowState` → `packages/shared/src/hooks/useNftBurn.ts#useNftBurn` → `packages/shared/src/blockchain/solana/prepared-transactions.ts#signAndSendPreparedSolanaTransactions` → `packages/shared/src/core/broadcast/solana.ts#signAndSendSolanaTransaction` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | `GET /v1/solana-{env}/nft`, `POST /v1/solana-{env}/nft/{mintAddress}`, `POST /v1/solana-{env}/nft/{mintAddress}/transfer`, `POST /v1/events` | check |
| Node reads | `fetchMaybeAddressLookupTable`, `getAccountInfo`, `getBalance`, `getEpochInfo`, `getLatestBlockhash`, `getMultipleAccounts`, `getSignatureStatuses`, `getSlot`, `getTokenAccountsByOwner`, `sendTransaction`, `simulateTransaction` | check |
| Walk also starts at | `packages/shared/src/hooks/useAddressValidation.ts#useAddressValidation` | check |
| Why it reads the node | The recipient step asks the node whether the address holds anything, as Send does. A burn that needs a lookup table first reads the account's SOL balance; after each table step lands, the device reads the table again until it holds every address and is ready to use. Each transaction gets a fresh blockhash before signing, is broadcast, and the device asks whether it landed. getMultipleAccounts and simulateTransaction run only for a swap's extra check, which an NFT transaction never asks for. | reviewer |
| Hand-off | `packages/shared/src/hooks/useNftFlowState.ts#useNftFlowState` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getCredit`, wired in `packages/shared/src/blockchain/solana/solana-account.ts` | check |
| Hand-off | `packages/shared/src/hooks/useAddressValidation.ts#useAddressValidation` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.validateDestinationAccount`, wired in `packages/shared/src/blockchain/solana/solana-account.ts` | check |
| Hand-offs as calls made at run time | each hand-off: the first symbol calls the second while the app runs | reviewer |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| The address of the account on screen and its network, asking for the NFTs it holds, 100 at a time and page after page (at most 25 pages); whether NFTs the backend marks as spam are included (sent only when they are); and the platform the app runs on. The answer carries each NFT's name, description, traits and the address of its image. The app then loads each image directly from that address, never through a Salmon server, so the server that hosts it sees the device's internet address. Its creator chose that server, and anyone can send an NFT to any wallet, so an image address made for one wallet lets its server link that wallet to the device. Images kept on IPFS or Arweave (shared storage networks) load through the public gateways ipfs.filebase.io and arweave.net; only https addresses are loaded, and a few known dead hosts are skipped. | Salmon backend | reviewer (what), check (to) |
| To send, the NFT's mint address (its identifier on the chain), the owner's address and the recipient's address; to burn, the mint address and the owner's address. The backend answers with the transaction unsigned, sometimes preceded by steps that build a lookup table (a helper account a large transaction needs). The backend never receives the key or the signed transaction. | Salmon backend | reviewer (what), check (to) |
| Only with the user's analytics consent, the events nft_viewed (the chain family) when an NFT is opened and nft_sent (the chain family and whether the send succeeded), with the install's random id, the session id, the platform and the app version; nft_viewed carries its time, nft_sent only the day. Never the mint, the name or the recipient. A send whose outcome is unknown reports nothing, and a burn reports nothing. | Salmon backend | reviewer (what), check (to) |
| The recipient's address or domain name, to check the recipient; then each transaction the backend built, only after the device checked that it is paid by this account, uses only the programs an NFT transfer, a burn or a lookup table needs, and moves only that NFT to that recipient (for a burn, destroys only that NFT); beyond that, the transaction may withdraw an approval given over one of this account's token accounts and close one of them, whose deposit returns to this account. The private key never leaves the device; on a Seeker whose key lives in Seed Vault, Seed Vault signs. | Solana node chosen by the backend | reviewer (what), check (to) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `SETTINGS` | `showUnverifiedTokens` | read | Whether NFTs the backend marks as spam are asked for and listed. | check (key), reviewer (the rest) |
| `UNCONFIRMED_PHRASES` | - | read-write | The wallets whose recovery phrase check was skipped; their first send or burn waits for the check, and passing it removes the wallet from the list. | check (key), reviewer (the rest) |
| `PENDING_TRANSACTIONS` | - | read-write | A send or burn whose outcome is unknown, so the banner keeps following its signature after the app closes. | check (key), reviewer (the rest) |

In memory only (reviewer): The NFT list is kept in memory only, never written to storage, for up to 24 hours after a screen last showed it. Opening the grid or an NFT asks the backend again only for a list older than 15 seconds, and so does the app or the browser window coming back to the front; pull-to-refresh on mobile and Retry ask again at once. After a send or a burn the NFT leaves the list at once and stays hidden for 2 minutes while the backend catches up; the list is asked for again at once, and again when the account's balance shows the change, checked every 2.5 seconds for up to 20 seconds. The choice to show NFTs hidden as spam is kept in memory only and ends when the app closes. The recipient, the prepared burn and the receipt are kept in memory only and dropped when the user leaves the NFT or finishes.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- The first page of the list cannot be loaded, after one automatic retry. → "Your collectibles couldn't be loaded right now." with Retry, never an empty wallet. Copy: `collectibles.load_error` "Your collectibles couldn't be loaded right now.", `actions.retry` "Retry"
- A later page fails after earlier ones arrived. → The NFTs that arrived are listed under a warning that some could not be loaded, with Retry. Copy: `collectibles.partial_error` "Some of your collectibles could not be loaded. Pull to refresh to try again.", `actions.retry` "Retry"
- The backend answers that the account holds no NFT. → "No Collectibles", with a line saying they will appear once some arrive. Copy: `nft.emptyTitle` "No Collectibles", `nft.emptySubtitle` "Your NFTs and Ordinals will appear here once you receive some"
- The backend left NFTs out of the list as spam, and the setting that lists them is off. → The grid ends with a line that says how many are hidden as spam and shows them when pressed; the line then says how many on screen are marked as spam and hides them again. The choice lasts until the app closes and does not change the setting. Copy: `collectibles.spam_hidden_one` "{{count}} hidden as spam · Show", `collectibles.spam_hidden_other` "{{count}} hidden as spam · Show", `collectibles.spam_shown_one` "Showing {{count}} marked as spam · Hide", `collectibles.spam_shown_other` "Showing {{count}} marked as spam · Hide" Shown on a device by `apps/mobile/.maestro/flows/faults/nft/hidden-as-spam.yaml`, `apps/extension/.playwright/tests/fault-nft-hidden-as-spam.spec.ts`.
- On mobile, the NFT opened is not in the list the account holds. → A notice says the NFT was not found, with no Send or Burn. Copy: `nft.notFound` "NFT not found. Please navigate from your collection."
- The NFT's issuer locked it to the wallet. → Send and Burn are not offered; a notice says it cannot be sent or burned. Copy: `nft.detail.frozen` "Its issuer locked this NFT to your wallet: it cannot be sent or burned."
- The account is watch-only and cannot sign. → Send and Burn are not offered.
- A send fails before it is broadcast or the network refuses it, the backend answers that the wallet no longer holds the NFT, or the transaction the backend built does more than the device allows. → The review shows the reason under it and Send can be pressed again; when the wallet no longer holds the NFT, it leaves the list. Copy: `transaction.errors.nftNotOwned` "This NFT is no longer in your wallet. We've removed it from your list.", `transaction.errors.insufficientFeeSol` "You need a small amount of SOL to pay the network fee. Add SOL to this account and try again.", `transaction.errors.programRejected` "The program refused this transaction. Nothing was sent.", `transaction.errors.expired` "The network took too long to confirm. Try again.", `transaction.errors.networkBusy` "The network is congested or the node did not answer. Try again in a moment.", `transaction.errors.generic` "The transaction failed. Please try again."
- A send or a burn was broadcast but the network could not be asked whether it landed. → The review says the transaction may already be on its way and does not let it be confirmed again while it stays open; the banner follows the signature until the network answers. Copy: `transaction.errors.broadcastUnknown` "We could not confirm the broadcast. Your transaction may already be on its way — check your activity before sending again."
- The burn cannot be prepared, the account holds too little SOL for the lookup table's rent, or signing or broadcasting the burn fails. → The burn review shows the reason and Confirm stays disabled; going back and choosing Burn again prepares a new one. When the wallet no longer holds the NFT, it leaves the list. Copy: `nft.burn.insufficientFeeSol` "Insufficient SOL balance to cover burn transaction fees.", `transaction.errors.nftNotOwned` "This NFT is no longer in your wallet. We've removed it from your list.", `transaction.errors.insufficientFeeSol` "You need a small amount of SOL to pay the network fee. Add SOL to this account and try again.", `transaction.errors.programRejected` "The program refused this transaction. Nothing was sent.", `transaction.errors.expired` "The network took too long to confirm. Try again.", `transaction.errors.networkBusy` "The network is congested or the node did not answer. Try again in a moment.", `transaction.errors.generic` "The transaction failed. Please try again."

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
