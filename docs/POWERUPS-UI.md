# Powerups — the UI runbook

What every Powerup, core or community, present or future, **must reuse** and
**must not modify** so that it looks and behaves like Salmon on both twins
without a redesign. `AGENTS.md` is the canonical rule source; this document
is the building-block inventory it points to for anything under
`powerups/**`. Product context is `PRODUCT.md` §Powerups; design rationale is
`DESIGN.md` (sections named per block); the boundary is spec 027 and the
contribution flow is spec 029 §6.

A Powerup **composes**; it never **draws**. Every visible thing a Powerup
shows is one of the blocks below, filled through the block's contract. The
one place a Powerup may write its own component is its own folder, and that
component must itself be composed from these blocks (see §What a Powerup may
add). A Powerup that needs a block this runbook does not have does not draw
one: it opens the gap as a decision (§4).

## 0. The three rules that outrank every block

1. **Twins, one contract.** Every screen and component exists twice — React
   Native in `apps/mobile`, DOM in `packages/ui` — on one `XPropsBase` in
   `packages/shared/src/types/ui`. `pnpm check:parity` fails a mobile file
   without its twin. Logic lives once, in `packages/shared/src/powerups/<id>/`.
2. **Tokens only.** No hex, no literal spacing, no font size, no duration, no
   easing anywhere in a Powerup. Colours through `useSemantic()` (DOM) /
   `useThemedStyles` (mobile); spacing, radii, sizes from
   `packages/shared/src/theme` (`spacing`, `borderRadius`, `componentSizes`,
   `fontSize`, `motionMs`, `motionEasing`). Mobile scales with `s`/`vs`/`ms`.
3. **Core signs, core waits, core receipts.** A Powerup that builds a
   transaction calls the Salmon backend and hands the envelope to
   `requestSignature`. Core renders the confirmation, the wait and the receipt.
   The Powerup never renders a confirm button, a spinner over a signature, or a
   success screen of its own.

## 1. The blocks

Each block: where it lives per twin, its contract, when it is mandatory, what
is fixed, and how it is used. "Fixed" means the Powerup neither overrides a
style prop nor wraps the block to change its look. Every block accepts
`testID` (`Testable`) unless noted.

### 1.1 Home sub-tab — the entry point

|          |                                                                                                                                                             |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile   | `apps/mobile/src/powerups/index.ts` → `getPowerupTab(id)` returns a `ComponentType<PowerupTabProps>` (a thin file in `apps/mobile/src/screens/<Id>Tab.tsx`) |
| DOM      | `packages/ui/src/powerups.ts` exports `<Id>Page` (`null` in `.off.ts`); `apps/extension/src/pages/home/HomePage.tsx` mounts it by `effectiveSubTab`         |
| Contract | `manifest.entries.tab = '<id>'`; the id joins `PowerupId` and `POWERUP_TAB_KEYS` by being declared, and `HomeSubTabKey` widens with them (§G8)              |

- **Mandatory** for any Powerup with a surface. A read-only Powerup with
  nothing to show declares no `tab` and is "installed, not tabbed".
- **Fixed:** the tab opens with one left-aligned line under the sub-tabs,
  `t(manifest.usageKey)`, in the header's subtitle voice: how to use the
  Powerup (which control does what), never what it is — the catalogue's
  description and About already say that. Home draws it (mobile
  `PowerupTabBody`, extension `powerup-bodies.tsx`); the Powerup's root
  starts under it. Portfolio and NFTs carry none (owner, 2026-09-16).
- **Fixed:** the row is `PortfolioSubTabs` over `UnderlineTabs`; the label is
  `t(manifest.nameKey)`; the underline, the type, the carousel when the row
  overruns (leading/trailing fades only toward hidden tabs, from
  `overflowEdges`), the order sheet and the per-device install are Home's.
  A Powerup never adds chrome above the row, never registers a route, never
  touches the tab bar (there is none — DESIGN.md §Navigation).
- **Fixed:** the seam under the row is Home's. The Powerup's root starts at
  `paddingTop: 0` with `spacing.headerPadding` (a form) or
  `spacing.screenGutter` (a list) at the sides — exactly where Portfolio and
  NFTs start. The content region plays the sink/float on a tab switch; the
  Powerup does not animate its own mount.
- **Fixed:** the disabled state. When the backend lists the Powerup as
  disabled, Home renders `StateBlock tone="empty"` with
  `t('powerups.disabled.<reason>')` in place of the surface. The Powerup's
  component is not mounted; it needs no code for this.
- **Fixed:** the account. Home mounts a Powerup only with an account on the
  active network, and draws `StateBlock tone="empty"` with
  `t('powerups.no_account')` otherwise. The surface therefore receives
  `publicKey` and `networkId` already resolved — mobile through
  `PowerupTabProps`, the DOM as the page's props — and writes no "no
  account" state of its own.

```tsx
// apps/mobile/src/screens/MemoTab.tsx — Home's inputs to the shared screen
export default function MemoTab({ publicKey, networkId, onNavigateHome }: PowerupTabProps) {
  return <MemoScreen publicKey={publicKey} networkId={networkId} onNavigateHome={onNavigateHome} />;
}
```

### 1.2 Catalogue tile, detail, disclosure, "Made by"

|          |                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------ |
| Mobile   | `apps/mobile/src/components/PowerupsCatalog` (a sheet over Home, detail as a second sheet at the same height)      |
| DOM      | `packages/ui/src/components/PowerupsPage` (a page of Home's stack, detail pushed with `SlideStack`)                |
| Contract | `PowerupsCatalogPropsBase` fed by `getPowerupCatalog` from the manifests; the Powerup writes **only its manifest** |

- **Mandatory:** the manifest fields `iconName`, `nameKey`, `descriptionKey`,
  `aboutKey`, `actionKeys`, `authorKey`, `permissions`, `endpoints`,
  `networks`, `tier`.
- **Fixed:** the tile (`ListRow` + `IconBubble` + the kit `Toggle`), the detail
  (row with `PowerupBadge`, the kit `Toggle`, About, What you can do, Uses,
  facts card with Made by and Networks), the **disclosure** generated by
  `describeDisclosure(manifest)` from `permissions` + `endpoints` (never
  written per Powerup), the disabled `WarningNotice` per reason, and the
  icon: a Powerup ships no art. Its manifest names a glyph from
  `PowerupIconName` and each twin resolves it through the exhaustive
  `powerupIcons` record in its own icon module. There is no fallback — a
  glyph the allow-list does not carry is a kit PR of its own
  (`packages/shared/src/types/ui/powerup-icon.ts` plus both `icons.ts`) that
  lands before the Powerup's.
- **Fixed:** where a Powerup is installed from. The `+` / `−` control is the
  same in the catalogue row and in the detail (owner, 2026-09-16): the row
  installs or removes in place, and tapping the rest of the row opens the
  detail, which is where the disclosure is read. A manifest cannot change
  either; a capability with custody exposure gets the same row and the same
  detail as every other.
- A Powerup adds a catalogue string by adding a key to its own locale folder;
  it never edits the catalogue components.

### 1.3 Amount entry — the number with the converted line under it

|          |                                                                                                                                                                |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile   | `apps/mobile/src/components/AmountEntryCard`                                                                                                                   |
| DOM      | `packages/ui/src/components/AmountEntryCard`                                                                                                                   |
| Contract | `AmountEntryCardPropsBase<TStyle>`: `value`, `onChangeValue`, `editable?`, `placeholder?`, `subtext?`, `loading?`, `focused?`, `onFocus?`, `onBlur?`, `style?` |

- **Mandatory** wherever a Powerup asks for an amount (Send is the
  reference). `subtext` is the fiat line under the number, formatted by the
  caller from `useCurrencyContext()` (`formatValue` / `formatPrecise`), never
  by the card. `loading` keeps the field mounted, hides the value and centres
  the wait overlay at the placeholder's size. `focused` paints the accent
  edge; the Powerup passes it from its own focus state.
- **Fixed:** the card's shape, the centred number and placeholder, the
  overlay, the accent edge, no trailing ticker. The token beside it is the
  a token chip, the only sanctioned way to put a
  token on the card.
- **Shortcuts:** the percentage row is `ChipGroup variant="outline"` driven by
  `useAmountShortcuts({ balance, decimals, setAmount, maxLabel })` →
  `{ options, selected, select, onAmountChange }`. The selected chip and the
  card turn accent; the Powerup does not restyle either.

```tsx
const shortcuts = useAmountShortcuts({ balance, decimals, setAmount, maxLabel: t('common.max') });
<AmountEntryCard value={amount} onChangeValue={shortcuts.onAmountChange} placeholder="0" subtext={fiatLine} focused={focused} onFocus={…} onBlur={…} />
<ChipGroup variant="outline" options={shortcuts.options} value={shortcuts.selected ?? ''} onChange={shortcuts.select} />
```

### 1.4 Token / asset picker

|          |                                                                                                                                        |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile   | `apps/mobile/src/components/TokenPickerSheet` (+ `TokenSelectList`)                                                                    |
| DOM      | `packages/ui/src/components/TokenPickerSheet` (+ `TokenSelectList`)                                                                    |
| Contract | `TokenPickerSheetPropsBase`: `tokens`, `onSelectToken`, `visible`, `onClose`, `loading`, `showBalances?`, `verifiedOnly?`, `onSearch?` |

- **Mandatory** for any pick among tokens. It is a sheet (one state: one
  pick), with the thermocline, the search field and the same rows as every
  other sheet. `onSearch` plugs a remote search (`useTokenSearch`) — the
  the verified catalogue comes from `useTokenCatalog()`.
- **Fixed:** everything visible. A Powerup never hand-rolls a modal or a list
  of tokens (DESIGN.md §Sheets — the old token selector is the cautionary
  tale).
- **A pick among things that are NOT tokens** — a validator, a provider, a
  payment method — is `BottomSheetContainer` + `SettingsSelectorList`
  (`SettingsSelectorListPropsBase<T>`: `items`, `getKey`, `isSelected`,
  `onSelect`, `getPrimaryText`, `getSecondaryText?`, `renderLeadingElement?`,
  `loading?`, `emptyMessage?`, `testIdPrefix?`), the same generic
  single-choice list Language, Currency, Explorer and Appearance already use:
  a row per choice, the chosen one marked by a trailing check in the accent
  ink, never an accent fill on the row. Add `SearchField` above it when the
  list is long enough to need one. A Powerup does not write a selector.

### 1.5 Sheets

|          |                                                                                                                                                      |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile   | `apps/mobile/src/components/BottomSheetContainer` (+ `SheetTitle`, `BottomSheetTitleHeader`)                                                         |
| DOM      | `packages/ui/src/components/BottomSheetContainer` (+ `SheetTitle`)                                                                                   |
| Contract | `BottomSheetContainerPropsBase`: `visible`, `onClose`, `children`, `onClosed?`, `title?` / `headerContent?`, `dismissible?`, `maxHeight?`, `height?` |

- **Mandatory** for any sheet. One state per sheet; a second tap that changes
  what the surface is means a screen, not a sheet (DESIGN.md §Sheets).
- **Fixed:** handle, backdrop, `rise`/`ebb` motion, the thermocline material,
  the 92% ceiling, hugging content, no Close button. A sheet opened from
  inside another reads `useParentSheetHeight()` and passes it as `height`, so
  it rises exactly as tall as the sheet under it.
- **A code in a sheet** — a value shown to be scanned (Receive's address,
  Payments' request) — is `QRCode` with `brandKnockout` inside the sheet,
  facts under it as `FactsCard` rows. The knockout is the kit's, not the
  sheet's: `QRCodePropsBase.brandKnockout` draws the mark on both twins, and
  no sheet draws it by hand (closed as a gap by spec 033).

### 1.6 Confirmation — core renders it from typed fields

|          |                                                                                                                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile   | `apps/mobile/src/components/TransactionConfirmation` (mounted once by `ConfirmationHost`)                                                                                                               |
| DOM      | `packages/ui/src/components/TransactionConfirmation` (mounted once by `ConfirmationHost`)                                                                                                               |
| Contract | `TransactionProposal` / `ProposalDisplay` in `packages/shared/src/core/confirmation/types.ts`; built by `toPowerupProposal(envelope, { networkId, display, pending, refresh })` from `powerups/backend` |

- **Mandatory** for every transaction. The Powerup calls
  `buildPowerup(id, networkId, params)` (GET `/v1/{networkId}/powerups/{id}/build`),
  maps the envelope to a `ProposalDisplay` — `title`, `rows` (label/value,
  already translated and formatted), optional `exchange` (send/receive sides
  for an exchange-like screen), `advancedRows`, `warning`, `receipt { title, rate?, fee? }`,
  `pendingTitle`, `pendingSubtitle` — and awaits `requestSignature(proposal)`.
- **Fixed:** the whole screen: the Salmon fee as its own line, the provider
  attribution and the `contributor` ("Made by") slot filled from the
  envelope, the back/confirm controls, the refresh on `expiresAt`, the
  watch-only refusal (`NoSigningAccountError`), the cancel
  (`SignatureRequestCancelledError`), and the unknown outcome: when the
  network cannot say whether the transaction landed, the screen offers only
  Close and the request rejects with `SolanaOutcomeUnknownError`. The Powerup
  then clears what was typed, shows that error's message and never submits
  again: the first transaction may have landed. The Powerup never sees signed
  bytes and never adds an element to this screen.
- The backend sends no i18n keys; the client builds the rows from typed
  fields (spec 029 §8.1).
- **Several transactions, one id.** A capability whose actions are several
  different transactions is still one Powerup: one folder, one catalogue row,
  one tab. The
  build route takes free-form `params`, so the call names which transaction it
  wants there — `buildPowerup(id, networkId, { action: 'delegate', … })`. Three
  ids would be three rows in the catalogue for one capability, which is a lie
  about what the user installed.

### 1.7 The wait — loading screen and skeletons

|          |                                                                                                                                                                                                                                                                |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile   | `apps/mobile/src/components/LoadingScreen`; `SkeletonRow`, `ShimmerRect`                                                                                                                                                                                       |
| DOM      | `packages/ui/src/components/LoadingScreen`; `SkeletonRow`, `ShimmerRect`                                                                                                                                                                                       |
| Contract | `LoadingScreenPropsBase`: `visible`, `title?`, `subtitle?`, `tips?`, `tipInterval?`, `showTips?`, `waves?`, `onExited?`, `surfaces?` (+ `logoSize?`, `spinnerSize?`); `SkeletonRowPropsBase`: `leadingSize?`, `lines?`, `trailingWidth?`, `count?`, `padding?` |

- **Signing wait — fixed and not the Powerup's:** `ConfirmationHost` shows
  `LoadingScreen waves` with the proposal's `pendingTitle`/`pendingSubtitle`
  from the confirm until the chain confirms, holds it through its last wave
  (`useWaitExit`), then floats the receipt in. The Powerup supplies the two
  strings and nothing else.
- **Data wait — the Powerup's, but only these two:** a list that is loading
  draws `SkeletonRow` (one per expected row, `lines={2}`); a whole surface
  that must wait draws `LoadingScreen` with `visible` and a `title`. No
  spinner, no custom pulse, no `ActivityIndicator`. A field's own wait is the
  amount card's `loading`; a button's is `PrimaryButton loading`; a row's or
  a field's is `Spinner` (`SpinnerPropsBase`: `color` from a token, `size` in
  points) — never `ActivityIndicator` or a hand-drawn ring.
- **Fixed:** the timing (`packages/shared/src/motion/wavefront.ts`,
  `wait.ts`), the mark, the crest paint, `waitDelay` / `waitMinVisible`
  gates, the tip cadence, the sink of the mark, the reduce-motion mapping.

### 1.8 The receipt and the pending banner

|          |                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Mobile   | `apps/mobile/src/components/ReceiptScreen` (tones `transfer` / `exchange`); `PendingActivityBanner` mounted by the root layout |
| DOM      | `packages/ui/src/components/ReceiptScreen`; `PendingActivityBanner` mounted by the app shell                                   |
| Contract | `ReceiptScreenPropsBase` (discriminated on `tone`); `TransactionProposal.pending { kind, summary? }`                           |

- **Fixed and not the Powerup's:** after `requestSignature` resolves, core
  shows `ReceiptScreen tone="exchange"` from `display.receipt` (title, rate,
  fee, the exchange sides, the explorer link as the sheets' secondary
  button), and records `proposal.pending` as a confirmed item in the banner.
  The Powerup's part is `display.receipt` and `pending`, plus what it does
  when the receipt is dismissed (`onNavigateHome`, back to Portfolio).
- A read-only Powerup has no receipt.

### 1.9 States: empty, error, notice, disabled-by-reason

|          |                                                                                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Mobile   | `apps/mobile/src/components/StateBlock`, `WarningNotice`                                                                                                                                                           |
| DOM      | `packages/ui/src/components/StateBlock`, `WarningNotice`                                                                                                                                                           |
| Contract | `StateBlockPropsBase`: `tone: 'empty' \| 'error'`, `title`, `body?`, `onRetry?`, `retryLabel?`, `retryTestID?`; `WarningNoticePropsBase`: `tone?: 'error' \| 'warning' \| 'info'`, `title`, `children?`, `action?` |

- **Mandatory coverage.** Every Powerup surface renders all of: **loading**
  (§1.7), **empty** (`StateBlock tone="empty"` with a title and, when the
  emptiness has a cause, a body), **error** (`StateBlock tone="error"` with
  `onRetry` when the read can be retried), and — for a transaction-building
  Powerup — the **build failures** below. A blank region is never a state.
- **Error copy is a contract, not text.** Every failure is a translation key
  rendered with `t()`; raw provider text never reaches the screen. A
  transaction-building Powerup maps its `ApiError` with
  `describePowerupBuildError(error, { codes?, fallback? })`, which already
  covers `region_restricted` / `wallet_restricted` (→ `kind: 'unavailable'`,
  the Powerup renders `StateBlock` with the region / wallet copy), `no_route`
  (→ `transaction.errors.noRoute`), `simulation_failed`
  (→ `transaction.errors.simulationFailed`), `missing_parameter` /
  `invalid_parameter` / provider mismatches (→
  `transaction.errors.buildFailed`), the busy family
  (`transaction.errors.networkBusy`), and `not_found`
  (→ `powerups.disabled.maintenance`). A Powerup adds only its own codes
  through `codes` (memo: `note_too_long`).
- **Inline notices** (a warning that does not block, an error beside a form)
  are `WarningNotice`; a field's own error is the field's `error` prop
  (§1.10). No hand-drawn red text.
- **Disabled by reason** (`maintenance` / `region` / `deprecated`) is Home's
  and the catalogue's (§1.1, §1.2); the Powerup has no code for it.

### 1.10 Form fields, buttons, rows, cards, labels

| Block            | Mobile                               | DOM                     | Contract                                                                                                                                                                                                                                                                                      |
| ---------------- | ------------------------------------ | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Text field       | `TextField` (`components/TextInput`) | `TextInput`             | `TextInputPropsBase`: `value`, `onChangeText`, `placeholder?`, `error?`, `maxLength?`, `mono?`, `disabled?`, `autoFocus?`, `onSubmitEditing?`                                                                                                                                                 |
| Search           | `SearchField`                        | `SearchField`           | `SearchFieldPropsBase`                                                                                                                                                                                                                                                                        |
| Primary action   | `PrimaryButton`                      | `PrimaryButton`         | `ButtonPropsBase`: `onPress`, `children: string`, `disabled?`, `loading?`                                                                                                                                                                                                                     |
| Secondary action | `SecondaryButton`                    | `SecondaryButton`       | `ButtonPropsBase` (+ `icon` / `trailingIcon` per platform)                                                                                                                                                                                                                                    |
| Row              | `ListRow`                            | `ListRow`               | `ListRowPropsBase`: `leading`, `title`, `subtitle?`, `titleAccessory?`, `trailing?`, `onPress?`, `tone?`, `padding?`, `emphasis?`, `accessibilityRole?`, `accessibilityLabel?`                                                                                                                |
| Fact             | `KeyValueRow`                        | `KeyValueRow`           | `KeyValueRowPropsBase`: `label`, `value`, `valueTone?`, `labelWeight?`, `action?`, `labelAction?`, `layout?`, `valueFont?`                                                                                                                                                                    |
| Facts block      | `FactsCard`                          | `FactsCard`             | `FactsCardPropsBase`: `title?`, `rows` (`FactsCardRow` = a `KeyValueRow`'s props plus `key`)                                                                                                                                                                                                  |
| Container        | `Card`                               | `Card`                  | `CardPropsBase`: `tone?`, `padding?`, `gap?`, `radius?`, `onPress?`                                                                                                                                                                                                                           |
| Section label    | `SectionLabel`                       | `SectionLabel`          | `SectionLabelPropsBase`: `variant: 'caps' \| 'group' \| 'title'`, `trailing?`, `trailingTone?`                                                                                                                                                                                                |
| Mark             | `IconBubble`                         | `IconBubble`            | `IconBubblePropsBase`: `size`, `tone`, `icon?`, `shape?`                                                                                                                                                                                                                                      |
| Chips            | `Chip` / `ChipGroup`                 | `Chip` / `ChipGroup`    | `ChipPropsBase` / `ChipGroupPropsBase`                                                                                                                                                                                                                                                        |
| Token mark       | `TokenLogo`                          | `TokenLogo`             | `uri`, `symbol`, `size`                                                                                                                                                                                                                                                                       |
| Recalculating    | `PendingValue`                       | `PendingValue`          | `PendingValuePropsBase`: `pending` — a value being refetched breathes in place. NOT a countdown                                                                                                                                                                                               |
| Price chart      | `PriceChart`                         | `PriceChart`            | `PriceChartPropsBase`: `data`, `selectedPeriod`, `onPeriodChange`, `loading?`, `pending?`, `error?` — the token screen's chart, fed by `useCoinMarketData` (owner, 2026-10-09: the SKR Powerup reuses it)                                                                                     |
| Figure           | `StatTile` / `StatGrid`              | `StatTile` / `StatGrid` | `StatTilePropsBase`: `label?`, `value`, `unit?`, `caption?`, `tone?` (`positive` / `negative` / `accent`), `size?` (`sm`…`hero`), `align?`, `pill?`; `StatGridPropsBase`: `items` — equal shares of the row; a value never wraps, it shrinks (mobile) or ends in an ellipsis (DOM) (spec 040) |
| Pill             | `Pill`                               | `Pill`                  | `PillPropsBase`: `label`, `tone` (`neutral` / `accent` / `positive` / `negative` / `success`), `icon?`, `dot?` — read-only; a choice is a `Chip` (spec 040)                                                                                                                                   |
| Share of a whole | `ProgressBar`                        | `ProgressBar`           | `ProgressBarPropsBase`: `value` (0–1), `startLabel?`, `endLabel?`, `accessibilityLabel` — the fill is a percentage of the track (spec 040)                                                                                                                                                    |
| Bars             | `BarChart`                           | `BarChart`              | `BarChartPropsBase`: `values`, `accessibilityLabel` — each bar a share of the tallest, the newest lit; the bars share the row (spec 040)                                                                                                                                                      |

- **Fixed:** a primary is the flesh button, 56 tall, bold label, its geometry
  never a function of state; a commit inside a live form takes a fixed
  narrower step (`componentSizes.copyButtonWidth` × `buttonHeightCompact`,
  as Memo does), full-width only on a terminal screen. A field is the
  control radius with the accent focus edge and the danger error edge; error
  outranks focus. Icons come from `icons.ts` (Phosphor) on both twins, take
  a text token, never their own colour; a Powerup ships no icon assets.
- A label above a field is `SectionLabel variant="caps"`. A supporting line
  under a field has no block, by decision: the only one in the tree belongs to
  a development fixture. The first shipping Powerup that needs one asks for
  the block instead of drawing it (§4).
- **A line that counts down** — "available in about two days", anything whose
  wait is measured in hours or days — is a `KeyValueRow` whose value the screen
  recomputes on its own interval, cleared on unmount. There is no block for
  it and it does not need one: the row is the block, the clock is the
  Powerup's. What it must NOT be is `PendingValue`, which says "this number
  is being refetched", nor §1.7's wait, which is for something ending in this
  session. Ask for a block only when a second capability needs the same line
  (§4).
- **A card of facts is `FactsCard`, never a `Card` with a hand-drawn title.**
  A position, a review block and a fact list are the same object: an optional
  bold title, then the rows. The title's type, the padding, the gap and the
  radius are fixed there. When both twins would pass the same rows, the
  derivation is hoisted into shared and each twin only renders it, the way
  `powerupFactRows` builds the detail's two facts for both.

### 1.11 Motion — what a Powerup may animate

|        |                                                                                                                                                                                          |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shared | `packages/shared/src/theme/durations.ts` (`motionMs`, `motionEasing`, `resolveMotionMs`), `packages/shared/src/motion` (`sink-float`, `wait`, `wavefront`, `crest`, `useFocusModePhase`) |
| Mobile | `apps/mobile/src/utils/sink-and-float.ts` (`floatEntering`, `sinkExiting`), `apps/mobile/src/utils/motion.ts` (`timing`, `curve`), Reanimated `useReducedMotion`                         |
| DOM    | `packages/ui/src/motion` (`SinkFloat`, `floatEntering`, `sinkExiting`, `SlideStack`, `useReducedMotion`)                                                                                 |

- **Allowed:** exactly two verbs. Content that is replaced **sinks and
  floats** (`SinkFloat` on the DOM, `entering={floatEntering(reduceMotion)}`
  / `exiting={sinkExiting(reduceMotion)}` on mobile). A pushed screen
  **slides** (`SlideStack` / the stack's own transition). State changes in
  place use `motionMs.swell`; enters `drift`; exits `ebb`; sheets `rise`;
  the water `tide`. Easing is `motionEasing.current` (or `settle` for a
  value coming to rest). Reduced motion always goes through
  `resolveMotionMs` / the `useReducedMotion` guard.
- **Forbidden:** a custom easing, a literal duration, a bounce, a spinner, a
  transition on layout properties, a second motion vocabulary next to the
  wait, animating the Powerup's own mount (Home already plays the verb),
  animating chrome.

### 1.12 A pushed screen — a surface behind an action on the tab

|          |                                                                                                                                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Mobile   | A sheet the tab raises itself (`PaymentsHistorySheet`: the same rows under `SheetTitle` + subtitle, at the ask sheet's height) — the catalogue's split: sheet on mobile, page on the DOM (owner, 2026-09-17) |
| DOM      | `apps/extension/src/pages/home/powerup-bodies.tsx` → `renderPowerupScreen(id, screen, ctx)`; Home mounts it as the `powerupScreen` page of its stack, pushed with `SlideStack`, back returns to Home         |
| Contract | `PaymentsHistoryPropsBase`: `publicKey`, `networkId`, `onBack` (the sheet's close on mobile). The DOM tab opens it through `onOpenScreen(screen)`; the mobile tab flips its own sheet                        |

- **When:** a list or a detail the user visits and leaves, not something
  they return to — that is a tab (§1.1) — and not a decision — that is a
  sheet (§1.5). Payments' history (every request, paid and expired
  included) behind the tab's clock is the first (owner, 2026-09-16); the
  tab itself keeps only what is still open.
- **Fixed:** the chrome. DOM: `SettingsPanelContent` with `onBack`, `title`
  and `subtitle` — exactly what Activity mounts. Mobile: `BottomSheetContainer`
  with `SheetTitle` and the subtitle under it, the catalogue's header. The
  Powerup draws its rows under that and nothing above it.
- **Fixed:** the page is core's, once. A Powerup adds an entry to
  `renderPowerupScreen` — the same way it adds a tab — and never a page name
  or a `SlideStack` of its own; the off build aliases the entry away. On
  mobile a Powerup never registers a route (§1.1): what it pushes, it raises
  as a sheet.
- **Fixed:** the rows are the tab's own block (`PaymentRequestList` for
  Payments): the screen changes the scope the shared hook is asked for, not
  how a row looks.

## 2. What a Powerup may add

- **Its folder.** Logic, hooks, types, locales, manifest in
  `packages/shared/src/powerups/<id>/`; the mobile screen in
  `apps/mobile/src/components/<Id>Screen` + `apps/mobile/src/screens/<Id>Tab.tsx`;
  the DOM page in `packages/ui/src/components/<Id>Page`; the contract in
  `packages/shared/src/types/ui/<id>-screen.ts`; registration in the three
  entries (`apps/mobile/src/powerups/index.ts`, `packages/ui/src/powerups.ts`
  - `.off.ts`, `apps/extension/src/pages/home/HomePage.tsx`); the folder
    re-exported from `packages/shared/src/powerups/index.ts`, without which
    nothing outside the package can import its hook; the manifest written in
    `<id>/manifest.ts` and imported into `MANIFESTS` in
    `packages/shared/src/powerups/registry.ts`; the locale folder added to
    `POWERUP_LOCALES` in `scripts/check-i18n.mjs`, without which the i18n
    gate passes over the new strings without reading them; a marker in
    `scripts/check-powerups-bundle.mjs`; and the pair in
    `scripts/check-dom-parity.mjs`' `MAP`. The id itself is written once, in
    the manifest: `PowerupId`, `POWERUP_TAB_KEYS` and `HomeSubTabKey` all
    derive from it.
- **New components only inside that folder**, composed from §1's blocks and
  the tokens. Anything two Powerups would share climbs into the kit through
  its own PR (a new `XPropsBase`, both twins, tests) — never as a copy in a
  second Powerup.
- **Its own strings** under `<id>.*` in `locales/en.json` + `locales/es.json`,
  registered in `powerups/locales.ts`, Spanish written by a speaker (voseo
  rioplatense), never guessed.
- **Its own error codes** through `describePowerupBuildError`'s `codes`.
- **Its own persisted state**, through the one seam core offers:
  `usePowerupState<T>(id, initial)` from `packages/shared/src/hooks`, a slice
  of `STORAGE_KEYS.POWERUP_STATE` keyed by the Powerup's id, hydrated once
  and written through, shared by every mounted surface. A Powerup never
  imports `storage` (the boundary lint fails), never invents a key of its
  own, and keys anything per account or per network inside its own slice
  (Payments: `${accountId}:${networkId}`). Turning the Powerup off leaves the
  slice where it is.
- **Direct third-party reads** are about what is read, not about what kind of
  Powerup reads it: a Powerup that builds transactions may still ask a partner
  what it holds or how an order stands. Only to the hosts its manifest's
  `endpoints` declare, with plain `fetch`, and only for facts to display —
  **never for anything that becomes a transaction**. Transaction bytes come
  from the Salmon backend and nowhere else (spec 029 §2.2), which is the line
  that actually matters and the one the "read-only" wording used to blur.
  Never a new dependency without a reviewer's sign-off; never a remote image,
  font or script.

## 3. Reviewer checklist for a Powerup PR

Apply in order; a "no" on any line blocks.

1. **Boundary.** `pnpm turbo run lint` green: nothing under `powerups/**`
   imports `core/signing`, `core/broadcast`, `crypto`, `storage`, account
   classes, `@solana/kit` signing or any other module listed in
   `POWERUP_DOORS` of `eslint.config.js`; no `.signer` / `.keyPair` / mnemonic
   access. The manifest's `endpoints` list matches every network call in the
   folder (grep for `fetch(`, `axios`, `http`).
2. **Manifest honest.** `permissions` matches what leaves the device;
   `networks` matches where the backend builds; `tier` is the author's
   origin only; the generated disclosure reads true.
3. **Twins.** `pnpm check:parity` green with no new `MOBILE_ONLY` /
   `DOM_ONLY` entry; one `XPropsBase`; both `types.ts` extend it; the
   duplication ceiling did not rise (hoist rows and derivations into shared,
   so each twin renders a list it did not build).
4. **Blocks only.** Every visible element is a §1 block or a folder-local
   composition of them: no `<Text style={{color:'#…'}}>`, no MUI, no custom
   modal, no spinner, no icon asset, no literal spacing / size / duration /
   easing. DOM reads colour through `useSemantic()` only.
5. **States.** Loading, empty, error (with retry when retryable), and — for
   a builder — every `describePowerupBuildError` outcome has a screen, with
   `testID`s on each state. A transaction Powerup also handles
   `SolanaOutcomeUnknownError` from `requestSignature`: clear the form, show
   its message, never retry.
6. **Core does the money.** Transaction bytes come from
   `/v1/{networkId}/powerups/{id}/build` only; `requestSignature` is the one
   door; no confirm, wait, or receipt drawn by the Powerup; `pending` and
   `receipt` filled on the proposal.
7. **i18n.** `pnpm check:i18n` green; every string via `t('<id>.…')`; EN and
   ES both present; no orphan keys.
8. **Tests.** Vitest for the shared logic and the DOM twin, Jest for the
   mobile twin; coverage floors of the touched packages unchanged or higher.
9. **Bundle.** A marker string in `scripts/check-powerups-bundle.mjs`
   `MARKERS`; a Powerups-off build proves the Powerup absent.
10. **Backend first** for a builder: the endpoint exists and was reviewed
    before the client PR; the client PR only consumes it. For a core Powerup
    that backend half is the same author's, and lands first; for a community
    one it is not theirs to write, so the contribution waits on it.
11. **No new dependency, no remote asset, no seed material anywhere**
    (`pnpm check:no-secrets`).

## 4. When a block is missing

A Powerup that needs something this inventory does not have **does not draw
it**. Not inside its folder, not "just this once", not as a small exception
that only this one needs — that is how two Powerups end up with two versions
of the same thing and the kit ends up with neither.

What it does instead: stop, and open the gap as a decision. The record of
those decisions — what was asked, what was answered, what was deliberately
not built and what would reopen it — is kept outside this repo, with the
product, because a list of missing blocks is also a list of what is being
built next.

A reviewer who meets a hand-drawn block in a PR asks for that record rather
than for a redesign. A maintainer has it; a contributor asks a maintainer.
