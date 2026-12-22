/**
 * The send flow's state — one implementation for the four send screens on
 * every platform.
 *
 * Mobile mounts it in a provider above four routes (`SendFlowProvider`); the
 * DOM mounts one component stepping through the same four (`SendPage`) and
 * calls it directly. What it holds is the same on both: the default token
 * (the chain's own asset), the live balance re-read from the reactive list,
 * the fee estimated once per (token, recipient) pair, and `submit`, which is
 * the sheet's `submitSend` moved up a level.
 *
 * It owns no platform: the account, the chain and the token list come in as
 * params; haptics, routing and keyboards stay with the caller.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  checkRecipientOutcome,
  isRecipientCheckEnabled,
  prewarmNoventiaConnection,
  type RecipientCheckAccess,
  type RecipientCheckOutcome,
  type TransferRequest,
} from '../blockchain';
import type { BlockchainType } from '../config';
import type { BlockchainAccount } from '../types';
import type { RecipientCheckStatus, SendRecipient, SendRequest, SendToken } from '../types';
import { SOL_CONSTANTS } from '../utils/balance';
import { toBaseUnits, withinDecimals } from '../utils/decimals';
import type { AmountShortcutKey } from './useAmountShortcuts';
import { useRecipientWarning } from './useRecipientWarning';
import { useSendTransaction } from './useSendTransaction';
import { usePhraseBackup } from '../contexts/PhraseBackupContext';

/** Where a request-started Send lands, or why it could not start. */
export type StartFromRequestResult =
  | { ok: true; next: 'review' | 'amount' }
  | { ok: false; reason: 'tokenNotHeld' | 'amountDecimals' };

/** Reads a token balance the way every send surface has always read it. */
function toNumber(value: number | string | undefined): number | undefined {
  if (value === undefined) return undefined;
  return typeof value === 'string' ? parseFloat(value) : value;
}

export interface UseSendFlowStateParams {
  account: BlockchainAccount;
  blockchain: BlockchainType;
  tokens: SendToken[];
  /**
   * The token the flow opens on when the host names one — a token's own
   * detail screen sends that token. Absent, the chain's own asset.
   */
  initialTokenAddress?: string;
  /**
   * Where the platform asks the user before Noventia's recipient check may
   * run: the extension's optional host permission. Absent, the check needs
   * no permission (mobile).
   */
  recipientCheckAccess?: RecipientCheckAccess;
}

/** The amount in base units, or undefined when it is not one. */
function baseUnits(amount: string, decimals: number): string | undefined {
  try {
    return toBaseUnits(amount, decimals).toString();
  } catch {
    return undefined;
  }
}

export function useSendFlowState({
  account,
  blockchain,
  tokens,
  initialTokenAddress,
  recipientCheckAccess,
}: UseSendFlowStateParams) {
  const [token, setToken] = useState<SendToken | null>(null);
  const [recipient, setRecipient] = useState<SendRecipient | null>(null);
  const [amount, setAmountState] = useState('');
  // The token whose whole balance the amount is: set by the Max fill, dropped
  // by any other edit. The transfer then sends the raw balance itself, which
  // on a mint with a display multiplier the shown amount cannot reproduce.
  const [maxFor, setMaxFor] = useState<string | null>(null);
  const [txId, setTxId] = useState<string | null>(null);
  // Set when Send was started from a scanned or pasted Solana Pay request:
  // the review locks what the request fixed and the transfer carries its keys.
  const [request, setRequest] = useState<SendRequest | null>(null);

  const sendHook = useSendTransaction({ account, blockchain });
  const { requireBackup } = usePhraseBackup();

  const setAmount = useCallback(
    (next: string, shortcut?: AmountShortcutKey) => {
      setAmountState(next);
      setMaxFor(shortcut === 'max' ? (token?.address ?? null) : null);
    },
    [token]
  );

  // The flow opens on the token the host named, else on the chain's own
  // asset, which is what the Send control on Home means; the picker is how
  // the user says otherwise.
  useEffect(() => {
    if (token || tokens.length === 0) return;
    const named = initialTokenAddress
      ? tokens.find((tok) => tok.address === initialTokenAddress)
      : undefined;
    const native = tokens.find((tok) => tok.address === SOL_CONSTANTS.ADDRESS);
    setToken(named ?? native ?? tokens[0]);
  }, [token, tokens, initialTokenAddress]);

  const liveBalance = useMemo(() => {
    if (!token) return undefined;
    const live = tokens.find((tok) => tok.address === token.address);
    return toNumber(live?.uiAmount) ?? toNumber(token.uiAmount);
  }, [token, tokens]);

  const nativeBalance = useMemo(
    () => toNumber(tokens.find((tok) => tok.address === SOL_CONSTANTS.ADDRESS)?.uiAmount),
    [tokens]
  );

  // The fee, held against the pair it was measured on: Solana charges per
  // signature, so the estimate does not move with the amount being typed. The
  // pair changing drops the estimate rather than showing yesterday's number.
  const [fee, setFee] = useState<{ key: string; value: string } | null>(null);
  const feeRequestedFor = useRef<string | null>(null);
  const feeKey = token && recipient ? `${token.address}:${recipient.address}` : null;
  const estimatedFee = fee && fee.key === feeKey ? fee.value : null;

  // The estimate is not keyed on the amount, but the call still carries one,
  // so the latest is kept beside the request rather than in its closure.
  const amountRef = useRef(amount);
  useEffect(() => {
    amountRef.current = amount;
  }, [amount]);

  const estimateFee = useCallback(() => {
    if (!token || !recipient || !feeKey) return;
    // No estimate without an amount: the adapters build the transfer to price
    // it, and `parseFloat('')` is NaN.
    if (!(parseFloat(amountRef.current) > 0)) return;
    if (feeRequestedFor.current === feeKey) return;
    feeRequestedFor.current = feeKey;
    void (async () => {
      const result = await sendHook.estimateFee({
        token: { address: token.address, decimals: token.decimals ?? 9, symbol: token.symbol },
        recipientAddress: recipient.address,
        resolvedRecipientAddress: recipient.resolvedAddress,
        amount: parseFloat(amountRef.current),
      });
      // A failed estimate releases the key so the next screen can try again;
      // the hook's own `feeEstimateFailed` is what surfaces the failure.
      if (result) setFee({ key: feeKey, value: result.fee });
      else if (feeRequestedFor.current === feeKey) feeRequestedFor.current = null;
    })();
  }, [feeKey, token, recipient, sendHook]);

  // Judged on whatever recipient the flow holds, so a scanned or pasted
  // request reaches the review with the same verdict as a typed address.
  const recipientWarning = useRecipientWarning(
    account,
    recipient ? (recipient.resolvedAddress ?? recipient.address) : null
  );

  // Noventia's recipient check: one call per send, asked by the review like
  // the fee and held against the transfer it was asked for. Advice only: a
  // `block` holds Confirm until "Send anyway", and nothing else ever does.
  // The review renders at once; the answer loads into it. Every answer stays
  // under its own transfer until the flow resets, so a late one never replaces
  // another transfer's, and going back to a transfer finds its answer again.
  const [checks, setChecks] = useState<Record<string, 'checking' | RecipientCheckOutcome>>({});
  const [sentAnywayFor, setSentAnywayFor] = useState<string | null>(null);
  const checksAskedFor = useRef(new Set<string>());
  const checkTo = recipient ? (recipient.resolvedAddress ?? recipient.address) : null;
  // In base units, so "1.5" and "1.50" are one transfer.
  const checkUnits = token ? baseUnits(amount, token.decimals ?? 9) : undefined;
  const checkKey = token && checkTo ? `${checkTo}:${token.address}:${checkUnits ?? amount}` : null;
  const check = checkKey ? checks[checkKey] : undefined;
  const outcome = check && check !== 'checking' ? check : null;
  const recipientCheck = outcome?.status === 'advice' ? outcome.advice : null;
  const recipientCheckNote = outcome?.status === 'note' ? outcome.note : null;
  const recipientCheckStatus: RecipientCheckStatus = outcome
    ? outcome.status
    : check === 'checking'
      ? 'checking'
      : 'off';
  const recipientCheckHoldsConfirm =
    recipientCheck?.decision === 'block' && sentAnywayFor !== checkKey;
  const sendAnyway = useCallback(() => setSentAnywayFor(checkKey), [checkKey]);
  // Bumped when the platform grants access, so a review already open asks.
  const [accessGrants, setAccessGrants] = useState(0);

  const requestRecipientCheckAccess = useCallback(() => {
    if (blockchain !== 'solana' || !recipientCheckAccess || !isRecipientCheckEnabled()) return;
    recipientCheckAccess.request().then(
      (granted) => {
        if (granted) setAccessGrants((n) => n + 1);
      },
      () => undefined
    );
  }, [blockchain, recipientCheckAccess]);

  const runRecipientCheck = useCallback(() => {
    if (!token || !checkTo || !checkKey || blockchain !== 'solana') return;
    const asked = checksAskedFor.current;
    if (!isRecipientCheckEnabled() || asked.has(checkKey)) return;
    const key = checkKey;
    asked.add(key);
    const native = token.address === SOL_CONSTANTS.ADDRESS;
    // A reset starts a new set: what was asked before it is dropped.
    const left = () => checksAskedFor.current !== asked;
    const keep = (state: 'checking' | RecipientCheckOutcome) => {
      if (!left()) setChecks((all) => ({ ...all, [key]: state }));
    };
    const ask = () => {
      if (left()) return undefined;
      keep('checking');
      return checkRecipientOutcome({
        from: account.getReceiveAddress(),
        to: checkTo,
        ...(native ? {} : { mint: token.address }),
        ...(checkUnits ? { amount: checkUnits } : {}),
      }).then(keep);
    };
    if (!recipientCheckAccess) {
      void ask();
      return;
    }
    // Without the permission nothing is asked and the review stays as it is;
    // a grant that arrives later lets the review ask again.
    const release = () => {
      asked.delete(key);
    };
    recipientCheckAccess.granted().then((granted) => (granted ? ask() : release()), release);
    // `accessGrants` re-creates this callback, so the review asks again after a grant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    account,
    blockchain,
    token,
    checkTo,
    checkKey,
    checkUnits,
    recipientCheckAccess,
    accessGrants,
  ]);

  // Opens the connection to Noventia when the amount screen opens, so the
  // review's check does not pay for it. Once per call, nothing waits for it;
  // off when the check is off, on another chain, or (extension) before the
  // user granted the access the check needs.
  const prewarmRecipientCheck = useCallback(() => {
    if (blockchain !== 'solana' || !isRecipientCheckEnabled()) return;
    if (!recipientCheckAccess) {
      prewarmNoventiaConnection();
      return;
    }
    recipientCheckAccess.granted().then(
      (granted) => {
        if (granted) prewarmNoventiaConnection();
      },
      () => undefined
    );
  }, [blockchain, recipientCheckAccess]);

  const reset = useCallback(() => {
    setFee(null);
    feeRequestedFor.current = null;
    setChecks({});
    setSentAnywayFor(null);
    checksAskedFor.current = new Set();
    setToken(null);
    setRecipient(null);
    setAmountState('');
    setMaxFor(null);
    setTxId(null);
    setRequest(null);
    sendHook.reset();
  }, [sendHook]);

  /**
   * Start from a Solana Pay transfer request: the recipient, the token and
   * (when named) the amount are the request's, and the caller navigates to
   * `next`. The token must be one the account holds — the wallet never
   * substitutes another (spec 033 FR-023) — and the amount must fit that
   * token's decimals, which is the check the standard asks of a wallet and
   * the only place with the decimals in hand. Without it the transfer would
   * round to something other than what was asked.
   */
  const startFromRequest = useCallback(
    (transferRequest: TransferRequest, holdings: readonly SendToken[]): StartFromRequestResult => {
      const mint = transferRequest.splToken ?? SOL_CONSTANTS.ADDRESS;
      const held = holdings.find((tok) => tok.address === mint);
      if (!held) return { ok: false, reason: 'tokenNotHeld' };

      if (
        transferRequest.amount !== undefined &&
        !withinDecimals(transferRequest.amount, held.decimals ?? SOL_CONSTANTS.DECIMALS)
      ) {
        return { ok: false, reason: 'amountDecimals' };
      }

      const hasAmount = transferRequest.amount !== undefined;
      // The label is the requester's own words, from a QR anyone can print. It
      // stays in the "Requested by" row, which says whose words they are. The
      // "To" row holds an address-book name everywhere else in the wallet, so
      // putting the label there made a payment to an attacker's address read
      // as a payment to a saved contact.
      setRecipient({ address: transferRequest.recipient });
      setToken(held);
      setAmountState(transferRequest.amount ?? '');
      setMaxFor(null);
      setRequest({
        request: transferRequest,
        token: held,
        locked: { recipient: true, token: true, amount: hasAmount },
      });
      return { ok: true, next: hasAmount ? 'review' : 'amount' };
    },
    []
  );

  const clearRequest = useCallback(() => setRequest(null), []);

  /** Commit the transfer. The hook's `failed` status is the report. */
  const submit = useCallback(async () => {
    if (!token || !recipient) return;
    // A new wallet's first transaction waits on the phrase check (DEV-208).
    if (!(await requireBackup())) return;
    try {
      const result = await sendHook.sendTransaction({
        token: { address: token.address, decimals: token.decimals ?? 9, symbol: token.symbol },
        recipientAddress: recipient.address,
        resolvedRecipientAddress: recipient.resolvedAddress,
        amount: parseFloat(amount),
        amountText: amount,
        ...(maxFor === token.address ? { max: true } : {}),
        ...(request ? { memo: request.request.memo, references: request.request.references } : {}),
      });
      setTxId(result.txId);
    } catch {
      // The hook's `failed` status is the report; the failure surface renders it.
    }
  }, [sendHook, token, recipient, amount, maxFor, request, requireBackup]);

  return {
    token,
    setToken,
    liveBalance,
    nativeBalance,
    recipient,
    setRecipient,
    amount,
    setAmount,
    sendHook,
    estimatedFee,
    estimateFee,
    txId,
    submit,
    reset,
    request,
    startFromRequest,
    clearRequest,
    /** Translation key of the warning about an off-curve recipient, or null. */
    recipientWarning,
    /**
     * Noventia's advice on this transfer: a `review` or a `block`. Null while
     * not asked, when off, on `allow`, and when the check failed or was slow.
     */
    recipientCheck,
    /**
     * Noventia's note on an `allow`: the recipient is a new address and this
     * is the first payment to it. Null otherwise. Holds nothing.
     */
    recipientCheckNote,
    /**
     * Where the check of this transfer is: `off` (not asked, or off),
     * `checking`, `clear` (an `allow`), `note` (an `allow` with a note, see
     * `recipientCheckNote`), `advice` (see `recipientCheck`) or `unavailable`
     * (slow, failed or unreadable: the review says so).
     */
    recipientCheckStatus,
    /** The amount screen calls it when it opens: warms the connection to Noventia. */
    prewarmRecipientCheck,
    /** Asks for the check once per transfer; the review calls it, as it asks the fee. */
    runRecipientCheck,
    /**
     * Called from the tap that opens the review: lets the platform ask the
     * user, once, for the access the check needs. A no-op without one.
     */
    requestRecipientCheckAccess,
    /** True while a `block` waits for "Send anyway"; Confirm stays disabled until then. */
    recipientCheckHoldsConfirm,
    /** The user read the block and sends anyway. */
    sendAnyway,
  };
}

export type SendFlowState = ReturnType<typeof useSendFlowState>;
