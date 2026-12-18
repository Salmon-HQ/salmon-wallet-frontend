# payments

Generated from `packages/shared/src/powerups/payments/payments.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Lets the user ask for a USDC payment by showing a payment code, and watches the Solana network to know when it was paid. The code and the copied link carry the wallet address, the amount and the name the user gave the account, so whoever scans or receives them reads that name. It builds and signs no transaction itself; its Pay button opens the wallet's Send screen, where a payment is made.

## Where it starts

The screens are the files outside the Powerup's folder that use one of its hooks or components; the check finds them in the code and walks them as the Powerup's code.

| App | Screen | Checked by |
| --- | --- | --- |
| Mobile app | `apps/mobile/src/components/PaymentsScreen/PaymentsHistorySheet.tsx` | check |
| Mobile app | `apps/mobile/src/components/PaymentsScreen/PaymentsScreen.tsx` | check |
| Browser extension | `packages/ui/src/components/PaymentsPage/PaymentsHistoryPage.tsx` | check |
| Browser extension | `packages/ui/src/components/PaymentsPage/PaymentsPage.tsx` | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["payments Powerup, packages/shared/src/powerups/payments/"]
  n2["packages/shared/src/hooks/useBalance.ts#fetchSolanaBalance"]
  n3["packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getBalance"]
  n4["packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.fetchSolanaBalance"]
  n5["packages/shared/src/api/services/solana.ts#fetchSolanaAccountBalance"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/solana-{env}/account/{address}/balance"}}
    u1{{"POST /v1/events"}}
  end
  subgraph g1["Solana node chosen by the backend"]
    u2{{"getSignaturesForAddress"}}
    u3{{"getTransaction"}}
  end
  d0[("POWERUP_STATE, field payments")]
  d1[("HIDDEN_BALANCE")]
  f0[/"The form explains it and asks for nothing."/]
  f1[/"The user is asked to try again."/]
  f2[/"The request keeps its last known state and says the network could not be checked; watching continues."/]
  a0 --> n1
  a1 --> n1
  n1 --> n2
  n2 -.->|"handed over at run time, wired in packages/shared/src/blockchain/solana/solana-account.ts"| n3
  n3 --> n4
  n4 -.->|"handed over at run time, wired in packages/shared/src/api/services/solana.ts"| n5
  n5 --> u0
  n1 --> u1
  n1 --> u2
  n1 --> u3
  n1 -.->|"read-write"| d0
  n1 -.->|"read"| d1
  n1 -.->|"USDC is not offered on the active network."| f0
  n1 -.->|"Creating the request fails."| f1
  n1 -.->|"The Solana node does not answer while a request is being watched."| f2
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | powerup | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet`, from the manifest | check |
| Permissions | `address`, from the manifest | check |
| Endpoints | none, from the manifest | check |
| Programs | none, from the manifest | check |
| Requires | none, from the manifest | check |
| Backend routes | `GET /v1/solana-{env}/account/{address}/balance`, `POST /v1/events` | check |
| Node reads | `getSignaturesForAddress`, `getTransaction` | check |
| Why it reads the node | Each request has its own reference key. While an unpaid request is open on screen, every 5 seconds the wallet asks the Solana node which transactions mention its key, then reads the matching transactions, oldest first and at most 60 per round, to confirm that at least the requested amount arrived and who paid (a payment in several parts is not recognised); each round goes on from the last transaction the one before ruled out, and when the list is longer than one round can walk (10,000 entries) the next rounds go on down it from where that one stopped, so transactions that only mention the key delay a payment by the rounds it takes to read through them and do not hide it; a round is skipped while the previous answer is still on its way. When the payments screen opens, it checks every unpaid request once from the beginning, one after another, leaving out those that expired more than 7 days ago. A payment that arrives after the request's deadline still counts and is shown as paid after it expired. | reviewer |
| Hand-off | `packages/shared/src/hooks/useBalance.ts#fetchSolanaBalance` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getBalance`, wired in `packages/shared/src/blockchain/solana/solana-account.ts` | check |
| Hand-off | `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.fetchSolanaBalance` → `packages/shared/src/api/services/solana.ts#fetchSolanaAccountBalance`, wired in `packages/shared/src/api/services/solana.ts` | check |
| Hand-offs as calls made at run time | each hand-off: the first symbol calls the second while the app runs | reviewer |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| The wallet address and the network, with the platform the app runs on, asking for the account's whole balance, of which only the price of the USDC the wallet holds is used, to turn the amount typed into the line that shows it in the user's currency. Without that price, the balance failing to load included, the line counts one USDC as one US dollar. | Salmon backend | reviewer (what), check (to) |
| Only when the user accepted analytics, an event saying a request was created or paid, with the install's random id, a session id, the platform and the app version, and the time it happened (only the day for a paid request). No address and no amount. | Salmon backend | reviewer (what), check (to) |
| The reference key of each open request, and the signatures of the transactions that mention it. | Solana node chosen by the backend | reviewer (what), check (to) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `POWERUP_STATE` | `payments` | read-write | The requests this wallet made on this network (amount, note, reference key, expiry, status, who paid, the last transaction a check ruled out and how far down a long list the last check got), kept on the device only. | check (key), reviewer (the rest) |
| `HIDDEN_BALANCE` | - | read | Whether the user chose to hide balances. The shared balance reader loads it; this Powerup does not change it. | check (key), reviewer (the rest) |

In memory only (reviewer): nothing declared.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- USDC is not offered on the active network. → The form explains it and asks for nothing. Copy: `payments.errors.usdcUnavailable` "USDC isn't available on this network."
- Creating the request fails. → The user is asked to try again. Copy: `payments.errors.createFailed` "Couldn't create the request. Try again."
- The Solana node does not answer while a request is being watched. → The request keeps its last known state and says the network could not be checked; watching continues. Copy: `payments.status.checkFailed` "Couldn't check the network. Showing the last known state."

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
