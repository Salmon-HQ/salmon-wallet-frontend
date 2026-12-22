# balance

Generated from `packages/shared/src/hooks/balance.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Shows on Home what the active account holds on the network on screen, each token with its amount and the US-dollar value the backend attaches to it, the total and its change over 24 hours; on a test network only the native coin is priced. The conversion of those values into the user's chosen currency is the currency contract's; adding what the wallet has staked to the total is the staking contract's.

## Where it starts

The check proves each screen reaches the first step of a chain.

| App | Screen | Checked by |
| --- | --- | --- |
| Mobile app | `apps/mobile/app/(app)/(tabs)/index.tsx`, route `/` | check |
| Browser extension | `apps/extension/src/pages/home/HomePage.tsx`, page `home` | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["packages/shared/src/hooks/useBalance.ts#useBalance"]
  n2["packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getBalance"]
  n3["packages/shared/src/api/services/solana.ts#fetchSolanaAccountBalance"]
  n4["packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.getBalance"]
  n5["packages/shared/src/api/services/bitcoin.ts#fetchBitcoinAccountBalance"]
  n6["packages/shared/src/hooks/useAccountActivity.ts#useAccountActivity"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/solana-{env}/account/{address}/balance"}}
    u1{{"GET /v1/bitcoin-{env}/account/{address}/balance"}}
  end
  subgraph g1["Solana node chosen by the backend"]
    u2{{"logsNotifications"}}
  end
  d0[("HIDDEN_BALANCE")]
  d1[("SETTINGS, field showUnverifiedTokens")]
  d2[("SETTINGS, field tokenList")]
  f0[/"In place of the token list, #quot;Your tokens couldn't be loaded right now.#quot; with Retry."/]
  f1[/"The held amounts stay on screen under the warning #quot;Some balances couldn't be loaded. Shown data may be incomplete.#quot;"/]
  f2[/"#quot;No tokens found#quot;, with #quot;Your tokens will appear here once you receive some#quot;."/]
  a0 --> n1
  a1 --> n1
  n1 -.->|"handed over at run time, wired in packages/shared/src/blockchain/solana/solana-account.ts"| n2
  n2 -.->|"handed over at run time, wired in packages/shared/src/api/services/solana.ts"| n3
  n1 -.->|"handed over at run time, wired in packages/shared/src/blockchain/bitcoin/factory.ts"| n4
  n4 -.->|"handed over at run time, wired in packages/shared/src/api/services/bitcoin.ts"| n5
  n3 --> u0
  n5 --> u1
  n6 --> u2
  n1 -.->|"read-write"| d0
  n1 -.->|"read"| d1
  n1 -.->|"read"| d2
  n1 -.->|"No balance is held for the account and network, and the request fails after one automatic retry."| f0
  n1 -.->|"A balance is held and asking again fails."| f1
  n1 -.->|"On Solana, the backend answers that the account holds no token."| f2
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet`, `bitcoin-mainnet`, `bitcoin-testnet` | check |
| Steps, solana | `packages/shared/src/hooks/useBalance.ts#useBalance` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getBalance` → `packages/shared/src/api/services/solana.ts#fetchSolanaAccountBalance` | check |
| Steps, bitcoin | `packages/shared/src/hooks/useBalance.ts#useBalance` → `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.getBalance` → `packages/shared/src/api/services/bitcoin.ts#fetchBitcoinAccountBalance` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | `GET /v1/solana-{env}/account/{address}/balance`, `GET /v1/bitcoin-{env}/account/{address}/balance` | check |
| Node reads | `logsNotifications` | check |
| Walk also starts at | `packages/shared/src/hooks/useAccountActivity.ts#useAccountActivity` | check |
| Why it reads the node | On Solana, Home keeps one subscription open with the node for every transaction that mentions the address; each notification asks the backend for the balance again. | reviewer |
| Hand-off | `packages/shared/src/hooks/useBalance.ts#useBalance` → `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getBalance`, wired in `packages/shared/src/blockchain/solana/solana-account.ts` | check |
| Hand-off | `packages/shared/src/blockchain/solana/solana-read-account.ts#SolanaReadAccount.getBalance` → `packages/shared/src/api/services/solana.ts#fetchSolanaAccountBalance`, wired in `packages/shared/src/api/services/solana.ts` | check |
| Hand-off | `packages/shared/src/hooks/useBalance.ts#useBalance` → `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.getBalance`, wired in `packages/shared/src/blockchain/bitcoin/factory.ts` | check |
| Hand-off | `packages/shared/src/blockchain/bitcoin/bitcoin-account.ts#BitcoinAccount.getBalance` → `packages/shared/src/api/services/bitcoin.ts#fetchBitcoinAccountBalance`, wired in `packages/shared/src/api/services/bitcoin.ts` | check |
| Hand-offs as calls made at run time | each hand-off: the first symbol calls the second while the app runs | reviewer |
| Not offered | An Ethereum balance path exists in the code, but the backend serves balances only for Solana and Bitcoin. The backend also serves Solana's testnet, which the wallet does not offer. | reviewer |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| The address of the account on screen and its network, asking for its balance with each token's logo; on Solana, whether unverified tokens are included (sent only when they are); and the platform the app runs on. When Home opens, the same request for each other network of the wallet whose balance is not held yet. Each token's logo then loads directly from the image address in the answer, which on Solana is the one the token's creator published, on any host. | Salmon backend | reviewer (what), check (to) |
| The address, inside the subscription to transactions that mention it (Solana only). | Solana node chosen by the backend | reviewer (what), check (to) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `HIDDEN_BALANCE` | - | read-write | Whether amounts are hidden; the user's choice is stored and read again when Home opens. | check (key), reviewer (the rest) |
| `SETTINGS` | `showUnverifiedTokens` | read | Whether tokens the backend marks as unverified are asked for and listed. | check (key), reviewer (the rest) |
| `SETTINGS` | `tokenList` | read | How many tokens Home lists and from what value; the rest fold under one row. | check (key), reviewer (the rest) |

In memory only (reviewer): Balances are kept in memory only, never written to storage, for up to 24 hours after the screen last showed them. Home asks the backend again each time it opens, even when it holds a balance; when the app or the browser window comes back to the front, it asks again only for a balance older than 15 seconds. Pull-to-refresh on mobile and Retry ask again at once. On Solana, activity the node reports asks again 1.5 seconds later, and again 8 and 25 seconds after that, while the backend catches up.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- No balance is held for the account and network, and the request fails after one automatic retry. → In place of the token list, "Your tokens couldn't be loaded right now." with Retry. Copy: `wallet.tokens_load_error` "Your tokens couldn't be loaded right now.", `actions.retry` "Retry"
- A balance is held and asking again fails. → The held amounts stay on screen under the warning "Some balances couldn't be loaded. Shown data may be incomplete." Copy: `wallet.partial_load_error` "Some balances couldn't be loaded. Shown data may be incomplete."
- On Solana, the backend answers that the account holds no token. → "No tokens found", with "Your tokens will appear here once you receive some". Copy: `wallet.no_tokens_found` "No tokens found", `wallet.tokens_empty_subtitle` "Your tokens will appear here once you receive some"

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
