# powerup-catalog

Generated from `packages/shared/src/hooks/powerup-catalog.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Asks the Salmon backend which Powerups (optional add-ons such as Swap or Memo) it offers this user on the Solana network on screen, and uses the answer on Home: the catalogue behind the + button lists only what is offered, and an installed Powerup keeps its tab only while it is offered or switched off with a reason. Which Powerups the user installed is kept on the device. What each Powerup does once opened is on its own page.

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
  n1["packages/shared/src/hooks/useNetworkPowerups.ts#useNetworkPowerups"]
  n2["packages/shared/src/api/services/powerups.ts#getPowerupAvailability"]
  n3["packages/shared/src/hooks/useInstalledPowerups.ts#useInstalledPowerups"]
  n4["packages/shared/src/analytics/client.ts#trackEvent"]
  n5["packages/shared/src/hooks/useHomePowerups.ts#useHomePowerupsCatalog"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/solana-{env}/powerups/availability"}}
    u1{{"POST /v1/events"}}
  end
  d0[("INSTALLED_POWERUPS")]
  f0[/"No Powerup is offered on that network, the catalogue lists none and no Powerup tab shows. When the account has a Powerup installed on that network, Home says #quot;We couldn't check your Powerups.#quot; above the token list with Try again, which asks again."/]
  f1[/"Home keeps the last answer."/]
  f2[/"Its tab stays and says why, and the catalogue lists it with the same reason; a Powerup switched off without a reason is not offered and its tab hides."/]
  f3[/"The change shows for this session and is gone after a restart; the catalogue says it could not be saved, and no install or removal event is sent."/]
  f4[/"Home shows no Powerup as installed."/]
  a0 --> n1
  a0 --> n3
  a0 --> n5
  a1 --> n1
  a1 --> n3
  a1 --> n5
  n1 --> n2
  n3 --> n4
  n2 --> u0
  n4 --> u1
  n1 -.->|"read-write"| d0
  n1 -.->|"The backend cannot be reached, answers with an error, or answers something the wallet cannot read, and the app has no earlier answer for that network since it started."| f0
  n1 -.->|"A request fails after the app already has an answer for that network, when Home opens again or when the app or the window comes back to the front."| f1
  n1 -.->|"The backend switches off a Powerup the user installed, for their region, because their region could not be checked, for maintenance or because it is retired."| f2
  n1 -.->|"An install or a removal cannot be written to the device's storage."| f3
  n1 -.->|"The stored list of installed Powerups cannot be read."| f4
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet` | check |
| Steps, solana | `packages/shared/src/hooks/useNetworkPowerups.ts#useNetworkPowerups` → `packages/shared/src/api/services/powerups.ts#getPowerupAvailability` | check |
| Steps, solana | `packages/shared/src/hooks/useInstalledPowerups.ts#useInstalledPowerups` → `packages/shared/src/analytics/client.ts#trackEvent` | check |
| Steps, solana | `packages/shared/src/hooks/useHomePowerups.ts#useHomePowerupsCatalog` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | `GET /v1/solana-{env}/powerups/availability`, `POST /v1/events` | check |
| Node reads | none | check |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| The Solana network on screen, asking which Powerups are offered, and the platform the app runs on; the backend decides from the platform and from the country the request comes from. No address, no account and nothing about what the user installed. Home asks each time it opens on a Solana network and each time the app or the browser window comes back to the front; on Bitcoin it asks nothing. A watch-only wallet asks too, and is offered no Powerup whatever the answer. A build without Powerups still asks, and its Home shows no + button. Only with the user's analytics consent, the events powerup_installed and powerup_uninstalled (which Powerup), with the install's random id, the session id, the platform, the app version and the time it happened, to the millisecond. The availability request names one of three platforms (iOS, Android or the extension, a Seeker phone counting as Android); the events name four, telling the Seeker apart. | Salmon backend | reviewer (what), check (to) |

## On the device

| Key | Field | Use | What | Checked by |
| --- | --- | --- | --- | --- |
| `INSTALLED_POWERUPS` | - | read-write | The Powerups the user installed on this device, in the order they were installed; nothing is installed out of the box. Read when Home first opens, written when the user installs or removes one. | check (key), reviewer (the rest) |

In memory only (reviewer): The last answer for each network is kept in memory for as long as the app runs, so Home shows it at once when it opens again while it asks anew; it is never written to storage. Each request gives up after 10 seconds, and is tried again at most twice when the connection fails or the backend answers that it is busy or failed.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- The backend cannot be reached, answers with an error, or answers something the wallet cannot read, and the app has no earlier answer for that network since it started. → No Powerup is offered on that network, the catalogue lists none and no Powerup tab shows. When the account has a Powerup installed on that network, Home says "We couldn't check your Powerups." above the token list with Try again, which asks again. Copy: `powerups.unverified` "We couldn't check your Powerups.", `powerups.unverified_retry` "Try again" Shown on a device by `apps/mobile/.maestro/flows/faults/powerups/availability-unverified.yaml`.
- A request fails after the app already has an answer for that network, when Home opens again or when the app or the window comes back to the front. → Home keeps the last answer.
- The backend switches off a Powerup the user installed, for their region, because their region could not be checked, for maintenance or because it is retired. → Its tab stays and says why, and the catalogue lists it with the same reason; a Powerup switched off without a reason is not offered and its tab hides. Copy: `powerups.disabled.region` "{{name}} isn't available in this region.", `powerups.disabled.region_unknown` "We couldn't check your region, so {{name}} isn't available right now.", `powerups.disabled.maintenance` "This Powerup is paused for maintenance. Check back soon.", `powerups.disabled.deprecated` "This Powerup has been retired. You can remove it from Home."
- An install or a removal cannot be written to the device's storage. → The change shows for this session and is gone after a restart; the catalogue says it could not be saved, and no install or removal event is sent. Copy: `powerups.save_failed` "Couldn't save. Try again."
- The stored list of installed Powerups cannot be read. → Home shows no Powerup as installed.

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
