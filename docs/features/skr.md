# skr

Generated from `packages/shared/src/powerups/skr/skr.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Shows what the wallet holds in Solana Mobile's SKR staking (staked, earned, guardian and payout history) beside SKR's price and chart. It reads from the Salmon backend only and builds and signs nothing.

## Where it starts

The screens are the files outside the Powerup's folder that use one of its hooks or components; the check finds them in the code and walks them as the Powerup's code.

| App | Screen | Checked by |
| --- | --- | --- |
| Mobile app | `apps/mobile/src/components/SkrScreen/SkrScreen.tsx` | check |
| Browser extension | `packages/ui/src/components/SkrPage/SkrPage.tsx` | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["skr Powerup, packages/shared/src/powerups/skr/"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/chart/{coinId}"}}
    u1{{"GET /v1/chart/{platform}/contract/{address}"}}
    u2{{"GET /v1/coin/{coinId}"}}
    u3{{"GET /v1/coin/{platform}/contract/{address}"}}
    u4{{"GET /v1/solana-{env}/skr/stake"}}
  end
  f0[/"The tab shows an error in place of the position, with a button to try again."/]
  f1[/"The chart says it could not load its data; the staking position still shows."/]
  a0 --> n1
  a1 --> n1
  n1 --> u0
  n1 --> u1
  n1 --> u2
  n1 --> u3
  n1 --> u4
  n1 -.->|"The staking position cannot be read."| f0
  n1 -.->|"SKR's market data cannot be read and no price series is on screen yet."| f1
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | powerup | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, from the manifest | check |
| Permissions | `address`, from the manifest | check |
| Endpoints | none, from the manifest | check |
| Programs | none, from the manifest | check |
| Requires | `seed-vault`, from the manifest | check |
| Backend routes | `GET /v1/chart/{coinId}`, `GET /v1/chart/{platform}/contract/{address}`, `GET /v1/coin/{coinId}`, `GET /v1/coin/{platform}/contract/{address}`, `GET /v1/solana-{env}/skr/stake` | check |
| Node reads | none | check |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| The wallet address, to read its SKR staking position on Solana mainnet; SKR's market id and mint address, with the chosen period and the currency, to read its price, chart and supply. Every request carries the platform the app runs on. | Salmon backend | reviewer (what), check (to) |

## On the device

Nothing is stored on the device.

In memory only (reviewer): nothing declared.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- The staking position cannot be read. → The tab shows an error in place of the position, with a button to try again. Copy: `skr.error.title` "Could not load your SKR.", `actions.retry` "Retry"
- SKR's market data cannot be read and no price series is on screen yet. → The chart says it could not load its data; the staking position still shows. Copy: `token.chart.loadError` "Couldn't load chart data"

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
