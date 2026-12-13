# staking

Generated from `packages/shared/src/hooks/staking.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Shows what the active Solana account has staked (handed to a validator, or to Solana Mobile's SKR staking, to earn rewards) as a Staking section under Home's tokens, adds its US-dollar value to Home's total and to each wallet's total on the wallets screen, and lists each stake account with its validator, state and recent rewards; it only reads from the Salmon backend and offers no way to stake or unstake. Pressing Staked SKR opens the SKR Powerup, or its entry in the catalogue to install it, and that Powerup's own contract describes it. Home's total, and each wallet's total on the wallets screen, wait for the staking answers, so a total never shows without what is staked and then jumps.

## Where it starts

The check proves each screen reaches the first step of a chain.

| App | Screen | Checked by |
| --- | --- | --- |
| Browser extension | `apps/extension/src/pages/home/HomePage.tsx`, page `home` | check |
| Mobile app | `apps/mobile/app/(app)/(tabs)/index.tsx`, also starts it | check |
| Mobile app | `apps/mobile/app/(app)/staking.tsx`, also starts it | check |
| Mobile app | `apps/mobile/app/(app)/wallets.tsx`, also starts it | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["packages/shared/src/hooks/useStaking.ts#useHomeStaking"]
  n2["packages/shared/src/hooks/useStaking.ts#useStaking"]
  n3["packages/shared/src/api/services/staking.ts#getStakeAccounts"]
  n4["packages/shared/src/api/services/staking.ts#getSkrStake"]
  n5["packages/shared/src/hooks/useStaking.ts#useStakeAccountsScreen"]
  n6["packages/shared/src/hooks/useWalletTotals.ts#useWalletTotals"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/solana-{env}/account/{address}/stakes"}}
    u1{{"GET /v1/solana-{env}/skr/stake"}}
  end
  d0[("HIDDEN_BALANCE")]
  f0[/"No message; the Staking section leaves out what could not be read and the total adds nothing for it, so the token list and the rest of the total still show."/]
  f1[/"The staked row shows its amount without a dollar value and adds nothing to the total; under Home's total, and under the wallets screen's total when it happens to a wallet counted there, a line says #quot;Price unavailable: staking isn't included#quot;."/]
  f2[/"#quot;Could not load the stake accounts.#quot; with Retry."/]
  f3[/"The stake accounts screen says #quot;This wallet has no stake accounts.#quot;; Home shows no Staked SOL row."/]
  a0 --> n1
  a0 --> n5
  a0 --> n6
  a1 --> n1
  a1 --> n5
  a1 --> n6
  n1 --> n2
  n2 --> n3
  n2 --> n4
  n5 --> n3
  n6 --> n3
  n6 --> n4
  n3 --> u0
  n2 --> u0
  n6 --> u0
  n2 --> u1
  n4 --> u1
  n6 --> u1
  n1 -.->|"read"| d0
  n1 -.->|"A staking read fails on Home or on the wallets screen."| f0
  n1 -.->|"The backend has no US-dollar price for SOL or SKR."| f1
  n1 -.->|"On the stake accounts screen, no answer is held and the read fails after the automatic retries."| f2
  n1 -.->|"The account manages no stake account."| f3
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet` | check |
| Steps, solana | `packages/shared/src/hooks/useStaking.ts#useHomeStaking` → `packages/shared/src/hooks/useStaking.ts#useStaking` → `packages/shared/src/api/services/staking.ts#getStakeAccounts` | check |
| Steps, solana | `packages/shared/src/hooks/useStaking.ts#useHomeStaking` → `packages/shared/src/hooks/useStaking.ts#useStaking` → `packages/shared/src/api/services/staking.ts#getSkrStake` | check |
| Steps, solana | `packages/shared/src/hooks/useStaking.ts#useStakeAccountsScreen` → `packages/shared/src/api/services/staking.ts#getStakeAccounts` | check |
| Steps, solana | `packages/shared/src/hooks/useWalletTotals.ts#useWalletTotals` → `packages/shared/src/api/services/staking.ts#getStakeAccounts` | check |
| Steps, solana | `packages/shared/src/hooks/useWalletTotals.ts#useWalletTotals` → `packages/shared/src/api/services/staking.ts#getSkrStake` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | `GET /v1/solana-{env}/account/{address}/stakes`, `GET /v1/solana-{env}/skr/stake` | check |
| Node reads | none | check |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| The address of the account on screen and its network, asking for the stake accounts it manages; on the main Solana network, the same address asking for its SKR staking; and the platform the app runs on. The wallets screen asks the same for every wallet's address at once, so the backend receives the addresses of all the user's wallets together, from one device. Only on Solana; a watch-only wallet is asked for too. Nothing is built or signed, and no key leaves the device. | Salmon backend | reviewer (what), check (to) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `HIDDEN_BALANCE` | - | read | Whether amounts are hidden; the staked rows on Home hide theirs too. | check (key), reviewer (the rest) |

In memory only (reviewer): What is staked is kept in memory only, never written to storage, for up to 24 hours after a screen last showed it. Opening a screen, or the app or the browser window coming back to the front, asks again only for an answer older than 5 minutes, because stakes and rewards change once an epoch (about two days); pull-to-refresh on mobile Home does not ask again. Retry on the stake accounts screen asks again at once. Each request gives up after 15 seconds.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- A staking read fails on Home or on the wallets screen. → No message; the Staking section leaves out what could not be read and the total adds nothing for it, so the token list and the rest of the total still show.
- The backend has no US-dollar price for SOL or SKR. → The staked row shows its amount without a dollar value and adds nothing to the total; under Home's total, and under the wallets screen's total when it happens to a wallet counted there, a line says "Price unavailable: staking isn't included". Copy: `staking.unpriced_total` "Price unavailable: staking isn't included" Shown on a device by `apps/mobile/.maestro/flows/faults/staking/unpriced-total.yaml`.
- On the stake accounts screen, no answer is held and the read fails after the automatic retries. → "Could not load the stake accounts." with Retry. Copy: `staking.detail.error` "Could not load the stake accounts.", `actions.retry` "Retry"
- The account manages no stake account. → The stake accounts screen says "This wallet has no stake accounts."; Home shows no Staked SOL row. Copy: `staking.detail.empty` "This wallet has no stake accounts."

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
