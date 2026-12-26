/**
 * UI Component Types (Platform-Agnostic)
 *
 * This module exports base types for UI components that are used across
 * both mobile (apps/mobile) and web (apps/extension) apps.
 *
 * Platform-specific versions (with ViewStyle or CSSProperties) should
 * extend these base types in their respective packages.
 */

// Testable (shared test-label contract)
export type { Testable } from './testable';

// DataAttribution (a data provider's credit, e.g. CoinGecko's)
export type { DataAttributionPropsBase } from './data-attribution';

// Token Selector

// Token Market Data
export type { MarketData, TokenMarketDataPropsBase } from './token-market-data';

// Token List
export type {
  TokenListBlockchain,
  TokenListFoldRowPropsBase,
  TokenListItemPropsBase,
  TokenListPropsBase,
} from './token-list';
export type { StakeAccountCard, StakeAccountsBodyPropsBase } from './stake-accounts';
export type { SkrScreenPropsBase } from './skr-screen';
export type { BlockListPropsBase, KitBlock, KitCardPropsBase, KitRowPropsBase } from './block-list';
export type { PillPropsBase, PillTone } from './pill';
export { pillColorsFor } from './pill';
export type { BarChartPropsBase } from './bar-chart';
export { barHeights } from './bar-chart';
export type { ProgressBarPropsBase } from './progress-bar';
export { progressPercent } from './progress-bar';
export type { StatGridPropsBase, StatTilePropsBase, StatTileSize, StatTileTone } from './stat-tile';
export { STAT_MIN_FONT_SCALE, STAT_SIZES, statInkFor } from './stat-tile';
export type { TokenLogoPropsBase } from './token-logo';
export type { SpinnerPropsBase } from './spinner';
export { SPINNER_DEFAULT_SIZE, SPINNER_LARGE_FROM } from './spinner';

// NFT Card
export type { NftCardPropsBase, NftCardSkeletonPropsBase } from './nft-card';
export type { NftMediaPropsBase } from './nft-media';

// NFTs Tab
export type { NftsTabPropsBase } from './nfts-tab';

// Price Chart
export type { PriceChartPropsBase } from './price-chart';

// Pending Value
export type { PendingValuePropsBase } from './pending-value';
export type { ValueActionsRowPropsBase } from './value-actions-row';

// Send Sheet
export type {
  SendStep,
  SendToken,
  SendRecipient,
  SendRequest,
  RecipientInputPropsBase,
  TokenSelectListPropsBase,
  StepTokenSelectProps,
  TokenPickerSheetPropsBase,
  SendFailurePropsBase,
  SendContact,
  SendOwnWallet,
  UseSendContactsResult,
} from './send-sheet';

// Warning Notice
export type { WarningNoticeTone, WarningNoticePropsBase } from './warning-notice';
export type { RecipientCheckNoticePropsBase, RecipientCheckStatus } from './recipient-check-notice';

// Transaction History — the row and the pieces the row and the detail share
export type {
  TransactionItemPropsBase,
  AddressCopyRowPropsBase,
  ExplorerLinkButtonPropsBase,
  TransactionMarkPropsBase,
  AddressTruncate,
} from './transaction-history';

// Wallet Init Error Screen
export type { WalletInitErrorScreenPropsBase } from './wallet-init-error-screen';

// Input Address
export type { InputAddressPropsBase } from './input-address';

// Balance Card
export type {
  BlockchainNetworkInfo,
  BlockchainBalance,
  BalanceCardPropsBase,
  BalanceCardCarouselPropsBase,
} from './balance-card';

// Balance Header — the carousel contract plus the money controls
export type { BalanceHeaderPropsBase } from './balance-header';

// Derived Accounts Sheet — which funded paths become wallets
export type { DerivedAccountFind, DerivedAccountsSheetPropsBase } from './derived-accounts-sheet';

// Step Indicator
export type { StepIndicatorProps, StepIndicatorPropsBase } from './step-indicator';

// QR Code
export type { QRCodePropsBase } from './qr-code';

// Receive Sheet
export type { ReceiveSheetPropsBase } from './receive-sheet';

// Token About
export type { TokenAboutPropsBase } from './token-about';

// Blur Container
export type { BlurTint, BlurContainerPropsBase } from './blur-container';

// Transaction Detail Modal
export type { TransactionDetailPropsBase } from './transaction-detail-modal';

// Wallet Header
export type { WalletHeaderPropsBase } from './wallet-header';

// Avatar Picker
export type { NftAvatarItem, AvatarPickerPropsBase } from './avatar-picker';

// Accounts Panel
export type { AccountsPanelPropsBase } from './accounts-panel';

// Account Edit Panel
export type { AccountEditPanelPropsBase } from './account-edit-panel';

// Account Add Panel
export type {
  AccountAddStep,
  AccountAddPanelPropsBase,
  SeedVaultAccess,
  SeedVaultListedAccount,
} from './account-add';

// Security Panel
export type { SecurityPanelPropsBase } from './security-panel';

// Backup Panel
export type { BackupPanelPropsBase } from './backup-panel';
export type { PhraseBackupSheetPropsBase } from './phrase-backup-sheet';

// Private Key Panel
export type { PrivateKeyPanelPropsBase } from './private-key-panel';

// About Panel
export type { AboutPanelPropsBase } from './about-panel';

// Pending Activity Banner
export type {
  PendingActivityBannerPropsBase,
  PendingActivityItem,
  PendingActivityKind,
} from './pending-activity-banner';

// Onboarding Layout
export type { OnboardingLayoutPropsBase } from './onboarding-layout';

// Settings panels — the selectors, the layout, the confirm sheet and the
// small twins that grew a DOM half in lot 4B
export type {
  AppearanceSelectorPropsBase,
  CurrencySelectorPropsBase,
  ExplorerSelectorPropsBase,
  LanguageSelectorPropsBase,
  SupportSelectorPropsBase,
  TrustedAppsSelectorPropsBase,
  AddressBookPanelPropsBase,
  AddressAddPanelPropsBase,
  AddressEditPanelPropsBase,
  SettingsScreenLayoutPropsBase,
  SettingsSelectorListPropsBase,
  AccountNamePanelPropsBase,
  ConfirmSheetPropsBase,
  DerivedAccountCardPropsBase,
  WatchOnlyBadgePropsBase,
  AddressFormPropsBase,
  RevealCoverPropsBase,
  AccountAvatarPropsBase,
  UseAddressBookFormResult,
} from './settings-panels';

// Home Tab Order Sheet
export type { HomeTabOrderTab, HomeTabOrderSheetPropsBase } from './home-tab-order-sheet';
export type {
  PowerupsCatalogEntry,
  PowerupsCatalogEntryDetails,
  PowerupsCatalogDisclosureLine,
  PowerupsCatalogPropsBase,
} from './powerups-catalog';
export type { PowerupIconName } from './powerup-icon';
export type { FactsCardPropsBase, FactsCardRow } from './facts-card';
export type { PowerupsFabPropsBase } from './powerups-fab';
export type { PowerupBadgeTier, PowerupBadgePropsBase } from './powerup-badge';

// ---------------------------------------------------------------------------
// The kit — the contracts mobile and the DOM both implement (spec 028, lot 2)
// ---------------------------------------------------------------------------

// Card
export type { CardTone, CardPadding, CardRadius, CardPropsBase } from './card';
export { CARD_GLOW, CARD_PADDINGS, CARD_RADII, cardTonesFor } from './card';

// List Row
export type { ListRowPadding, ListRowEmphasis, ListRowPropsBase } from './list-row';

// Icon Bubble
export type { IconBubbleSize, IconGlyphProps, IconBubblePropsBase } from './icon-bubble';

// Key Value Row
export type { KeyValueTone, KeyValueRowPropsBase } from './key-value-row';

// Toggle
export type { TogglePropsBase } from './toggle';
export { valueInkFor } from './key-value-row';

// Amount Entry Card
export type { AmountEntryCardPropsBase } from './amount-entry-card';

// Section Label
export type { SectionLabelVariant, SectionLabelPropsBase } from './section-label';

// WalletFamily - a wallet and its derived wallets, tied by a rail
export type { WalletFamilyPropsBase } from './wallet-family';

// Chip
export type { ChipSize, ChipVariant, ChipPropsBase, ChipOption, ChipGroupPropsBase } from './chip';

// Underline Tabs
export type { UnderlineTab, UnderlineTabsSize, UnderlineTabsPropsBase } from './underline-tabs';

// Search Field
export type { SearchFieldPropsBase } from './search-field';

// State Block
export type { StateBlockTone, StateBlockPropsBase } from './state-block';
export type { ActivityStatesPropsBase } from './activity-states';

// Button
export type {
  ButtonPropsBase,
  TextButtonPropsBase,
  SecondaryButtonPropsBase,
  SecondaryButtonTone,
} from './button';

// Screen Header
export type { ScreenHeaderPropsBase } from './screen-header';

// Sheet
export type { SheetTitlePropsBase, BottomSheetContainerPropsBase } from './sheet';
export type { SheetParentHandle, SheetTurn, SheetTurnMotion } from './sheet-turn';

// Thermocline
export type { ThermoclineTier, ThermoclinePropsBase } from './thermocline';

// Portfolio Sub Tabs
export type { PortfolioSubTab, PortfolioSubTabsPropsBase } from './portfolio-sub-tabs';

// Skeleton
export type { ShimmerRectPropsBase, SkeletonRowPropsBase } from './skeleton';

// Receipt Screen
export type {
  ReceiptScreenAction,
  TransferReceiptScreenPropsBase,
  ExchangeReceiptScreenPropsBase,
  ReceiptScreenPropsBase,
} from './receipt-screen';

// Brand Mark
export type { BrandMarkPropsBase, WordmarkPropsBase } from './brand-mark';

// Lock Screen
export type { LockScreenPropsBase, ResetConfirmPropsBase } from './lock-screen';
export { resetSheetsCopy } from './lock-screen';

// Password Input
export type {
  PasswordInputPropsBase,
  PasswordStrength,
  PasswordStrengthBarPropsBase,
} from './password-input';

// Seed Phrase
export type {
  SeedWordValidationState,
  SeedWordGridPropsBase,
  SeedWordInputPropsBase,
  SeedPhraseEntryPropsBase,
} from './seed-phrase';

// Press Specular
export { SPECULAR_RADIUS, SPECULAR_OPACITY } from './press-specular';
export type { PressSpecularPropsBase } from './press-specular';

// dApp approval (the signing gate)
export type {
  DAppConnectApprovalViewPropsBase,
  DAppSignInApprovalViewPropsBase,
  DAppSignMessageApprovalViewPropsBase,
  DAppBatchItem,
  DAppTransactionApprovalViewPropsBase,
  SigningAccount,
  SiwsFields,
  TransactionEffectsCardPropsBase,
} from './dapp-approval';

// The ground
export type { DepthBackgroundPropsBase } from './depth-background';
export type { ScalesBackgroundPropsBase, ScalesVariant } from './scales-background';
export type { FleshBackgroundPropsBase } from './flesh-background';

// Blockchain marks
export type { BlockchainMarkPropsBase } from './blockchain-mark';

// The plain text field
export type { TextInputPropsBase } from './text-input';

export type { MemoScreenPropsBase } from './memo-screen';
export type { SwapScreenPropsBase } from './swap-screen';
export type {
  PaymentRequestListPropsBase,
  PaymentRequestRow,
  PaymentRequestSheetPropsBase,
  PaymentRequestStatusView,
  PaymentsAskSheetPropsBase,
  PaymentsFormView,
  PaymentsHistoryPropsBase,
  PaymentsScreenPropsBase,
} from './payments-screen';

// Core's confirmation screen (spec 027 §2)
export type {
  ConfirmationDetailsCardPropsBase,
  ConfirmationExchangePropsBase,
  TransactionConfirmationPropsBase,
  RequesterRowPropsBase,
} from './transaction-confirmation';
export { requesterIconSource } from './transaction-confirmation';

// Solana Pay transaction request: the merchant sheet (spec 043)
export type {
  SolanaPayRequestPropsBase,
  SolanaPayRequestSheetPropsBase,
} from './solana-pay-request-sheet';
