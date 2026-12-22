// =============================================================================
// Mobile Components - Barrel Exports
// =============================================================================

// ---------------------------------------------------------------------------
// Foundation
// ---------------------------------------------------------------------------

// --- Primitive kit (redesign) ---------------------------------------------

export { Card } from './Card';

export { AmountEntryCard } from './AmountEntryCard';
export type { AmountEntryCardProps } from './AmountEntryCard';

// TextField - the plain text field: a Card holding a TextInput
export { TextField } from './TextInput';
export type { TextFieldProps } from './TextInput';
export type { CardPadding, CardProps, CardRadius, CardTone } from './Card';

export { KeyValueRow } from './KeyValueRow';
export type { KeyValueRowProps, KeyValueTone } from './KeyValueRow';

export { ListRow } from './ListRow';
export type { ListRowPadding, ListRowProps } from './ListRow';

export { IconBubble } from './IconBubble';
export { Spinner } from './Spinner';
export type { SpinnerProps } from './Spinner';
export { PressSpecular } from './PressSpecular';
export type { PressSpecularProps } from './PressSpecular';
export { Toggle } from './Toggle';
export type { ToggleProps } from './Toggle';
export { WalletInitErrorScreen } from './WalletInitErrorScreen';
export { UpdateRequiredScreen } from './UpdateRequiredScreen';
export type { UpdateRequiredScreenProps } from './UpdateRequiredScreen';
export type {
  IconBubbleProps,
  IconBubbleShape,
  IconBubbleSize,
  IconBubbleTone,
  IconGlyphProps,
} from './IconBubble';

export { Chip, ChipGroup } from './Chip';
export type { ChipGroupProps, ChipOption, ChipProps, ChipSize, ChipVariant } from './Chip';

export { SectionLabel } from './SectionLabel';
export type { SectionLabelProps, SectionLabelVariant } from './SectionLabel';

export { StateBlock } from './StateBlock';
export type { StateBlockProps, StateBlockTone } from './StateBlock';

export { PowerupBadge } from './PowerupBadge';
export { DataAttribution } from './DataAttribution';
export type { DataAttributionProps } from './DataAttribution';
export type { PowerupBadgeProps, PowerupTier } from './PowerupBadge';

export { HoldToCopyButton } from './HoldToCopyButton';
export { PrimaryButton } from './PrimaryButton';
export { SecondaryButton } from './SecondaryButton';
export { TextButton } from './TextButton';
export type { HoldToCopyButtonProps } from './HoldToCopyButton';
export type { PrimaryButtonProps } from './PrimaryButton';
export type { SecondaryButtonProps } from './SecondaryButton';
export type { TextButtonProps } from './TextButton';

export {
  ContentCopySvgIcon,
  SettingsSvgIcon,
  SolanaSvgIcon,
  BitcoinSvgIcon,
  EthereumSvgIcon,
} from './Icon';

export { PasswordInput, PasswordStrengthBar } from './PasswordInput';

export { StepIndicator } from './StepIndicator';
export type { StepIndicatorProps } from './StepIndicator';

export { BrandMark, Wordmark } from './BrandMark';
export type { BrandMarkProps, WordmarkProps } from './BrandMark';

export {
  OnboardingLayout,
  ReservedSlot,
  OnboardingTitle,
  OnboardingDescription,
} from './OnboardingLayout';
export type { OnboardingLayoutProps, ReservedSlotProps } from './OnboardingLayout';

export { ScreenHeader } from './ScreenHeader';
export type { ScreenHeaderProps } from './ScreenHeader';

export { LoadingScreen } from './LoadingScreen';
export type { LoadingScreenProps } from './LoadingScreen';

export { ShimmerRect } from './ShimmerRect';

export { FactsCard } from './FactsCard';
export type { FactsCardProps } from './FactsCard';
export { SkeletonRow } from './SkeletonRow';
export type { SkeletonRowProps } from './SkeletonRow';

export { SearchField } from './SearchField';
export type { SearchFieldProps } from './SearchField';

export { PendingValue } from './PendingValue';
export type { PendingValueProps } from './PendingValue';
export { ValueActionsRow } from './ValueActionsRow';
export type { ValueActionsRowProps } from './ValueActionsRow';

export { default as QRCode } from './QRCode';
export type { QRCodeProps } from './QRCode';

export { QRScanner } from './QRScanner';
export type { QRScannerProps, QRScanResult } from './QRScanner';

export { SeedWordGrid } from './SeedWordGrid';
export { SeedWordInput } from './SeedWordInput';
export { SeedPhraseEntry } from './SeedPhraseEntry';
export type { SeedPhraseEntryProps } from './SeedPhraseEntry';

export { DerivedAccountCard } from './DerivedAccountCard';
export type { DerivedAccountCardProps } from './DerivedAccountCard';

export { DerivedAccountsSheet } from './DerivedAccountsSheet';
export type { DerivedAccountsSheetProps } from './DerivedAccountsSheet';

export { SubAccountSelector } from './SubAccountSelector';
export type { SubAccount, SubAccountSelectorProps } from './SubAccountSelector';

export { ConfirmSheet } from './ConfirmSheet';
export type { ConfirmSheetProps } from './ConfirmSheet';
export { ResetConfirm, VaultRefusedDialog } from './ResetConfirm';

export { WarningNotice } from './WarningNotice';
export type { WarningNoticeProps, WarningNoticeTone } from './WarningNotice';

export { RecipientCheckNotice } from './RecipientCheckNotice';
export type { RecipientCheckNoticeProps } from './RecipientCheckNotice';

// ---------------------------------------------------------------------------
// Layout & Background
// ---------------------------------------------------------------------------

export { ScalesBackground } from './ScalesBackground';
export type { ScalesBackgroundProps } from './ScalesBackground';

export { DepthBackground } from './DepthBackground';
export type { DepthBackgroundProps } from './DepthBackground';

export { FleshBackground } from './FleshBackground';
export type { FleshBackgroundProps } from './FleshBackground';

export { BlurContainer, BlurTargetProvider } from './BlurContainer';
export type { BlurContainerProps, BlurTint } from './BlurContainer';

export { BottomSheetTitleHeader } from './BottomSheetTitleHeader';
export type { BottomSheetTitleHeaderProps } from './BottomSheetTitleHeader';

export { BottomSheetContainer, SheetTitle } from './BottomSheetContainer';
export type { BottomSheetContainerProps, SheetTitleProps } from './BottomSheetContainer';

export { Thermocline } from './Thermocline';
export type { ThermoclineProps, ThermoclineTier } from './Thermocline';

// ---------------------------------------------------------------------------
// Sheets & Modals
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Wallet shell chrome
// ---------------------------------------------------------------------------

export { WalletHeader } from './WalletHeader';
export type { WalletHeaderProps } from './WalletHeader';

export { LockOverlay, LockContent } from './LockOverlay';
export type { LockOverlayProps, LockContentProps } from './LockOverlay';

export { ReceiveSheet } from './ReceiveSheet';
export type { ReceiveSheetProps } from './ReceiveSheet';

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------

export { BalanceHeader } from './BalanceHeader';
export type { BalanceHeaderProps } from './BalanceHeader';
// The chain shapes the balance block speaks are shared contracts; they used to
// reach consumers through `./BalanceCard`, which the redesign deleted.
export type { BlockchainId, BlockchainBalance, BlockchainNetworkInfo } from '@salmon/shared';

export { PortfolioSubTabs } from './PortfolioSubTabs';
export type { PortfolioSubTab, PortfolioSubTabsProps } from './PortfolioSubTabs';

export { HomeTabOrderSheet } from './HomeTabOrderSheet';
export type { HomeTabOrderSheetProps } from './HomeTabOrderSheet';
export { UnderlineTabs } from './UnderlineTabs';
export type { UnderlineTab, UnderlineTabsProps, UnderlineTabsSize } from './UnderlineTabs';

export { PowerupsFab } from './PowerupsFab';
export type { PowerupsFabProps } from './PowerupsFab';
export { PowerupsCatalog } from './PowerupsCatalog';
export type { PowerupsCatalogProps } from './PowerupsCatalog';

export { TokenList, TokenListFoldRow, TokenListItem } from './TokenList';
export { BlockList } from './BlockList';
export type { BlockListProps } from './BlockList';
export type { TokenListProps, TokenListItemProps, TokenListFoldRowProps } from './TokenList';

export { TokenLogo } from './TokenLogo';

// ---------------------------------------------------------------------------
// Token Detail
//
// TokenInformationSheet is gone (spec 019 — token detail is a screen,
// `app/(app)/token/[id].tsx`, not a sheet, DESIGN.md §Sheets' state rule).
// TokenMarketData/TokenAbout are kit-composed and shared with Home's Bitcoin
// column (spec 019 D2/D3, research-mobile.md §2 D2) — the legacy
// BlurContainer-based pair of the same name is gone.
// ---------------------------------------------------------------------------

export { TokenMarketData } from './TokenMarketData';
export type { TokenMarketDataProps, MarketData } from './TokenMarketData';

export { TokenAbout } from './TokenAbout';
export type { TokenAboutProps } from './TokenAbout';

export { PriceChart } from './PriceChart';
export type { PriceChartProps } from './PriceChart';

// ---------------------------------------------------------------------------
// NFT
// ---------------------------------------------------------------------------

export { NftCard, NftCardSkeleton } from './NftCard';
export { NftMedia } from './NftMedia';
export type { NftMediaProps } from './NftMedia';
export type {
  NftCardProps,
  NftCardSkeletonProps,
  NftData,
  NftDataBase,
  NftDataSimple,
  NftBlockchain,
  NftAttribute,
  SolanaNftData,
  BitcoinNftData,
} from './NftCard';

export { NftsTab } from './NftsTab';
export type { NftsTabProps } from './NftsTab';

// ---------------------------------------------------------------------------
// Transaction
// ---------------------------------------------------------------------------

export { TransactionItem } from './TransactionItem';
export {
  EmptyState as ActivityEmptyState,
  ErrorState as ActivityErrorState,
  TransactionListSkeleton,
} from './ActivityStates';
// The Activity list's two pure decisions live in shared; the DOM page draws the same list.
export { ACTIVITY_FILTER_KEYS, GROUP_LABEL_KEYS, groupByDay, matchesFilter } from '@salmon/shared';
export type { ActivityFilter, ActivityGroup, ActivityRow } from '@salmon/shared';
export type {
  TransactionItemProps,
  Transaction,
  TransactionType,
  TransactionStatus,
  TransactionTokenAmount,
  TransactionFee,
} from './TransactionItem';

// The transaction-display things Activity and the detail share — filed by what they are.
export { AddressCopyRow } from './AddressCopyRow';
export type { AddressCopyRowProps } from './AddressCopyRow';
export { ExplorerLinkButton } from './ExplorerLinkButton';
export type { ExplorerLinkButtonProps } from './ExplorerLinkButton';
export { TransactionMark, transactionTypeConfigFor, TYPE_LABEL_KEYS } from './TransactionMark';
export type { TransactionMarkProps } from './TransactionMark';

export { TransactionDetail } from './TransactionDetail';
export type { TransactionDetailProps } from './TransactionDetail';

export { ReceiptScreen } from './ReceiptScreen';
export type {
  ExchangeReceiptScreenProps,
  ReceiptScreenAction,
  ReceiptScreenProps,
  TransferReceiptScreenProps,
} from './ReceiptScreen';

// ---------------------------------------------------------------------------
// Send
// ---------------------------------------------------------------------------

// The send flow is four screens under `app/(app)/send` (spec 018); what is
// left here are the pieces those screens share.
export { RecipientInput } from './RecipientInput';
export type { RecipientInputProps } from './RecipientInput';
export { SendFailure } from './SendFailure';
export type { SendFailureProps } from './SendFailure';
// The token picker: Send's, and any Powerup's that picks a token.
export { TokenPickerSheet } from './TokenPickerSheet';
export type { TokenPickerSheetProps } from './TokenPickerSheet';
export { TokenSelectList } from './TokenSelectList';
export type { TokenSelectListProps } from './TokenSelectList';

// A Powerup's screens are NOT exported here: Home imports them through
// `src/powerups`, the entry the build flag aliases, so a build with Powerups
// off carries none of them (spec 027 §3).

// TransactionConfirmation - core's confirmation screen and its window
export {
  ConfirmationButtons,
  ConfirmationDetailsCard,
  ConfirmationExchange,
  ConfirmationHost,
  RequesterRow,
  TransactionConfirmation,
} from './TransactionConfirmation';
export type {
  ConfirmationButtonsProps,
  ConfirmationDetailsCardProps,
  ConfirmationExchangeProps,
  ConfirmationRow,
  ProposalDisplay,
  RequesterRowProps,
  TransactionConfirmationProps,
} from './TransactionConfirmation';

// SolanaPayRequestSheet - the merchant a Solana Pay link names, while the payment is prepared (spec 043)
export { SolanaPayRequest, SolanaPayRequestSheet } from './SolanaPayRequestSheet';
export type { SolanaPayRequestProps, SolanaPayRequestSheetProps } from './SolanaPayRequestSheet';

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export { SettingsScreenLayout } from './SettingsScreenLayout';
export type { SettingsScreenLayoutProps } from './SettingsScreenLayout';

// Settings Selectors
export { LanguageSelector } from './LanguageSelector';
export { AppearanceSelector } from './AppearanceSelector';
export { NetworkSelector } from './NetworkSelector';
export { CurrencySelector } from './CurrencySelector';
export { ExplorerSelector } from './ExplorerSelector';
export { SettingsSelectorList } from './SettingsSelectorList';
export type { SettingsSelectorListProps } from './SettingsSelectorList';

export { TrustedAppsSelector } from './TrustedAppsSelector';
export { SupportSelector } from './SupportSelector';

// ---------------------------------------------------------------------------
// Account Management
// ---------------------------------------------------------------------------

export { AccountsPanel } from './AccountsPanel';
export type { AccountsPanelProps } from './AccountsPanel';

export { WatchOnlyBadge } from './WatchOnlyBadge';
export type { WatchOnlyBadgeProps } from './WatchOnlyBadge';

// WalletFamily - a wallet and its derived wallets, tied by a rail
export { WalletFamily } from './WalletFamily';
export type { WalletFamilyProps } from './WalletFamily';

export { AccountEditPanel } from './AccountEditPanel';
export type { AccountEditPanelProps } from './AccountEditPanel';

export { AccountNamePanel } from './AccountNamePanel';
export type { AccountNamePanelProps } from './AccountNamePanel';

export { AccountAddPanel } from './AccountAddPanel';
export type { AccountAddPanelProps } from './AccountAddPanel';

export { AccountAvatarPanel } from './AccountAvatarPanel';
export type { AccountAvatarPanelProps } from './AccountAvatarPanel';

// ---------------------------------------------------------------------------
// Address Book
// ---------------------------------------------------------------------------

export { AddressBookPanel } from './AddressBookPanel';
export { AddressForm } from './AddressForm';
export { AddressAddPanel } from './AddressAddPanel';
export { AddressEditPanel } from './AddressEditPanel';

// ---------------------------------------------------------------------------
// Security
// ---------------------------------------------------------------------------

export { SecurityPanel } from './SecurityPanel';
export type { SecurityPanelProps } from './SecurityPanel';

export { PrivateKeyPanel } from './PrivateKeyPanel';
export type { PrivateKeyPanelProps } from './PrivateKeyPanel';

export { BackupPanel } from './BackupPanel';
export { PhraseBackupSheet } from './PhraseBackupSheet';
export { AboutPanel } from './AboutPanel';

export { PendingActivityBanner } from './PendingActivityBanner';
export type { PendingActivityBannerProps } from './PendingActivityBanner';
export { RevealCover } from './RevealCover';
export { AccountAvatar } from './AccountAvatar';
