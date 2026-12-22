/**
 * @salmon/ui - Shared web UI components
 *
 * React DOM + MUI components for apps/extension.
 * All components use design tokens from @salmon/shared for consistent styling.
 */

// Button components - Primary, Secondary, and Text action buttons
export { PrimaryButton } from './PrimaryButton';
export { SecondaryButton } from './SecondaryButton';
export { TextButton } from './TextButton';
export type { PrimaryButtonProps } from './PrimaryButton';
export type { SecondaryButtonProps } from './SecondaryButton';
export type { TextButtonProps } from './TextButton';

// The blockchain marks — brand assets, hand-drawn on both platforms
export { SolanaSvgIcon, BitcoinSvgIcon, EthereumSvgIcon } from './Icon';
export type { BlockchainMarkProps } from './Icon';

// WalletHeader - Account info and settings navigation
export { WalletHeader } from './WalletHeader';
export type { WalletHeaderProps } from './WalletHeader';

// TokenList - Token list display components
export { TokenList, TokenListFoldRow, TokenListItem, TokenListSkeleton } from './TokenList';
export { BlockList } from './BlockList';
export type { BlockListProps } from './BlockList';
export { StakeAccountsPage } from './StakeAccountsPage';
export type { StakeAccountsPageProps } from './StakeAccountsPage';
// TokenLogo - a token's mark, the same one the list, the picker, the detail and the receipt draw
export { TokenLogo } from './TokenLogo';
export type { TokenLogoProps } from './TokenLogo';
export type {
  TokenListFoldRowProps,
  TokenListItemProps,
  TokenListProps,
  TokenListSkeletonProps,
} from './TokenList';

// LoadingScreen - Animated loading overlay
export { LoadingScreen } from './LoadingScreen';
export type { LoadingScreenProps } from './LoadingScreen';

// PriceChart - Token price history chart with time period selector
export { PriceChart } from './PriceChart';
export type { PriceChartProps } from './PriceChart';

// TokenAbout - the "About" card: description, contract copy row, website link
export { TokenAbout } from './TokenAbout';
export type { TokenAboutProps } from './TokenAbout';

// TokenMarketData - the "Market data" card of KeyValueRows
export { TokenMarketData } from './TokenMarketData';
export type { MarketData, TokenMarketDataProps } from './TokenMarketData';

// SettingsPanelStack - Stacking panel system for settings navigation
export { SettingsPanelStack } from './SettingsPanelStack';
export type {
  SettingsPanelStackProps,
  SettingsRowValues,
  PanelContentProps,
  PanelRenderer,
  PanelRegistry,
} from './SettingsPanelStack';

// WatchOnlyBadge - Marks a wallet that can be read but not operated
export { WatchOnlyBadge } from './WatchOnlyBadge';
export type { WatchOnlyBadgeProps } from './WatchOnlyBadge';

// WalletFamily - a wallet and its derived wallets, tied by a rail
export { WalletFamily } from './WalletFamily';
export type { WalletFamilyProps } from './WalletFamily';

// WalletsScreen - CORE 10: the wallets, a screen (spec 028 ruling 3)
export { WalletsScreen } from './WalletsScreen';
export type { WalletsScreenProps } from './WalletsScreen';

// BrandMark - the salmon mark, drawn from the vector rather than Logo.png
export { BrandMark, Wordmark } from './BrandMark';
export type { BrandMarkProps, WordmarkProps } from './BrandMark';

// OnboardingLayout - the DOM half of the onboarding slot grid
export {
  OnboardingLayout,
  OnboardingTitle,
  OnboardingDescription,
  ReservedSlot,
} from './OnboardingLayout';
export type {
  OnboardingLayoutProps,
  OnboardingTextProps,
  ReservedSlotProps,
} from './OnboardingLayout';

// LockScreen - the shared unlock screen for web and extension
export { LockScreen } from './LockScreen';
export type { LockScreenProps } from './LockScreen';

// ScreenHeader - Common header for onboarding/auth screens
export { ScreenHeader } from './ScreenHeader';
export type { ScreenHeaderProps } from './ScreenHeader';

// StepIndicator - Progress indicator for multi-step flows
export { StepIndicator } from './StepIndicator';
export type { StepIndicatorProps } from './StepIndicator';

// BlurContainer - Blur effect container with backdrop-filter
export { BlurContainer } from './BlurContainer';
export type { BlurContainerProps, BlurTint } from './BlurContainer';

// FadeThrough - keyed top-level content change under a persistent frame
export { FadeThrough } from './FadeThrough';
export type { FadeThroughProps } from './FadeThrough';

// SinkFloat - keyed content change that speaks the transition verb: sink, beat, float
export { SinkFloat } from './SinkFloat';
export type { SinkFloatProps } from './SinkFloat';

// PendingValue - a value being recalculated inside a container that stays put
export { PendingValue } from './PendingValue';
export type { PendingValueProps } from './PendingValue';
// ValueActionsRow - a line of text with the controls that act on it pinned right
export { ValueActionsRow } from './ValueActionsRow';
export type { ValueActionsRowProps } from './ValueActionsRow';

// PendingActivityBanner - Global in-flight transaction surface
export { PendingActivityBanner } from './PendingActivityBanner';
export type { PendingActivityBannerProps } from './PendingActivityBanner';

// WarningNotice - Icon-led alert banner for security/failure states
export { WarningNotice } from './WarningNotice';
export type { WarningNoticeProps, WarningNoticeTone } from './WarningNotice';

// RecipientCheckNotice - Noventia's recipient check on the send review
export { RecipientCheckNotice } from './RecipientCheckNotice';
export type { RecipientCheckNoticeProps } from './RecipientCheckNotice';

// WalletInitErrorScreen - blocking gate for failed wallet initialization
export { WalletInitErrorScreen } from './WalletInitErrorScreen';
export type { WalletInitErrorScreenProps } from './WalletInitErrorScreen';

// ScalesBackground - Repeating fish scales pattern background
export { ScalesBackground } from './ScalesBackground';
export type { ScalesBackgroundProps, ScalesVariant } from './ScalesBackground';

export { Thermocline } from './Thermocline';
export type { ThermoclineProps, ThermoclineTier } from './Thermocline';

// DepthBackground - the water column's ground: the depth ramp
export { DepthBackground } from './DepthBackground';
export type { DepthBackgroundProps } from './DepthBackground';

// WaterColumn - the ground the whole app stands in: ramp, deep field
export { WaterColumn, waterColumnHost } from './WaterColumn';

// FleshBackground - the myoseptal texture inside a salmon fill
export { FleshBackground } from './FleshBackground';
export type { FleshBackgroundProps } from './FleshBackground';

// PasswordInput - Secure password input with visibility toggle and strength indicator
export { PasswordInput, PasswordStrengthBar } from './PasswordInput';
export type { PasswordInputProps, PasswordStrengthBarProps } from './PasswordInput';

// QRCode - QR code display component
export { QRCode } from './QRCode';
export type { QRCodeProps } from './QRCode';

// InputAddress - the recipient field (mobile's RecipientInput) and the connected InputAddress
export { InputAddress, RecipientInput, useAddressValidation } from './InputAddress';
export type {
  BlockchainType,
  InputAddressProps,
  RecipientInputProps,
  UseAddressValidationParams,
  UseAddressValidationResult,
  ValidationCallbackResult,
  ValidationState,
} from './InputAddress';

// NftCard - NFT display card for grid layouts
export { NftCard, NftCardSkeleton } from './NftCard';
export type { NftCardProps, NftCardSkeletonProps, NftData } from './NftCard';

// NftDetailPage - Full-page NFT detail view with image, attributes, and actions
export { NftDetailPage } from './NftDetailPage';
export { NftMedia } from './NftMedia';
export type { NftMediaProps } from './NftMedia';
export type { NftAttribute, NftDetailData, NftDetailPageProps } from './NftDetailPage';

// TokenDetailPage - the token detail screen: balance, chart, market data, about
export { TokenDetailContent, TokenDetailPage } from './TokenDetailPage';
export type { TokenDetailContentProps, TokenDetailPageProps } from './TokenDetailPage';

// ReceiveSheet - Receive address dialog with QR code
export { ReceiveSheet } from './ReceiveSheet';
export type { ReceiveSheetProps } from './ReceiveSheet';

// The transaction-display things Activity and the detail share — filed by what they are.
export { AddressCopyRow } from './AddressCopyRow';
export type { AddressCopyRowProps } from './AddressCopyRow';
export { ExplorerLinkButton } from './ExplorerLinkButton';
export type { ExplorerLinkButtonProps } from './ExplorerLinkButton';
export { TransactionMark, transactionTypeConfigFor, TYPE_LABEL_KEYS } from './TransactionMark';
export type { TransactionMarkProps } from './TransactionMark';

// TransactionDetail - one transaction's facts, as a step inside the Activity page
export { TransactionDetail } from './TransactionDetail';
export type { TransactionDetailProps } from './TransactionDetail';

// ActivityPage - the Activity page: list and detail steps
export { ActivityPage, TransactionItem } from './ActivityPage';
export type {
  Transaction,
  TransactionFee,
  ActivityPageProps,
  TransactionItemProps,
  TransactionTokenAmount,
  TransactionStatus as TxStatus,
  TransactionType as TxType,
} from './ActivityPage';

// SendPage - the send flow: recipient, amount, review, receipt (mobile's send routes)
export { SendFailure, SendPage } from './SendPage';
// The token picker: Send's, and any Powerup's that picks a token.
export { TokenPickerSheet } from './TokenPickerSheet';
export type { TokenPickerSheetProps } from './TokenPickerSheet';
export { TokenSelectList } from './TokenSelectList';
export type { TokenSelectListProps } from './TokenSelectList';
export type { SendFailureProps, SendPageProps, SendStep, SendToken } from './SendPage';

// TransactionConfirmation - core's confirmation screen and the cover it opens in
// (spec 027 §2). The Powerup pages (MemoPage, PowerupsPage) are NOT exported
// here: the extension imports them through `@salmon/ui/powerups`, the entry
// the build flag aliases.
export {
  ConfirmationButtons,
  ConfirmationDetailsCard,
  ConfirmationExchange,
  ConfirmationHost,
  RequesterRow,
  TransactionConfirmation,
} from './TransactionConfirmation';

// SolanaPayRequestSheet - the merchant a Solana Pay link names, while the payment is prepared (spec 043)
export { SolanaPayRequest, SolanaPayRequestSheet } from './SolanaPayRequestSheet';
export type { SolanaPayRequestProps, SolanaPayRequestSheetProps } from './SolanaPayRequestSheet';
export type {
  ConfirmationButtonsProps,
  ConfirmationDetailsCardProps,
  ConfirmationExchangeProps,
  ConfirmationRow,
  ProposalDisplay,
  RequesterRowProps,
  TransactionConfirmationProps,
} from './TransactionConfirmation';

// The dApp approval views, for the extension
export { DAppConnectApprovalView } from './DAppConnectApprovalView';
export type { DAppConnectApprovalViewProps } from './DAppConnectApprovalView';
export { DAppSignInApprovalView } from './DAppSignInApprovalView';
export type { DAppSignInApprovalViewProps } from './DAppSignInApprovalView';
export { DAppSignMessageApprovalView } from './DAppSignMessageApprovalView';
export type { DAppSignMessageApprovalViewProps } from './DAppSignMessageApprovalView';
export { DAppTransactionApprovalView } from './DAppTransactionApprovalView';
export type { DAppTransactionApprovalViewProps } from './DAppTransactionApprovalView';

// HoldToApproveButton - generic press-and-hold confirm control
export { HoldToApproveButton } from './HoldToApproveButton';
export type { HoldToApproveButtonProps } from './HoldToApproveButton';

// The onboarding screens, on the slot grid
export { AnalyticsConsentPage } from './AnalyticsConsentPage';
export type { AnalyticsConsentPageProps } from './AnalyticsConsentPage';
export { CreateWalletPage } from './CreateWalletPage';
export type { CreateWalletPageProps } from './CreateWalletPage';
export { NetworkChoicePage } from './NetworkChoicePage';
export type { NetworkChoicePageProps } from './NetworkChoicePage';
export { PasswordPage } from './PasswordPage';
export type { PasswordPageProps } from './PasswordPage';
export { RecoverWalletPage } from './RecoverWalletPage';
export type { RecoverWalletPageProps } from './RecoverWalletPage';
export { SelectOptionsPage } from './SelectOptionsPage';
export type { SelectOptionsPageProps } from './SelectOptionsPage';
export { SuccessPage } from './SuccessPage';
export type { SuccessPageProps } from './SuccessPage';

// ConfirmDialog - the confirmation sheet for destructive actions (mobile's ConfirmSheet)
export { ConfirmDialog } from './ConfirmDialog';
export type { ConfirmDialogProps } from './ConfirmDialog';

// VaultRefusedDialog - a refused save, with the lock screen's reset as the way out
export { VaultRefusedDialog } from './ResetConfirm';

// TextInput - a Card holding an input, the settings screens' plain field
export { TextInput } from './TextInput';
export type { TextInputProps } from './TextInput';

// SeedPhrase - Seed word display grid and validation input
export { SeedPhraseEntry } from './SeedPhraseEntry';
export type { SeedPhraseEntryProps } from './SeedPhraseEntry';
export { SeedWordGrid } from './SeedWordGrid';
export type { SeedWordGridProps } from './SeedWordGrid';
export { SeedWordInput } from './SeedWordInput';
export type { SeedWordInputProps } from './SeedWordInput';

// ExplorerSelector - Block explorer selection for settings
export { ExplorerSelector } from './ExplorerSelector';

// LanguageSelector - Language selection for settings
export { LanguageSelector } from './LanguageSelector';

// AppearanceSelector - System / Light / Dark for settings
export { AppearanceSelector } from './AppearanceSelector';

// TrustedAppsSelector - Connected dApps management for settings
export { TrustedAppsSelector } from './TrustedAppsSelector';

// SupportSelector - Help & Support for settings
export { SupportSelector } from './SupportSelector';

// CurrencySelector - Currency selection for settings
export { CurrencySelector } from './CurrencySelector';

// SettingsSelectorList - Generic settings selection list
export { SettingsSelectorList } from './SettingsSelectorList';

// SettingsPanelContent - Settings panel content layout wrapper
export { SettingsPanelContent } from './SettingsPanelContent';
export type { SettingsPanelContentProps } from './SettingsPanelContent';

// DerivedAccountCard - Selectable account card for derived account discovery
export { DerivedAccountCard, DerivedAccountCardSkeleton } from './DerivedAccountCard';
export type {
  DerivedAccountCardProps,
  DerivedAccountCardSkeletonProps,
} from './DerivedAccountCard';

// AccountsPanel - Account list management
export { AccountsPanel } from './AccountsPanel';
export type { AccountsPanelProps } from './AccountsPanel';

// AccountEditPanel - Account edit menu
export { AccountEditPanel } from './AccountEditPanel';
export type { AccountEditPanelProps } from './AccountEditPanel';

// AccountNamePanel - Account name editing
export { AccountNamePanel } from './AccountNamePanel';
export type { AccountNamePanelProps } from './AccountNamePanel';

// AccountAvatarPanel - Account avatar/profile picture selection
export { AccountAvatarPanel } from './AccountAvatarPanel';
export type { AccountAvatarPanelProps } from './AccountAvatarPanel';

// AccountAddPanel - Multi-step account creation flow
export { AccountAddPanel } from './AccountAddPanel';
export type { AccountAddPanelProps } from './AccountAddPanel';

// SecurityPanel - Change password with strength indicator
export { SecurityPanel } from './SecurityPanel';
export type { SecurityPanelProps } from './SecurityPanel';

// BackupPanel - Seed phrase reveal and copy
export { BackupPanel } from './BackupPanel';
export type { BackupPanelProps } from './BackupPanel';

// PhraseBackupSheet - the recovery-phrase check (DEV-208)
export { PhraseBackupSheet } from './PhraseBackupSheet';
export type { PhraseBackupSheetProps } from './PhraseBackupSheet';

// PrivateKeyPanel - Private key reveal per network
export { PrivateKeyPanel } from './PrivateKeyPanel';
export type { PrivateKeyPanelProps } from './PrivateKeyPanel';

// AddressBookPanel - Contact list management
export { AddressBookPanel } from './AddressBookPanel';

// AddressForm - the fields both address-book panels draw
export { AddressForm } from './AddressForm';

// AddressAddPanel - Add new contact
export { AddressAddPanel } from './AddressAddPanel';

// AddressEditPanel - Edit existing contact
export { AddressEditPanel } from './AddressEditPanel';

// AboutPanel - App info and external links
export { AboutPanel } from './AboutPanel';
export type { AboutPanelProps } from './AboutPanel';

// ---------------------------------------------------------------------------
// The kit on the DOM — the mobile kit's twins (spec 028, lot 2)
// ---------------------------------------------------------------------------

// Card - the one content container the redesign composes everything from
export { Card } from './Card';
export type { CardPadding, CardProps, CardRadius, CardTone } from './Card';

export { AmountEntryCard } from './AmountEntryCard';
export type { AmountEntryCardProps } from './AmountEntryCard';

// ListRow - a Card laid out as leading mark / title stack / trailing slot
export { ListRow, RowPress, StopPress } from './ListRow';
export type { ListRowEmphasis, ListRowPadding, ListRowProps } from './ListRow';

// SectionLabel - the three sizes of heading that sit above a block
export { SectionLabel } from './SectionLabel';
export type { SectionLabelProps, SectionLabelVariant } from './SectionLabel';

// KeyValueRow - a label and its value, with an optional trailing action
export { KeyValueRow } from './KeyValueRow';
export type { KeyValueRowProps, KeyValueTone } from './KeyValueRow';

// Chip - the pill: a badge, an action, or a filter with a selected state
export { Chip, ChipGroup } from './Chip';
export type { ChipGroupProps, ChipOption, ChipProps, ChipSize, ChipVariant } from './Chip';

// UnderlineTabs - mutually exclusive options under a travelling underline
export { UnderlineTabs } from './UnderlineTabs';
export type { UnderlineTab, UnderlineTabsProps, UnderlineTabsSize } from './UnderlineTabs';

// SearchField - the one search input the kit draws
export { SearchField } from './SearchField';
export type { SearchFieldProps } from './SearchField';

// Spinner - the small inline wait (a field, a row, a working button); a whole surface waits with LoadingScreen
export { Spinner } from './Spinner';
export type { SpinnerProps } from './Spinner';

// PressSpecular - the light a press puts on a surface
export { PressSpecular, setSpecularOrigin } from './PressSpecular';
export type { PressSpecularProps } from './PressSpecular';
// Toggle - the kit's on/off control (a settings row's switch, a Powerup's install control)
export { Toggle } from './Toggle';
export type { ToggleProps } from './Toggle';

// Hostname - a hostname rendered whole, never clipped at its deciding end
export { Hostname } from './Hostname';

// IconBubble - the well every glyph in the redesign sits inside
export { IconBubble } from './IconBubble';
export type {
  IconBubbleProps,
  IconBubbleRadius,
  IconBubbleShape,
  IconBubbleSize,
  IconBubbleTone,
  IconGlyphProps,
} from './IconBubble';

// ShimmerRect / SkeletonRow - the placeholder atoms, and the row they compose
export { ShimmerRect } from './ShimmerRect';
export type { ShimmerRectProps } from './ShimmerRect';
export { FactsCard } from './FactsCard';
export type { FactsCardProps } from './FactsCard';
export { SkeletonRow } from './SkeletonRow';
export type { SkeletonRowProps } from './SkeletonRow';

// StateBlock - the empty and failed answer for a list or section, one shape
export { StateBlock } from './StateBlock';
export type { StateBlockProps, StateBlockTone } from './StateBlock';

// PortfolioSubTabs - the Home sub-tab row plus its order button
export { PortfolioSubTabs } from './PortfolioSubTabs';
export type { PortfolioSubTab, PortfolioSubTabsProps } from './PortfolioSubTabs';

// BottomSheetContainer - the sheet, on <dialog>: Escape and backdrop close it
export { BottomSheetContainer, SheetTitle, SHEET_EXIT_MS } from './BottomSheetContainer';
export type { BottomSheetContainerProps, SheetTitleProps } from './BottomSheetContainer';

// ReceiptScreen - the transfer and exchange receipts, one entry point
export { ReceiptScreen } from './ReceiptScreen';
export type {
  ExchangeReceiptScreenProps,
  ReceiptScreenAction,
  ReceiptScreenProps,
  TransferReceiptScreenProps,
} from './ReceiptScreen';

// BalanceHeader - the balance block of the redesigned Home: chain pages, the
// two money circles, the Activity pill
export { BalanceHeader } from './BalanceHeader';
export type { BalanceHeaderProps } from './BalanceHeader';

// HomeTabOrderSheet - where the user arranges Home's sub-tabs
export { HomeTabOrderSheet } from './HomeTabOrderSheet';
export type { HomeTabOrderSheetProps } from './HomeTabOrderSheet';

// PowerupsFab - the `+` that opens the Powerups catalogue over Home. The
// catalogue itself is NOT here: it reaches the app through `@salmon/ui/powerups`,
// the entry the build flag aliases.
export { PowerupsFab } from './PowerupsFab';
export type { PowerupsFabProps } from './PowerupsFab';
export { PowerupBadge } from './PowerupBadge';
// DataAttribution - a data provider's mandatory credit (CoinGecko), once per screen
export { DataAttribution } from './DataAttribution';
export type { DataAttributionProps } from './DataAttribution';
export type { PowerupBadgeProps, PowerupTier } from './PowerupBadge';

// DerivedAccountsSheet - which of a seed's funded paths become wallets
export { DerivedAccountsSheet } from './DerivedAccountsSheet';
export type { DerivedAccountsSheetProps } from './DerivedAccountsSheet';

// NftsTab - the NFTs sub-tab of Home: one grid, on the active network
export { NftsTab } from './NftsTab';
export type { NftsTabProps } from './NftsTab';

// RevealCover - the bedrock gate over an unrevealed secret
export { RevealCover } from './RevealCover';

// AccountAvatar - the identity well a wallet row carries
export { AccountAvatar } from './AccountAvatar';
