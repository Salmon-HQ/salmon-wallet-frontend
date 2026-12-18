# swap

Generated from `packages/shared/src/powerups/swap/swap.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Exchanges one Solana token for another. The Salmon backend builds the swap with the routing provider it chose, the wallet checks the build against what the user asked for and against the tokens' decimals on the Solana network, and the user reviews and signs it.

## Where it starts

The screens are the files outside the Powerup's folder that use one of its hooks or components; the check finds them in the code and walks them as the Powerup's code.

| App | Screen | Checked by |
| --- | --- | --- |
| Mobile app | `apps/mobile/src/components/SwapScreen/SwapScreen.tsx` | check |
| Browser extension | `packages/ui/src/components/SwapPage/SwapPage.tsx` | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["swap Powerup, packages/shared/src/powerups/swap/"]
  n2["packages/shared/src/hooks/useBalance.ts#fetchSolanaBalance"]
  n3["packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getBalance"]
  n4["packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.fetchSolanaBalance"]
  n5["packages/shared/src/api/services/solana.ts#fetchSolanaAccountBalance"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/solana-{env}/account/{address}/balance"}}
    u1{{"GET /v1/solana-{env}/ft/search"}}
    u2{{"GET /v1/solana-{env}/ft/swap/build"}}
    u3{{"GET /v1/solana-{env}/ft/verified"}}
    u4{{"POST /v1/events"}}
  end
  subgraph g1["Solana node chosen by the backend"]
    u5{{"getMultipleAccounts"}}
  end
  d0[("ANALYTICS_FIRST_SWAP")]
  d1[("HIDDEN_BALANCE")]
  f0[/"A warning says how much SOL is missing and the swap cannot be asked for."/]
  f1[/"The reason is shown under the form; nothing is signed."/]
  f2[/"The reason is shown under the form; nothing is signed."/]
  f3[/"The Powerup explains it is unavailable in place of the form; nothing is signed."/]
  f4[/"The Powerup says it is paused for maintenance; nothing is signed."/]
  f5[/"The reason is shown under the form; nothing is signed."/]
  f6[/"The user is asked to try again in a moment; nothing is signed."/]
  f7[/"The build is never shown for signing and the user is asked to try again."/]
  f8[/"The amount is cleared so the same swap is not sent twice, and the wallet says the outcome is not known yet."/]
  f9[/"The search shows no result; the verified list stays available."/]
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
  n1 --> u4
  n1 --> u5
  n1 -.->|"read-write"| d0
  n1 -.->|"read"| d1
  n1 -.->|"The wallet holds too little SOL for the network fee and the token accounts a swap opens (checked on the device before asking the backend)."| f0
  n1 -.->|"The backend refuses the token, the amount, or a price that moved past the slippage limit."| f1
  n1 -.->|"No route exists for this pair, or the backend's simulation says the transaction would fail."| f2
  n1 -.->|"The backend says the Powerup is not offered in this country or for this wallet."| f3
  n1 -.->|"The backend says the Powerup is paused or has nothing to build."| f4
  n1 -.->|"The backend says a value of the request is missing or wrong, or refuses a transaction it built itself."| f5
  n1 -.->|"The network is busy, the backend's provider is misconfigured or limited, or the request gets no answer."| f6
  n1 -.->|"The build does not match what the user asked for (another token, amount, decimals, fee or slippage), or any other build failure."| f7
  n1 -.->|"The swap was sent and its outcome is unknown."| f8
  n1 -.->|"The token search fails."| f9
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | powerup | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, from the manifest | check |
| Permissions | `address`, from the manifest | check |
| Endpoints | none, from the manifest | check |
| Programs | `COMPUTE_BUDGET_PROGRAM`, `ASSOCIATED_TOKEN_PROGRAM`, `SYSTEM_PROGRAM`, `TOKEN_PROGRAM`, `TOKEN_2022_PROGRAM`, `JUPITER_AGGREGATOR_PROGRAM`, `ZEROEX_SETTLER_PROGRAM`, from the manifest | check |
| Requires | none, from the manifest | check |
| Backend routes | `GET /v1/solana-{env}/account/{address}/balance`, `GET /v1/solana-{env}/ft/search`, `GET /v1/solana-{env}/ft/swap/build`, `GET /v1/solana-{env}/ft/verified`, `POST /v1/events` | check |
| Node reads | `getMultipleAccounts` | check |
| Why it reads the node | Before the user signs, the wallet reads the two token mints from the Solana node to learn their decimals, because neither the token lists nor the build may change how amounts are scaled. | reviewer |
| Hand-off | `packages/shared/src/hooks/useBalance.ts#fetchSolanaBalance` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getBalance`, wired in `packages/shared/src/blockchain/solana/solana-account.ts` | check |
| Hand-off | `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.fetchSolanaBalance` → `packages/shared/src/api/services/solana.ts#fetchSolanaAccountBalance`, wired in `packages/shared/src/api/services/solana.ts` | check |
| Hand-offs as calls made at run time | each hand-off: the first symbol calls the second while the app runs | reviewer |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| The wallet address, the token paid with, the token received and the amount, to build the swap; the text typed in the token search (three characters or more); the wallet address and the network, to read the balances the pay side lists. Every request carries the platform the app runs on. | Salmon backend | reviewer (what), check (to) |
| Only when the user accepted analytics, an event saying a swap was completed and whether it succeeded, and once per install an event for the first successful swap, with the install's random id, a session id, the platform, the app version and the day it happened. No address, token or amount. | Salmon backend | reviewer (what), check (to) |
| The addresses of the two token mints, to read their decimals. At signing, the wallet's own signing step, outside this Powerup, also sends that node the unsigned swap to try it out, reads the accounts the swap names, asks for a recent blockhash, sends the signed transaction and follows its confirmation; these name the wallet address and its token accounts. | Solana node chosen by the backend | reviewer (what), check (to) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `ANALYTICS_FIRST_SWAP` | - | read-write | Whether this install already reported its first completed swap. Read and set only when the user allowed analytics. | check (key), reviewer (the rest) |
| `HIDDEN_BALANCE` | - | read | Whether the user chose to hide balances. The shared balance reader loads it; this Powerup does not change it. | check (key), reviewer (the rest) |

In memory only (reviewer): nothing declared.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- The wallet holds too little SOL for the network fee and the token accounts a swap opens (checked on the device before asking the backend). → A warning says how much SOL is missing and the swap cannot be asked for. Copy: `swap.errors.insufficientSolFor` "You need {{amount}} more SOL to cover the network fee and the token accounts this swap opens."
- The backend refuses the token, the amount, or a price that moved past the slippage limit. → The reason is shown under the form; nothing is signed. Copy: `swap.errors.tokenNotSupported` "This token can't be swapped right now.", `swap.errors.slippageExceeded` "The price moved past your slippage tolerance before the swap could settle. Try again for a fresh quote.", `swap.errors.insufficientFunds` "You don't hold enough of this token for that amount.", `swap.errors.insufficientSol` "You need more SOL to cover the network fee and the token accounts this swap opens."
- No route exists for this pair, or the backend's simulation says the transaction would fail. → The reason is shown under the form; nothing is signed. Copy: `transaction.errors.noRoute` "No route is available for this pair right now. Try a different amount or token.", `transaction.errors.simulationFailed` "This transaction would fail on-chain, so it wasn't sent."
- The backend says the Powerup is not offered in this country or for this wallet. → The Powerup explains it is unavailable in place of the form; nothing is signed. Copy: `powerups.unavailable.region` "This Powerup isn't available in this region.", `powerups.unavailable.wallet` "This Powerup is not available for this wallet."
- The backend says the Powerup is paused or has nothing to build. → The Powerup says it is paused for maintenance; nothing is signed. Copy: `powerups.disabled.maintenance` "This Powerup is paused for maintenance. Check back soon."
- The backend says a value of the request is missing or wrong, or refuses a transaction it built itself. → The reason is shown under the form; nothing is signed. Copy: `transaction.errors.buildFailed` "Couldn't prepare the transaction. Try again."
- The network is busy, the backend's provider is misconfigured or limited, or the request gets no answer. → The user is asked to try again in a moment; nothing is signed. Copy: `transaction.errors.networkBusy` "The network is congested or the node did not answer. Try again in a moment."
- The build does not match what the user asked for (another token, amount, decimals, fee or slippage), or any other build failure. → The build is never shown for signing and the user is asked to try again. Copy: `swap.errors.buildFailed` "Couldn't prepare the swap. Try again."
- The swap was sent and its outcome is unknown. → The amount is cleared so the same swap is not sent twice, and the wallet says the outcome is not known yet. Copy: `transaction.errors.broadcastUnknown` "We could not confirm the broadcast. Your transaction may already be on its way — check your activity before sending again."
- The token search fails. → The search shows no result; the verified list stays available.

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
