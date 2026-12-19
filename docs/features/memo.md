# memo

Generated from `packages/shared/src/powerups/memo/memo.contract.yaml` by `pnpm generate:contracts`. Never edit this page by hand: change the contract and run the command.

Writes a short note on the Solana network. The Salmon backend builds a transaction that carries the note, and the user reviews and signs it in the wallet.

## Where it starts

The screens are the files outside the Powerup's folder that use one of its hooks or components; the check finds them in the code and walks them as the Powerup's code.

| App | Screen | Checked by |
| --- | --- | --- |
| Mobile app | `apps/mobile/src/components/MemoScreen/MemoScreen.tsx` | check |
| Browser extension | `packages/ui/src/components/MemoPage/MemoPage.tsx` | check |

## Flow

The diagram shows what the code can reach. A route or a node read hangs off the deepest step whose own walk reaches it; storage and failures hang off the first step.

```mermaid
flowchart TD
  a0(["Mobile app"])
  a1(["Browser extension"])
  n1["memo Powerup, packages/shared/src/powerups/memo/"]
  subgraph g0["Salmon backend"]
    u0{{"GET /v1/solana-{env}/powerups/{id}/build"}}
    u1{{"POST /v1/events"}}
  end
  f0[/"The byte count under the note shows its size and the Write memo button stays off, so nothing is sent or signed."/]
  f1[/"The note stays typed and the error is shown under it; nothing is signed."/]
  f2[/"The Powerup explains it is unavailable; nothing is signed."/]
  f3[/"The Powerup says it is paused for maintenance; nothing is signed."/]
  f4[/"The user is asked to try again in a moment; nothing is signed."/]
  f5[/"The reason is shown under the note; nothing is signed."/]
  f6[/"The user is asked to try again; nothing is signed."/]
  f7[/"The note is cleared so the same memo is not written twice, and the wallet says the outcome is not known yet and to check the activity before writing it again."/]
  a0 --> n1
  a1 --> n1
  n1 --> u0
  n1 --> u1
  n1 -.->|"The note is longer than 256 bytes. The field stops at 256 characters, but a character such as an accent or an emoji takes more than one byte."| f0
  n1 -.->|"The backend refuses the note as too long."| f1
  n1 -.->|"The backend says the Powerup is not offered in this country or for this wallet."| f2
  n1 -.->|"The backend says the Powerup is paused or has nothing to build."| f3
  n1 -.->|"The network is busy, the backend's provider limit or its own rate limit is reached, or the request gets no answer."| f4
  n1 -.->|"The backend says a value of the request is missing or wrong, refuses a transaction it built itself, finds no way to build it, or its trial run says the transaction would fail."| f5
  n1 -.->|"Any other build failure."| f6
  n1 -.->|"The memo was sent and the network did not confirm whether it landed."| f7
```

## Facts

| Fact | Value | Checked by |
| --- | --- | --- |
| Kind | powerup | check |
| Owner | Luca | reviewer |
| Networks | `solana-mainnet`, `solana-devnet`, from the manifest | check |
| Permissions | `address`, from the manifest | check |
| Endpoints | none, from the manifest | check |
| Programs | `MEMO_PROGRAM`, `COMPUTE_BUDGET_PROGRAM`, from the manifest | check |
| Requires | none, from the manifest | check |
| Backend routes | `GET /v1/solana-{env}/powerups/{id}/build`, `POST /v1/events` | check |
| Node reads | none | check |

`check` means `pnpm check:contracts` proves the value against the code, or reads it from the code (the manifest); `reviewer` means a person confirms it.

## What leaves the device

| What | To | Checked by |
| --- | --- | --- |
| The wallet address, the note and the network, with the platform the app runs on, to build the transaction. The signed transaction is sent by the wallet's own signing step, outside this Powerup; that step asks the Solana node the wallet uses for a recent blockhash, sends it the signed transaction, which names the wallet address and carries the note, and follows its confirmation. | Salmon backend | reviewer (what), check (to) |
| Only when the user accepted analytics, an event saying a memo was written and whether it succeeded, with the install's random id, a session id, the platform, the app version and the day it happened. No address and no note. | Salmon backend | reviewer (what), check (to) |

## On the device

Nothing is stored on the device.

In memory only (reviewer): nothing declared.

## On failure

Each copy key is checked against the English locale files; a reviewer confirms each sentence.

- The note is longer than 256 bytes. The field stops at 256 characters, but a character such as an accent or an emoji takes more than one byte. → The byte count under the note shows its size and the Write memo button stays off, so nothing is sent or signed. Copy: `memo.review.bytes` "{{count}} bytes"
- The backend refuses the note as too long. → The note stays typed and the error is shown under it; nothing is signed. Copy: `memo.errors.tooLong` "The note is longer than 256 bytes."
- The backend says the Powerup is not offered in this country or for this wallet. → The Powerup explains it is unavailable; nothing is signed. Copy: `powerups.unavailable.region` "This Powerup isn't available in this region.", `powerups.unavailable.wallet` "This Powerup is not available for this wallet."
- The backend says the Powerup is paused or has nothing to build. → The Powerup says it is paused for maintenance; nothing is signed. Copy: `powerups.disabled.maintenance` "This Powerup is paused for maintenance. Check back soon."
- The network is busy, the backend's provider limit or its own rate limit is reached, or the request gets no answer. → The user is asked to try again in a moment; nothing is signed. Copy: `transaction.errors.networkBusy` "The network is congested or the node did not answer. Try again in a moment."
- The backend says a value of the request is missing or wrong, refuses a transaction it built itself, finds no way to build it, or its trial run says the transaction would fail. → The reason is shown under the note; nothing is signed. Copy: `transaction.errors.buildFailed` "Couldn't prepare the transaction. Try again.", `transaction.errors.noRoute` "No route is available for this pair right now. Try a different amount or token.", `transaction.errors.simulationFailed` "This transaction would fail on-chain, so it wasn't sent."
- Any other build failure. → The user is asked to try again; nothing is signed. Copy: `memo.errors.buildFailed` "Couldn't prepare the memo. Try again."
- The memo was sent and the network did not confirm whether it landed. → The note is cleared so the same memo is not written twice, and the wallet says the outcome is not known yet and to check the activity before writing it again. Copy: `transaction.errors.broadcastUnknown` "We could not confirm the broadcast. Your transaction may already be on its way — check your activity before sending again."

## What the check cannot judge

- The order of the steps as a description of the flow: the check proves each step reaches the next, not that a request takes that path.
- Every plain sentence: the `summary`, each `what`, `why`, `when` and `outcome`, `inMemory` and `notOffered`.
- That `storage` and `onFailure` are complete: the check proves each storage key and copy key exists, not that the feature reads or shows nothing else.
- That the walk sees exactly what runs. It over-approximates: inside one symbol every name counts whether or not its branch runs, and a member reached as `this.x` counts for every caller. It under-approximates: a call through an object handed over at run time has no import behind it, which is why a contract declares its hand-offs.
- In which countries and on which platforms the feature is offered: the backend's availability table decides it, and no contract declares it.
