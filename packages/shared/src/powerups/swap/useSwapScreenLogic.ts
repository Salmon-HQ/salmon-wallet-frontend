/**
 * useSwapScreenLogic — the Swap Powerup's screen state, shared by both twins:
 * the token the user pays with (held), the token they receive (the verified
 * catalogue, searchable), the amount with its fills, and the one control that
 * hands core a proposal. The build IS the quote: the numbers the user
 * confirms are the ones the backend returned for the bytes they sign, and
 * core refreshes them through `refresh` when the build expires.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import i18n from 'i18next';
import { address } from '@solana/kit';
import { findAssociatedTokenPda } from '@solana-program/token-2022';
import { useTranslation } from 'react-i18next';
import { trackEvent, trackFirstSwapCompleted } from '../../analytics';
import { SolanaOutcomeUnknownError } from '../../blockchain/solana/confirm';
import { USDC_MINT_BY_NETWORK } from '../../blockchain/solana/known-mints';
import { solanaRpcFor, type SolanaRpc } from '../../blockchain/solana/networks';
import { decodeMintState } from '../../blockchain/solana/simulation-decode';
import { fetchAccounts } from '../../blockchain/solana/simulation-rpc';
import { useAccountsContext } from '../../contexts/AccountsContext';
import { useCurrencyContext } from '../../contexts/CurrencyContext';
import { useRequestSignature } from '../../core/confirmation/SignatureRequestContext';
import {
  SignatureRequestCancelledError,
  type ConfirmationRow,
  type TransactionProposal,
} from '../../core/confirmation/types';
import { useAmountShortcuts, type UseAmountShortcutsResult } from '../../hooks/useAmountShortcuts';
import { useBalance } from '../../hooks/useBalance';
import { useFiatLine } from '../../hooks/useFiatLine';
import { useTokenCatalog } from '../../hooks/useTokenCatalog';
import { searchTokens } from '../../api/services/tokens';
import type { NetworkId, SolanaNetworkId } from '../../types/blockchain';
import type { CatalogToken, TokenMetadata } from '../../types/token';
import type { SendToken } from '../../types/ui/send-sheet';
import { SOL_CONSTANTS } from '../../utils/balance';
import { formatTokenAmount } from '../../utils/formatting';
import { getSolShortfall } from '../../utils/sol-fees';
import { describePowerupBuildError, type PowerupErrorMessage } from '../backend/errors';
import { toPowerupProposal } from '../backend/proposal';
import { TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from '../../core/verify';
import type { PowerupUnavailableReason } from '../backend/errors';
import { buildSwap, type BuildSwapFn, type SwapBuildEnvelope } from './api';
import { MAX_SALMON_FEE_BPS, MAX_SLIPPAGE_BPS, SWAP_INSTRUCTIONS } from './expectation';
import { swapManifest } from './manifest';
import { useUnverifiedTokens } from '../../contexts/DeveloperModeContext';
import { getShortAddress } from '../../utils/address';

export const SWAP_NETWORK: SolanaNetworkId = 'solana-mainnet';
/** Above this the review carries a warning: the route moves the price. */
export const HIGH_PRICE_IMPACT_PCT = 3;

/** The swap route's own codes, over the shared table (`describePowerupBuildError`). */
export const SWAP_CODES: Record<string, string> = {
  unknown_mint: 'swap.errors.tokenNotSupported',
  token_not_supported: 'swap.errors.tokenNotSupported',
  slippage_exceeded: 'swap.errors.slippageExceeded',
  insufficient_funds: 'swap.errors.insufficientFunds',
  insufficient_sol: 'swap.errors.insufficientSol',
  swap_misconfigured: 'transaction.errors.networkBusy',
};

export interface SwapBlockerInput {
  /** The wallet's SOL, from the held list; `undefined` until the list arrives. */
  nativeSol: number | undefined;
}

/**
 * What stops the swap before it is asked for: too little SOL for the network
 * fee and the token accounts a swap opens. Neither provider sets a minimum
 * amount; a route that rounds to nothing comes back as the provider's own
 * refusal. The amount-versus-balance and same-token rules live in `canSubmit`.
 */
export function swapBlocker({ nativeSol }: SwapBlockerInput): PowerupErrorMessage | null {
  if (nativeSol !== undefined) {
    const shortfall = getSolShortfall({ nativeBalanceSol: nativeSol, isTokenTransfer: true });
    if (shortfall !== null) {
      return {
        key: 'swap.errors.insufficientSolFor',
        params: { amount: formatSolAmount(shortfall) },
      };
    }
  }
  return null;
}

/** Prints a small SOL amount plainly — 0.000005, never 5e-6. */
const formatSolAmount = (value: number): string =>
  value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');

/** A token as the two pickers and the rows read it: the Send shape, decimals included. */
export type SwapToken = SendToken & { decimals: number };

/**
 * The verified catalogue, in the picker's shape; a catalogue entry carries no
 * balance. The catalogue lists the wrapped-SOL mint as "WSOL"; the user
 * receives plain SOL there, so that entry wears SOL's own name and mark.
 */
export function toSwapToken(
  token: CatalogToken | TokenMetadata,
  { verified = true }: { verified?: boolean } = {}
): SwapToken {
  const native = token.address === SOL_CONSTANTS.ADDRESS;
  return {
    address: token.address,
    name: native ? SOL_CONSTANTS.NAME : (token.name ?? token.symbol),
    symbol: native ? SOL_CONSTANTS.SYMBOL : token.symbol,
    logo: native ? SOL_CONSTANTS.LOGO : token.logo,
    decimals: token.decimals,
    price: 'usdPrice' in token ? token.usdPrice : undefined,
    uiAmount: 0,
    // The verified catalogue vouches for its entries; a search result only
    // carries what the backend tagged it with.
    tags: verified ? ['verified'] : ((token as { tags?: string[] }).tags ?? []),
  };
}

const hasMeaningfulTags = (token: { tags?: string[] }): boolean =>
  (token.tags ?? []).some((tag) => tag !== 'unknown');

/** `"0.1"` with 9 decimals → `"100000000"`, exact, no floating point. */
export function toBaseUnits(amount: string, decimals: number): string {
  const [whole = '0', fraction = ''] = amount.trim().split('.');
  if (!/^\d*$/.test(whole) || !/^\d*$/.test(fraction)) return '';
  const padded = (fraction + '0'.repeat(decimals)).slice(0, decimals);
  return BigInt((whole || '0') + padded).toString();
}

/** What the user asked for, to hold the build to. */
export interface SwapRequestFacts {
  payToken: SwapToken;
  receiveToken: SwapToken;
  amount: string;
  /** Each mint's decimals as its account on chain says, from `mintDecimalsOnChain`; null when it is no mint. */
  mintDecimals: { pay: number | null; receive: number | null };
}

/**
 * Each mint's decimals as its account on chain says — byte 44 of an SPL Token
 * or Token-2022 mint — or null when the account is missing or is no mint.
 * The token lists and the build both come from the backend; the mint account
 * is the one source neither controls.
 */
export async function mintDecimalsOnChain(
  rpc: SolanaRpc,
  mints: readonly string[]
): Promise<(number | null)[]> {
  const accounts = await fetchAccounts(
    rpc,
    mints.map((mint) => address(mint))
  );
  return mints.map(
    (mint) => decodeMintState(accounts.get(address(mint)) ?? null)?.decimals ?? null
  );
}

/**
 * Refuses a build that is not the one the user asked for: another mint on
 * either side, another amount, decimals that are missing or differ from the
 * wallet's own for that token or from its mint on chain (they would rescale
 * every number on the screen), a fee in a token other than its side's or
 * above the cap, a minimum above the quote, or a slippage past the cap. A
 * token whose decimals the wallet itself does not know is refused too. The
 * bytes are then never proposed, whatever the screen would say.
 */
export function assertEnvelopeMatches(
  envelope: SwapBuildEnvelope,
  { payToken, receiveToken, amount, mintDecimals }: SwapRequestFacts
): void {
  const refuse = (why: string): never => {
    throw new Error(`swap build does not match the request: ${why}`);
  };
  if (envelope.input.mint !== payToken.address) refuse('input mint');
  if (envelope.output.mint !== receiveToken.address) refuse('output mint');
  const agree = (wallet: number, chain: number | null, build: number | undefined) =>
    Number.isInteger(wallet) && wallet >= 0 && chain === wallet && build === wallet;
  if (!agree(payToken.decimals, mintDecimals.pay, envelope.input.decimals)) {
    refuse('input decimals');
  }
  if (!agree(receiveToken.decimals, mintDecimals.receive, envelope.output.decimals)) {
    refuse('output decimals');
  }
  const fee = envelope.salmonFee;
  if (fee && fee.mint !== (fee.side === 'input' ? envelope.input.mint : envelope.output.mint)) {
    refuse('fee mint');
  }
  if (fee && !(Number.isInteger(fee.bps) && fee.bps >= 0 && fee.bps <= MAX_SALMON_FEE_BPS)) {
    refuse('fee');
  }
  if (envelope.input.amount !== toBaseUnits(amount, payToken.decimals)) refuse('input amount');
  if (!/^\d+$/.test(envelope.output.amount) || !/^\d+$/.test(envelope.output.minAmount)) {
    refuse('output amount');
  }
  if (BigInt(envelope.output.minAmount) > BigInt(envelope.output.amount)) refuse('minimum');
  if (!(envelope.slippageBps >= 0 && envelope.slippageBps <= MAX_SLIPPAGE_BPS)) refuse('slippage');
}

/** SOL first, so the one token everyone receives is never buried in a list of 7000. */
export function sortNativeFirst(tokens: SwapToken[]): SwapToken[] {
  const index = tokens.findIndex((token) => token.address === SOL_CONSTANTS.ADDRESS);
  if (index <= 0) return tokens;
  return [tokens[index], ...tokens.slice(0, index), ...tokens.slice(index + 1)];
}

const uiAmountOf = (amount: string, decimals: number): number => Number(amount) / 10 ** decimals;

/**
 * The typed amount as the backend reads one: digits on both sides of the dot
 * and no more places than the token has. Extra places are cut, never rounded,
 * the same way `toBaseUnits` reads the amount the build is checked against.
 */
export function amountToSend(typed: string, decimals: number): string {
  const [whole, fraction = ''] = typed.split('.');
  const kept = fraction.slice(0, Math.max(0, decimals));
  return kept ? `${whole || '0'}.${kept}` : whole || '0';
}

const withSymbol = (value: number, symbol: string | undefined): string =>
  `${formatTokenAmount(value)} ${symbol ?? ''}`.trim();

const percent = (bps: number): string => `${(bps / 100).toString()}%`;

/**
 * The Salmon fee in base units, from its rate: on the input, that share of
 * what is paid; on the output, the share taken before the quoted amount, which
 * is already net of it. Rounded up, as the backend does.
 */
function salmonFeeAmount(
  envelope: SwapBuildEnvelope,
  bps: number,
  side: 'input' | 'output'
): bigint {
  const rate = BigInt(bps);
  if (side === 'input') return (BigInt(envelope.input.amount) * rate + 9_999n) / 10_000n;
  const net = 10_000n - rate;
  return (BigInt(envelope.output.amount) * rate + net - 1n) / net;
}

/** The token as the wallet prices it: the held list's price when the user holds it. */
export function priceFromHeld(token: SwapToken, held: readonly SwapToken[]): SwapToken {
  const price = held.find((item) => item.address === token.address)?.price;
  return price === undefined ? token : { ...token, price };
}

export interface SwapProposalContext {
  networkId: SolanaNetworkId;
  /** The user's display currency, from `useCurrencyContext`. */
  formatValue: (usd: number | null | undefined) => string;
  /**
   * The tokens the user picked: the screen names, draws, scales and values
   * every amount by these — their decimals and USD price from the wallet's own
   * lists — never by what the backend says.
   */
  tokens: { pay: SwapToken; receive: SwapToken };
  refresh?: () => Promise<TransactionProposal>;
  /** The wallet's own accounts of the output mint, from `walletTokenAccounts`: the only places the swap may pay. */
  destinations: readonly string[];
  /** The wallet's own accounts of the input mint, from `walletTokenAccounts`: the only places the swap may spend from. */
  sources: readonly string[];
}

/** The wallet's associated token accounts of `mint`, under SPL Token and Token-2022. */
export async function walletTokenAccounts(owner: string, mint: string): Promise<string[]> {
  return Promise.all(
    [TOKEN_PROGRAM, TOKEN_2022_PROGRAM].map(async (tokenProgram) => {
      const [ata] = await findAssociatedTokenPda({
        owner: address(owner),
        mint: address(mint),
        tokenProgram: address(tokenProgram),
      });
      return String(ata);
    })
  );
}

/** One `swap_completed` per attempt; the first confirmed one also counts as the install's first swap. */
function reportSwapOutcome(success: boolean): void {
  trackEvent('swap_completed', { from_chain: 'solana', to_chain: 'solana', success });
  if (success) void trackFirstSwapCompleted();
}

/** Pure: what core renders for a built swap. Every string is already translated. */
export function buildSwapProposal(
  envelope: SwapBuildEnvelope,
  { networkId, formatValue, tokens, refresh, destinations, sources }: SwapProposalContext
): TransactionProposal {
  // The key itself when i18n has nothing for it (tests, a build with the
  // namespace missing): a row with a key is readable, a row with nothing is not.
  const t = (key: string, options?: Record<string, unknown>): string => {
    const translated = i18n.t(key, options);
    return typeof translated === 'string' && translated.length > 0 ? translated : key;
  };
  const { pay, receive } = tokens;
  const amountIn = uiAmountOf(envelope.input.amount, pay.decimals);
  const amountOut = uiAmountOf(envelope.output.amount, receive.decimals);
  const minOut = uiAmountOf(envelope.output.minAmount, receive.decimals);
  const inSymbol = pay.symbol;
  const outSymbol = receive.symbol;
  const rate = amountIn > 0 ? `1 ${inSymbol} ≈ ${withSymbol(amountOut / amountIn, outSymbol)}` : '';
  const fee = envelope.salmonFee;
  const feeToken = fee?.side === 'input' ? pay : receive;
  // Valued at the wallet's own prices, or not at all: the build's dollar
  // figures are not shown, because nothing on the device could check them.
  const valued = (amount: number, price: number | undefined) => {
    const usd = price ? amount * price : Number.NaN;
    return Number.isFinite(usd) && usd > 0 ? usd : null;
  };
  const inUsd = valued(amountIn, pay.price);
  const outUsd = valued(amountOut, receive.price);
  const walletImpact =
    inUsd !== null && outUsd !== null
      ? Number((((inUsd - outUsd) / inUsd) * 100).toFixed(2))
      : null;
  const buildImpact =
    typeof envelope.priceImpactPct === 'number' && Number.isFinite(envelope.priceImpactPct)
      ? envelope.priceImpactPct
      : null;
  // The wallet's own figure when it has prices; the build's otherwise. The
  // build's may add a warning, never take one away.
  const shownImpact = walletImpact ?? buildImpact;
  const warnAt = Math.max(walletImpact ?? -Infinity, buildImpact ?? -Infinity);

  const rows: ConfirmationRow[] = [{ label: t('swap.review.rate'), value: rate }];
  // T&C Power-ups §10.2: the row always shows, says which side the fee is
  // taken from, and says so when this swap carries none.
  rows.push({
    label: t('swap.review.salmonFee'),
    value: fee
      ? t(fee.side === 'input' ? 'swap.review.salmonFeeInput' : 'swap.review.salmonFeeOutput', {
          amount: withSymbol(
            uiAmountOf(salmonFeeAmount(envelope, fee.bps, fee.side).toString(), feeToken.decimals),
            feeToken.symbol
          ),
          percent: percent(fee.bps),
        })
      : t('swap.review.noSalmonFee'),
  });
  if (envelope.routeFee?.bps) {
    rows.push({ label: t('swap.review.routeFee'), value: percent(envelope.routeFee.bps) });
  }
  // 0x's Solana API folds its fee into amount_out and keeps the trade surplus,
  // reporting neither per trade, so its terms are disclosed as fixed text.
  if (envelope.provider === '0x') {
    rows.push(
      { label: t('swap.review.zeroExFee'), value: t('swap.review.zeroExFeeValue') },
      { label: t('swap.review.priceImprovement'), value: t('swap.review.priceImprovementValue') }
    );
  }
  rows.push({ label: t('swap.review.minReceived'), value: withSymbol(minOut, outSymbol) });

  const routeLabels = [...new Set(envelope.route.map((leg) => leg.label))].join(', ');
  const advancedRows: ConfirmationRow[] = [
    { label: t('swap.review.slippage'), value: percent(envelope.slippageBps) },
    {
      label: t('swap.review.priceImpact'),
      value: shownImpact === null ? '—' : `${shownImpact}%`,
    },
    { label: t('swap.review.route'), value: routeLabels || envelope.providerDisplayName },
    // The mints, so a lookalike symbol is never the whole story.
    { label: t('swap.review.payMint'), value: getShortAddress(envelope.input.mint, 6) ?? '' },
    { label: t('swap.review.receiveMint'), value: getShortAddress(envelope.output.mint, 6) ?? '' },
  ];

  const summary = `${withSymbol(amountIn, inSymbol)} → ${withSymbol(amountOut, outSymbol)}`;
  const highImpact = warnAt > HIGH_PRICE_IMPACT_PCT;

  return toPowerupProposal(
    { ...envelope, salmonFee: null, routeFee: null, contributor: envelope.contributor ?? null },
    {
      networkId,
      expect: {
        allowedPrograms: swapManifest.programs,
        allowedInstructions: SWAP_INSTRUCTIONS,
        swapRoute: {
          sources,
          destinations,
          inputMint: envelope.input.mint,
          outputMint: envelope.output.mint,
          inAmount: envelope.input.amount,
          quotedOutAmount: envelope.output.amount,
          minOutAmount: envelope.output.minAmount,
          slippageBps: envelope.slippageBps,
          platformFeeBps: envelope.salmonFee?.bps ?? 0,
        },
      },
      refresh,
      onOutcome: reportSwapOutcome,
      pending: { kind: 'send', summary },
      display: {
        title: t('swap.review.title'),
        exchange: {
          send: {
            label: t('swap.review.youPay'),
            logo: pay.logo,
            symbol: inSymbol,
            amount: withSymbol(amountIn, inSymbol),
            usdValue: inUsd === null ? undefined : formatValue(inUsd),
          },
          receive: {
            label: t('swap.review.youReceive'),
            logo: receive.logo,
            symbol: outSymbol,
            amount: withSymbol(amountOut, outSymbol),
            usdValue: outUsd === null ? undefined : formatValue(outUsd),
            emphasis: true,
          },
        },
        rows,
        advancedRows,
        warning: highImpact
          ? {
              title: t('swap.review.highImpactTitle'),
              body: t('swap.review.highImpactBody', { percent: warnAt }),
            }
          : undefined,
        receipt: { title: t('swap.complete'), rate, fee: fee ? percent(fee.bps) : undefined },
        pendingTitle: t('swap.pending'),
        pendingSubtitle: summary,
      },
    }
  );
}

export interface UseSwapScreenLogicParams {
  publicKey: string;
  networkId: string | null;
  onNavigateHome?: () => void;
  /** Test seam. */
  build?: BuildSwapFn;
}

/** One side of the exchange as a twin draws it: the chosen token and its picker. */
export interface SwapSideBinding {
  token: SwapToken | null;
  tokens: SwapToken[];
  loading: boolean;
  pickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
  select: (token: SendToken) => void;
  /** Remote search past the list in hand; the receive side only. */
  onSearch?: (query: string) => Promise<SendToken[]>;
  /** The row's second line: the balance for the pay side, the name for the receive side. */
  subtitle: string;
}

export interface UseSwapScreenLogicResult {
  pay: SwapSideBinding;
  receive: SwapSideBinding;
  amount: string;
  shortcuts: UseAmountShortcutsResult;
  /** The converted line under the amount, in the display currency. */
  fiatLine: string;
  canSubmit: boolean;
  isConfirming: boolean;
  error: PowerupErrorMessage | null;
  /** What stops the swap before it is asked for (SOL for the fee, a dust amount); the twin draws it as a warning. */
  blocker: PowerupErrorMessage | null;
  /** The backend refused this caller outright; the twin draws the state in place of the form. */
  unavailable: PowerupUnavailableReason | null;
  submit: () => Promise<void>;
}

export function useSwapScreenLogic({
  publicKey,
  networkId,
  onNavigateHome,
  build = buildSwap,
}: UseSwapScreenLogicParams): UseSwapScreenLogicResult {
  const { t } = useTranslation();
  const requestSignature = useRequestSignature();
  const showUnverifiedTokens = useUnverifiedTokens();
  const [, { formatValue }] = useCurrencyContext();
  const [{ activeBlockchainAccount }] = useAccountsContext();
  const solanaNetworkId = networkId === SWAP_NETWORK ? SWAP_NETWORK : undefined;

  // What the wallet holds, from the same query Home populated.
  const { tokens: held, loading: heldLoading } = useBalance({
    account: activeBlockchainAccount ?? undefined,
    networkId: (solanaNetworkId ?? undefined) as NetworkId | undefined,
    skip: !activeBlockchainAccount || !solanaNetworkId,
  });
  const payTokens = useMemo<SwapToken[]>(
    () =>
      held.map((item) => ({
        address: item.address,
        name: item.name,
        symbol: item.symbol,
        logo: item.logo,
        price: item.price,
        uiAmount: item.uiAmount,
        usdBalance: item.usdBalance,
        decimals: item.decimals,
        tags: ['verified'],
      })),
    [held]
  );

  // What can be received: the verified catalogue, searchable past it.
  const catalog = useTokenCatalog({ networkId: solanaNetworkId });
  const receiveTokens = useMemo(
    () => sortNativeFirst(catalog.tokens.map((token) => toSwapToken(token))),
    [catalog.tokens]
  );
  const onSearch = useCallback(
    async (query: string): Promise<SendToken[]> =>
      (await searchTokens(query, solanaNetworkId ?? SWAP_NETWORK))
        .filter((token) => showUnverifiedTokens || hasMeaningfulTags(token))
        .map((token) => toSwapToken(token, { verified: false })),
    [solanaNetworkId, showUnverifiedTokens]
  );

  const [payAddress, setPayAddress] = useState<string | null>(null);
  const [receiveAddress, setReceiveAddress] = useState<string | null>(null);
  const [pickedReceive, setPickedReceive] = useState<SwapToken | null>(null);
  const [payPickerOpen, setPayPickerOpen] = useState(false);
  const [receivePickerOpen, setReceivePickerOpen] = useState(false);
  const [amount, setAmountState] = useState('');
  const [error, setError] = useState<PowerupErrorMessage | null>(null);
  const [unavailable, setUnavailable] = useState<PowerupUnavailableReason | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  // Defaults once the lists arrive: pay with SOL when there is some, else the
  // first token with a balance; receive USDC.
  const usdcMint = solanaNetworkId ? USDC_MINT_BY_NETWORK[solanaNetworkId] : undefined;
  const payToken = useMemo(() => {
    if (payAddress) return payTokens.find((token) => token.address === payAddress) ?? null;
    const funded = payTokens.filter((token) => Number(token.uiAmount) > 0);
    return (
      funded.find((token) => token.address === SOL_CONSTANTS.ADDRESS) ??
      funded[0] ??
      payTokens[0] ??
      null
    );
  }, [payTokens, payAddress]);
  const receiveToken = useMemo(() => {
    const wanted = receiveAddress ?? usdcMint;
    const token =
      (pickedReceive && pickedReceive.address === wanted ? pickedReceive : undefined) ??
      receiveTokens.find((item) => item.address === wanted) ??
      payTokens.find((item) => item.address === wanted);
    return token ? priceFromHeld(token, payTokens) : null;
  }, [receiveTokens, payTokens, receiveAddress, usdcMint, pickedReceive]);

  const setAmount = useCallback((next: string) => {
    setAmountState(next);
    setError(null);
  }, []);

  const payBalance = payToken ? Number(payToken.uiAmount) : undefined;
  const shortcuts = useAmountShortcuts({
    balance: payBalance,
    decimals: payToken?.decimals,
    setAmount,
    maxLabel: t('general.max'),
  });
  const fiatLine = useFiatLine(amount, payToken?.price);

  // A new pair is a new quote: the amount stays, the last error does not.
  useEffect(() => setError(null), [payToken?.address, receiveToken?.address]);

  const selectPay = useCallback((token: SendToken) => {
    setPayAddress(token.address);
    setPayPickerOpen(false);
  }, []);
  const selectReceive = useCallback((token: SendToken) => {
    setReceiveAddress(token.address);
    // Decimals the list does not carry stay unknown, so the build is refused
    // rather than scaled by a guess.
    setPickedReceive({ ...token, decimals: token.decimals as number });
    setReceivePickerOpen(false);
  }, []);

  const nativeSol = heldLoading
    ? undefined
    : (held.find((item) => item.address === SOL_CONSTANTS.ADDRESS)?.uiAmount ?? 0);
  const blocker = useMemo(() => swapBlocker({ nativeSol }), [nativeSol]);

  const numericAmount = parseFloat(amount);
  const canSubmit =
    !!solanaNetworkId &&
    !!payToken &&
    !!receiveToken &&
    payToken.address !== receiveToken.address &&
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    numericAmount <= (payBalance ?? 0) &&
    blocker === null &&
    !isConfirming &&
    unavailable === null;

  const submit = useCallback(async () => {
    if (!canSubmit || !solanaNetworkId || !payToken || !receiveToken) return;
    setIsConfirming(true);
    setError(null);
    const params = {
      inputMint: payToken.address,
      outputMint: receiveToken.address,
      publicKey,
      uiAmount: amountToSend(amount, payToken.decimals),
    };
    const facts = { payToken, receiveToken, amount };
    const propose = async (): Promise<TransactionProposal> => {
      const [envelope, [pay, receive], sources, destinations] = await Promise.all([
        build(solanaNetworkId, params),
        mintDecimalsOnChain(solanaRpcFor(solanaNetworkId), [
          payToken.address,
          receiveToken.address,
        ]),
        walletTokenAccounts(publicKey, payToken.address),
        walletTokenAccounts(publicKey, receiveToken.address),
      ]);
      assertEnvelopeMatches(envelope, {
        ...facts,
        mintDecimals: { pay: pay ?? null, receive: receive ?? null },
      });
      return buildSwapProposal(envelope, {
        networkId: solanaNetworkId,
        formatValue,
        tokens: { pay: payToken, receive: receiveToken },
        refresh: propose,
        destinations,
        sources,
      });
    };
    try {
      // Resolves once the user has read core's receipt and closed it.
      await requestSignature(await propose());
      setAmountState('');
      onNavigateHome?.();
    } catch (caught) {
      if (caught instanceof SolanaOutcomeUnknownError) {
        // It may have landed: nothing stays typed for a second swap.
        setAmountState('');
        setError(caught.message);
      } else if (!(caught instanceof SignatureRequestCancelledError)) {
        const failure = describePowerupBuildError(caught, {
          codes: SWAP_CODES,
          fallback: 'swap.errors.buildFailed',
        });
        if (failure.kind === 'unavailable') setUnavailable(failure.reason);
        else setError(failure.message);
      }
    } finally {
      setIsConfirming(false);
    }
  }, [
    canSubmit,
    solanaNetworkId,
    payToken,
    receiveToken,
    publicKey,
    amount,
    build,
    formatValue,
    requestSignature,
    onNavigateHome,
  ]);

  const paySubtitle = payToken
    ? t('swap.available', { amount: withSymbol(Number(payToken.uiAmount), payToken.symbol) })
    : '';

  return {
    pay: {
      token: payToken,
      tokens: payTokens,
      loading: heldLoading,
      pickerOpen: payPickerOpen,
      openPicker: () => setPayPickerOpen(true),
      closePicker: () => setPayPickerOpen(false),
      select: selectPay,
      subtitle: paySubtitle,
    },
    receive: {
      token: receiveToken,
      tokens: receiveTokens,
      loading: catalog.loading,
      pickerOpen: receivePickerOpen,
      openPicker: () => setReceivePickerOpen(true),
      closePicker: () => setReceivePickerOpen(false),
      select: selectReceive,
      onSearch,
      subtitle: receiveToken?.name ?? '',
    },
    amount,
    shortcuts,
    fiatLine,
    canSubmit,
    isConfirming,
    error,
    blocker,
    unavailable,
    submit,
  };
}
