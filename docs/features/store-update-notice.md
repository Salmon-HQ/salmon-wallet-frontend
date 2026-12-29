# store-update-notice

Generated from `apps/mobile/src/updates/store-update-notice.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

At launch, the mobile app reads the oldest app version the team still supports, from a small file Salmon publishes on its own website, and when the installed version is older it shows a screen asking the user to update from the store instead of opening the wallet. It runs once per launch, on every network, only in store builds for iPhone and Android.

## Where it starts

The check proves each file that mounts the provider reaches the first step.

| App | Screen | Checked by |
| --- | --- | --- |
| Mobile app | `apps/mobile/app/_layout.tsx`, mounts it | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  n1["apps/mobile/src/updates/useStoreUpdateGate.ts#useStoreUpdateGate"]
  n2["packages/shared/src/api/services/store-release.ts#readPublishedStoreRelease"]
  u0{{"www.salmonwallet.io"}}
  f0[/"The app opens on the installed version as if no update were required; no message is shown."/]
  f1[/"The wallet does not open: a screen says this version is no longer supported and the accounts and funds are safe, with one button that opens the app's page in the App Store or Google Play. The store address is fixed in the app, never read from the file. The screen cannot be dismissed."/]
  a0 --> n1
  n1 --> n2
  n2 --> u0
  n1 -.->|"The website cannot be reached, answers with an error, takes longer than 8 seconds, sends a file without a readable minimum version for the platform, or names a minimum more than one major version ahead of the installed one, which the app reads as a mistake in the file."| f0
  n1 -.->|"The installed version is older than the published minimum for the platform."| f1
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | flow | check |
| Owner | Luca | reviewer |
| Networks | every network | check |
| Steps, app | `apps/mobile/src/updates/useStoreUpdateGate.ts#useStoreUpdateGate` → `packages/shared/src/api/services/store-release.ts#readPublishedStoreRelease` | check |
| Order of the steps as the flow | as listed in Steps | reviewer |
| Backend routes | none | check |
| Node reads | none | check |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| A request for the published file of minimum versions, once each time the app starts, asking for a fresh copy rather than a stored one. It names no address, no account, no app version and no platform: the app compares the versions on the device. Like any request, it shows the website the device's internet address. Builds made for development never ask. | www.salmonwallet.io | reviewer (what), check (to) |

## On the device

Nothing is stored on the device.

In memory only (reviewer): Only whether an update is required, for as long as the app runs; the file itself is not kept. The splash screen stays up while the app waits for the answer, at most 8 seconds. The splash also waits for a separate launch step this contract does not cover: in store builds the app asks Expo's update service (u.expo.dev) whether a newer version of the app's own code is published and downloads it, with up to 8 seconds for each of the two, so on a bad connection the splash can last about 16 seconds.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- The website cannot be reached, answers with an error, takes longer than 8 seconds, sends a file without a readable minimum version for the platform, or names a minimum more than one major version ahead of the installed one, which the app reads as a mistake in the file. → The app opens on the installed version as if no update were required; no message is shown.
- The installed version is older than the published minimum for the platform. → The wallet does not open: a screen says this version is no longer supported and the accounts and funds are safe, with one button that opens the app's page in the App Store or Google Play. The store address is fixed in the app, never read from the file. The screen cannot be dismissed. Copy: `updates.required_title` "Update Salmon to continue", `updates.required_body` "This version is no longer supported. Your accounts and funds are safe; install the latest version from the store to keep using the wallet.", `updates.open_store` "Open the store"

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
