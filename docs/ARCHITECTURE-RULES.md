# Architecture rules

This page is generated from `architecture.yaml` by `pnpm generate:architecture`. Never edit it by hand: `pnpm check:architecture` fails when it differs.

## Areas

| Area | Folder | Purpose |
| --- | --- | --- |
| `shared` | `packages/shared` | logic both apps run; draws nothing |
| `ui` | `packages/ui` | the extension's React DOM kit, one twin per mobile component |
| `assets` | `packages/assets` | fonts and images both apps load |
| `mobile` | `apps/mobile` | the Expo app |
| `extension` | `apps/extension/src` | the browser extension |
| `shared-api` | `packages/shared/src/api` | the backend client and its services |
| `shared-blockchain` | `packages/shared/src/blockchain` | per-chain accounts, reads and signing |
| `shared-powerups` | `packages/shared/src/powerups` | the Powerups, reached only through their entry |

A file belongs to every area whose folder holds it.

## Folders outside the areas

| Folder | Reason |
| --- | --- |

No `imports` rule applies inside them, and a new folder under a root must join one of the two tables unless its name is listed under skipped folders below.

## Files the rules read

Every rule reads each file under a root whose name ends with an extension, except inside a skipped folder or with a skipped ending.

- Roots: `apps/extension/src`, `apps/mobile/app`, `apps/mobile/hooks`, `apps/mobile/src`, `apps/mobile/utils`, `packages/assets/src`, `packages/shared/src`, `packages/ui/src`
- Extensions: `.ts`, `.tsx`
- Skipped folders: `__tests__`, `__mocks__`, `fixtures`, `test-utils`, `node_modules`, `dist`, `.output`, `.expo`, `.maestro`, `.playwright`
- Skipped endings: `.test.ts`, `.test.tsx`, `.spec.ts`, `.spec.tsx`, `.d.ts`

## Rules

Each list is checked both ways: a new item fails, and an entry the code no longer has fails until it is deleted. Adding an entry needs the owner's agreement in the pull request.

### backend call outside api

The Salmon API client (`apiClient`) is used only in `packages/shared/src/api`, so every request to the backend is one service function away from its caller. A listed file is judged whole, so a second call added to it is not caught.

Fix: Use apiClient only under packages/shared/src/api: add a service function in api/services and call that.

A file breaks the rule when it matches any of:

- `\bapiClient\b`

Files in `shared-api` are not judged.

Exceptions (2): Files that call the backend client outside api today.

- `packages/shared/src/powerups/backend/api.ts`
- `packages/shared/src/powerups/swap/api.ts`

### network call

`fetch` and axios appear only in `packages/shared/src/api` and `packages/shared/src/blockchain`, so what leaves the device can be read in two folders. A listed file is judged whole, so a second call added to it is not caught.

Fix: fetch and axios live under packages/shared/src/api and packages/shared/src/blockchain. Move the call there.

A file breaks the rule when it matches any of:

- `(?<![\w.])fetch\(`
- `from ['"]axios['"]`

Files in `shared-api`, `shared-blockchain` are not judged.

Exceptions (2): Files that open a network call outside api and blockchain today.

- `apps/mobile/src/updates/useStoreUpdateGate.ts`
- `packages/shared/src/analytics/transport.ts`

### powerup id

A Powerup id written outside its manifest is compared with or passed to a value typed `PowerupId` (or a union that holds it), never a plain `string`, so the compiler rejects a misspelt or renamed id.

Fix: Type the value it is compared with or passed to as PowerupId, or a union that holds it such as HomeSubTabKey (type-only import), or write '<id>' satisfies PowerupId.

Found by the script's `powerupIds` finder, which needs the type checker. It reads `shared-powerups`.

Not judged:

- `packages/shared/src/analytics/events.ts`: The closed list of Powerup ids for analytics, guarded by its own test.

Exceptions (0): Powerup ids written against a plain string today.

None.
