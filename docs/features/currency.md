# currency

Generated from `packages/shared/src/contexts/currency.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Converts every amount the wallet shows from US dollars into the currency the user chose, with exchange rates the Salmon backend serves; it runs for the whole app, on every network. While the first rates are on their way, a user who chose a currency other than US dollars sees a dash in place of each amount.

## Where it starts

The check proves each file that mounts the provider reaches the first step.

| App | Screen | Checked by |
| --- | --- | --- |
| Mobile app | `apps/mobile/src/providers/AppProviders.tsx`, mounts it | check |
| Browser extension | `apps/extension/src/AppProviders.tsx`, mounts it | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["packages/shared/src/contexts/CurrencyContext.tsx#CurrencyProvider"]
  n2["packages/shared/src/api/services/exchange-rates.ts#getExchangeRates"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/exchange-rates"}}
  end
  d0[("CURRENCY")]
  f0[/"Every amount is shown in US dollars with the dollar sign, never a dollar figure under another currency's symbol; for a user who chose another currency, a line under Home's total and under the wallets screen's total says #quot;Rates unavailable, amounts in USD#quot;. The next request 15 minutes later tries again."/]
  f1[/"The rates already held stay in use, so amounts keep their currency; no message is shown, and the next request 15 minutes later tries again."/]
  a0 --> n1
  a1 --> n1
  n1 --> n2
  n2 --> u0
  n1 -.->|"read-write"| d0
  n1 -.->|"On the first load after unlocking, the backend cannot be reached after the automatic retries or answers without rates; or, at any time, it has no rate for the chosen currency."| f0
  n1 -.->|"A later refresh cannot reach the backend or gets an answer without rates."| f1
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | every network | check |
| Steps, app | `packages/shared/src/contexts/CurrencyContext.tsx#CurrencyProvider` → `packages/shared/src/api/services/exchange-rates.ts#getExchangeRates` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | `GET /v1/exchange-rates` | check |
| Node reads | none | check |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| A request for the exchange rates, with the platform the app runs on. It names no address, no account and not the currency the user chose, which stays on the device. The app asks only once the wallet is unlocked, and looks for rates again every 15 minutes while it stays unlocked; because an answer is reused for 15 minutes, the backend is asked about every 30 minutes. | Salmon backend | reviewer (what), check (to) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `CURRENCY` | - | read-write | The currency the user chose; read when the app starts and written when the user picks another one. | check (key), reviewer (the rest) |

In memory only (reviewer): The rates are kept in memory only, never written to storage; a request within 15 minutes of the last answer with rates reuses that answer instead of asking the backend.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- On the first load after unlocking, the backend cannot be reached after the automatic retries or answers without rates; or, at any time, it has no rate for the chosen currency. → Every amount is shown in US dollars with the dollar sign, never a dollar figure under another currency's symbol; for a user who chose another currency, a line under Home's total and under the wallets screen's total says "Rates unavailable, amounts in USD". The next request 15 minutes later tries again. Copy: `settings.currency_rates_unavailable` "Rates unavailable, amounts in USD" Shown on a device by `apps/mobile/.maestro/flows/faults/currency/rates-unavailable.yaml`.
- A later refresh cannot reach the backend or gets an answer without rates. → The rates already held stay in use, so amounts keep their currency; no message is shown, and the next request 15 minutes later tries again.

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
