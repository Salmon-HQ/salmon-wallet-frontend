# market-data

Generated from `packages/shared/src/hooks/market-data.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Shows a token's market on its detail screen, and Bitcoin's on Home's Bitcoin view, with figures the Salmon backend serves from the CoinGecko market data service; its price chart over a chosen period, the change over that period, its market figures (market capitalisation, 24-hour volume, supply) and its description; for Bitcoin also the price and 24-hour change on its row. The prices and 24-hour change in Home's token list come with the balance and are the balance contract's.

## Where it starts

The check proves each screen reaches the first step of a chain.

| App | Screen | Checked by |
| --- | --- | --- |
| Mobile app | `apps/mobile/app/(app)/token/[id].tsx`, route `/token/[id]` | check |
| Browser extension | `apps/extension/src/pages/home/HomePage.tsx`, page `tokenDetail` | check |
| Mobile app | `apps/mobile/app/(app)/(tabs)/index.tsx`, also starts it | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["packages/shared/src/hooks/useCoinMarketData.ts#useCoinMarketData"]
  n2["packages/shared/src/api/services/price.ts#getTokenCoinInfo"]
  n3["packages/shared/src/api/services/price.ts#getContractCoinInfo"]
  n4["packages/shared/src/api/services/price.ts#getTokenMarketChart"]
  n5["packages/shared/src/api/services/price.ts#getContractMarketChart"]
  n6["packages/shared/src/api/services/price.ts#getCoinInfo"]
  n7["packages/shared/src/api/services/price.ts#getMarketChart"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/chart/{coinId}"}}
    u1{{"GET /v1/chart/{platform}/contract/{address}"}}
    u2{{"GET /v1/coin/{coinId}"}}
    u3{{"GET /v1/coin/{platform}/contract/{address}"}}
  end
  f0[/"The chart area says #quot;Couldn't load chart data#quot;; whatever could not be loaded, the market figures and the description among it, is left out."/]
  f1[/"No message. On a token's detail screen the chart is left out; on Bitcoin's view the chart area says #quot;No data available#quot;. The market figures and the description are left out, and on Bitcoin's view so is the Bitcoin row."/]
  f2[/"Nothing is asked for, so no price, chart or market figure of the main network's coin is shown; on mobile's Bitcoin view the chart area says #quot;No data available#quot; and the market figures and the Bitcoin row are left out."/]
  a0 --> n1
  a1 --> n1
  n1 --> n2
  n2 --> n3
  n1 --> n4
  n4 --> n5
  n2 --> n6
  n4 --> n7
  n1 --> u0
  n4 --> u0
  n7 --> u0
  n1 --> u1
  n5 --> u1
  n4 --> u1
  n2 --> u2
  n1 --> u2
  n6 --> u2
  n3 --> u3
  n1 --> u3
  n2 --> u3
  n1 -.->|"For a token looked up by its mint, the chart or the market figures cannot be loaded after the automatic retries and no chart is held."| f0
  n1 -.->|"For a token looked up by its CoinGecko name, the request fails after the automatic retries; or CoinGecko has no chart or figures for the token."| f1
  n1 -.->|"On a test network, on Home's Bitcoin view or a token's detail."| f2
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet`, `bitcoin-mainnet`, `bitcoin-testnet` | check |
| Steps, solana | `packages/shared/src/hooks/useCoinMarketData.ts#useCoinMarketData` → `packages/shared/src/api/services/price.ts#getTokenCoinInfo` → `packages/shared/src/api/services/price.ts#getContractCoinInfo` | check |
| Steps, solana | `packages/shared/src/hooks/useCoinMarketData.ts#useCoinMarketData` → `packages/shared/src/api/services/price.ts#getTokenMarketChart` → `packages/shared/src/api/services/price.ts#getContractMarketChart` | check |
| Steps, bitcoin | `packages/shared/src/hooks/useCoinMarketData.ts#useCoinMarketData` → `packages/shared/src/api/services/price.ts#getTokenCoinInfo` → `packages/shared/src/api/services/price.ts#getCoinInfo` | check |
| Steps, bitcoin | `packages/shared/src/hooks/useCoinMarketData.ts#useCoinMarketData` → `packages/shared/src/api/services/price.ts#getTokenMarketChart` → `packages/shared/src/api/services/price.ts#getMarketChart` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | `GET /v1/chart/{coinId}`, `GET /v1/chart/{platform}/contract/{address}`, `GET /v1/coin/{coinId}`, `GET /v1/coin/{platform}/contract/{address}` | check |
| Node reads | none | check |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| Which token's market is asked for, and nothing about the account. A token CoinGecko lists goes by its CoinGecko name (Bitcoin is always "bitcoin"); any other token goes by its mint (its identifier on Solana), sent as a Solana token. Each request also carries the currency, always US dollars, the chart's period in days and the platform the app runs on. No address, no account, no balance and not the user's chosen currency are sent. The token asked for is one the user opened, and so normally one the wallet holds; the backend sees that together with the device's internet address. The Bitcoin row's logo loads directly from GitHub's raw file host. | Salmon backend | reviewer (what), check (to) |

## On the device

Nothing is stored on the device.

In memory only (reviewer): The chart and the market figures are kept in memory only, never written to storage, for up to 24 hours after a screen last showed them. Opening the screen, or the app or the browser window coming back to the front, asks again only for figures older than 60 seconds. Each chart period is its own request; while a newly chosen period loads, the chart of the previous one stays on screen. Once the backend answers which CoinGecko name a mint has, later requests for that token go by the name until the app or the extension window closes.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- For a token looked up by its mint, the chart or the market figures cannot be loaded after the automatic retries and no chart is held. → The chart area says "Couldn't load chart data"; whatever could not be loaded, the market figures and the description among it, is left out. Copy: `token.chart.loadError` "Couldn't load chart data"
- For a token looked up by its CoinGecko name, the request fails after the automatic retries; or CoinGecko has no chart or figures for the token. → No message. On a token's detail screen the chart is left out; on Bitcoin's view the chart area says "No data available". The market figures and the description are left out, and on Bitcoin's view so is the Bitcoin row. Copy: `token.chart.noData` "No data available"
- On a test network, on Home's Bitcoin view or a token's detail. → Nothing is asked for, so no price, chart or market figure of the main network's coin is shown; on mobile's Bitcoin view the chart area says "No data available" and the market figures and the Bitcoin row are left out. Copy: `token.chart.noData` "No data available"

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
