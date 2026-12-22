# transaction-history

Generated from `packages/shared/src/hooks/transaction-history.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Shows the wallet's past transactions for the active account and network, a page at a time, and on Solana refreshes them when the network reports new activity for the address. When a page arrives with no rows because every transaction on it was left out (received unverified tokens, and token accounts closed for their deposit, which the backend leaves out), the wallet asks for the next page on its own until one has rows or the history ends, for at most ten pages in a row.

## Where it starts

The check proves each screen reaches the first step of a chain.

| App | Screen | Checked by |
| --- | --- | --- |
| Mobile app | `apps/mobile/app/(app)/activity.tsx`, route `/activity` | check |
| Browser extension | `apps/extension/src/pages/home/HomePage.tsx`, page `activity` | check |
| Mobile app | `apps/mobile/app/(app)/send/index.tsx`, also starts it | check |
| Browser extension | `packages/ui/src/components/SendPage/StepRecipient.tsx`, also starts it | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["packages/shared/src/hooks/useTransactions.ts#useTransactions"]
  n2["packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getRecentTransactions"]
  n3["packages/shared/src/blockchain/solana/transactions.ts#getRecentTransactions"]
  n4["packages/shared/src/api/services/solana.ts#getSolanaTransactions"]
  n5["packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.getRecentTransactions"]
  n6["packages/shared/src/api/services/bitcoin.ts#fetchBitcoinAccountRecentTransactions"]
  n7["packages/shared/src/hooks/useAccountActivity.ts#useAccountActivity"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/solana-{env}/account/{address}/transactions"}}
    u1{{"GET /v1/bitcoin-{env}/account/{address}/transactions"}}
  end
  subgraph g1["Solana node chosen by the backend"]
    u2{{"logsNotifications"}}
  end
  d0[("SETTINGS, field showUnverifiedTokens")]
  d1[("CONTACTS")]
  d2[("HIDDEN_BALANCE")]
  f0[/"An empty list, with no error."/]
  f1[/"#quot;Failed to load transactions#quot; in place of the list, with #quot;Tap to retry#quot;. On Solana, a failure other than a dropped connection is also written to the app log."/]
  a0 --> n1
  a1 --> n1
  n1 -.->|"handed over at run time, wired in packages/shared/src/blockchain/solana/solana-account.ts"| n2
  n2 --> n3
  n3 -.->|"handed over at run time, wired in packages/shared/src/api/services/solana.ts"| n4
  n1 -.->|"handed over at run time, wired in packages/shared/src/blockchain/bitcoin/factory.ts"| n5
  n5 -.->|"handed over at run time, wired in packages/shared/src/api/services/bitcoin.ts"| n6
  n4 --> u0
  n6 --> u1
  n7 --> u2
  n1 -.->|"read"| d0
  n1 -.->|"read"| d1
  n1 -.->|"read"| d2
  n1 -.->|"On Solana, the backend answers #quot;not found#quot; for the address."| f0
  n1 -.->|"Any other failure of the request, on either chain; on Bitcoin, #quot;not found#quot; too."| f1
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet`, `bitcoin-mainnet`, `bitcoin-testnet` | check |
| Steps, solana | `packages/shared/src/hooks/useTransactions.ts#useTransactions` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getRecentTransactions` → `packages/shared/src/blockchain/solana/transactions.ts#getRecentTransactions` → `packages/shared/src/api/services/solana.ts#getSolanaTransactions` | check |
| Steps, bitcoin | `packages/shared/src/hooks/useTransactions.ts#useTransactions` → `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.getRecentTransactions` → `packages/shared/src/api/services/bitcoin.ts#fetchBitcoinAccountRecentTransactions` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | `GET /v1/solana-{env}/account/{address}/transactions`, `GET /v1/bitcoin-{env}/account/{address}/transactions` | check |
| Node reads | `logsNotifications` | check |
| Walk also starts at | `packages/shared/src/hooks/useAccountActivity.ts#useAccountActivity` | check |
| Why it reads the node | On Solana, Home keeps one subscription open with the node for every transaction that mentions the address; each notification refreshes the history. | reviewer |
| Hand-off | `packages/shared/src/hooks/useTransactions.ts#useTransactions` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getRecentTransactions`, wired in `packages/shared/src/blockchain/solana/solana-account.ts` | check |
| Hand-off | `packages/shared/src/blockchain/solana/transactions.ts#getRecentTransactions` → `packages/shared/src/api/services/solana.ts#getSolanaTransactions`, wired in `packages/shared/src/api/services/solana.ts` | check |
| Hand-off | `packages/shared/src/hooks/useTransactions.ts#useTransactions` → `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.getRecentTransactions`, wired in `packages/shared/src/blockchain/bitcoin/factory.ts` | check |
| Hand-off | `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.getRecentTransactions` → `packages/shared/src/api/services/bitcoin.ts#fetchBitcoinAccountRecentTransactions`, wired in `packages/shared/src/api/services/bitcoin.ts` | check |
| Hand-offs as calls made at run time | each hand-off: the first symbol calls the second while the app runs | reviewer |
| Not offered | An Ethereum history path exists in the code, but the backend offers no Ethereum network and serves no Ethereum history route. | reviewer |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| The address and the network, the page size, the cursor of the next page, on Solana whether unverified tokens are shown (sent only when they are), and the platform the app runs on. Each row's logo then loads directly from the image address in the answer, which is the one the token's or NFT's creator published, on any host; a Bitcoin row's logo loads from GitHub's raw file host. | Salmon backend | reviewer (what), check (to) |
| The address, inside the subscription to transactions that mention it (Solana only). | Solana node chosen by the backend | reviewer (what), check (to) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `SETTINGS` | `showUnverifiedTokens` | read | Whether transactions made only of unverified tokens are shown. | check (key), reviewer (the rest) |
| `CONTACTS` | - | read | The address book, to name the other side of a row. | check (key), reviewer (the rest) |
| `HIDDEN_BALANCE` | - | read | Whether amounts are hidden; when they are, the rows hide them too. | check (key), reviewer (the rest) |

In memory only (reviewer): Pages of history are kept in memory only, never written to storage, for up to 24 hours after the screen last showed them; for 60 seconds after a load, opening the screen again shows them without asking the backend.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- On Solana, the backend answers "not found" for the address. → An empty list, with no error.
- Any other failure of the request, on either chain; on Bitcoin, "not found" too. → "Failed to load transactions" in place of the list, with "Tap to retry". On Solana, a failure other than a dropped connection is also written to the app log. Copy: `transactions.loadError` "Failed to load transactions", `transactions.tapToRetry` "Tap to retry" Shown on a device by `apps/mobile/.maestro/flows/faults/activity/load-error.yaml`.

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
