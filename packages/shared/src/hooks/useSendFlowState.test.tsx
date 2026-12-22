/**
 * @vitest-environment jsdom
 *
 * The send flow's state is one hook for both platforms; what is pinned here
 * is the behaviour both used to carry separately: the chain's own asset is
 * the default token, the fee is estimated once per (token, recipient) pair
 * and never without an amount, submit hands the transfer's id to the
 * receipt, and reset drops everything including the transfer hook.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const estimateFee = vi.fn();
const sendTransaction = vi.fn();
const reset = vi.fn();

vi.mock('./useSendTransaction', () => ({
  useSendTransaction: () => ({ estimateFee, sendTransaction, reset, status: 'idle' }),
}));

const requireBackup = vi.fn();
vi.mock('../contexts/PhraseBackupContext', () => ({
  usePhraseBackup: () => ({ requireBackup }),
}));

// Off unless a test turns it on, so the rest of the flow runs as without it.
const checkRecipientOutcome = vi.fn();
const isRecipientCheckEnabled = vi.fn(() => false);
const prewarmNoventiaConnection = vi.fn();
vi.mock('../blockchain/solana/noventia-recipient', () => ({
  checkRecipientOutcome: (...args: unknown[]) => checkRecipientOutcome(...args),
  isRecipientCheckEnabled: () => isRecipientCheckEnabled(),
  prewarmNoventiaConnection: () => prewarmNoventiaConnection(),
}));

import { SOL_CONSTANTS } from '../utils/balance';
import { useSendFlowState } from './useSendFlowState';
import type { RecipientCheckAccess } from '../blockchain/solana/noventia-recipient';
import type { SendToken } from '../types/ui/send-sheet';

const sol = { address: SOL_CONSTANTS.ADDRESS, symbol: 'SOL', uiAmount: '2.5' } as SendToken;
const usdc = { address: 'USDC', symbol: 'USDC', uiAmount: 10, decimals: 6 } as SendToken;

const params = { account: {} as never, blockchain: 'solana' as const, tokens: [usdc, sol] };

beforeEach(() => {
  vi.clearAllMocks();
  estimateFee.mockResolvedValue({ fee: '0.000005' });
  sendTransaction.mockResolvedValue({ txId: 'sig-1' });
  requireBackup.mockResolvedValue(true);
});

describe('useSendFlowState', () => {
  it("opens on the chain's own asset and reads its balance from the live list", async () => {
    const { result } = renderHook(() => useSendFlowState(params));
    await waitFor(() => expect(result.current.token?.address).toBe(SOL_CONSTANTS.ADDRESS));
    expect(result.current.liveBalance).toBe(2.5);
    expect(result.current.nativeBalance).toBe(2.5);
  });

  it('opens on the token the host named, when a token detail sent the user here', async () => {
    const { result } = renderHook(() =>
      useSendFlowState({ ...params, initialTokenAddress: 'USDC' })
    );
    await waitFor(() => expect(result.current.token?.address).toBe('USDC'));
    expect(result.current.liveBalance).toBe(10);
  });

  it("falls back to the chain's own asset when the named token is not held", async () => {
    const { result } = renderHook(() =>
      useSendFlowState({ ...params, initialTokenAddress: 'NotHeld' })
    );
    await waitFor(() => expect(result.current.token?.address).toBe(SOL_CONSTANTS.ADDRESS));
  });

  it('estimates the fee once per (token, recipient) pair, and never without an amount', async () => {
    const { result } = renderHook(() => useSendFlowState(params));
    await waitFor(() => expect(result.current.token).not.toBeNull());

    act(() => result.current.setRecipient({ address: 'dest' }));
    act(() => result.current.estimateFee());
    expect(estimateFee).not.toHaveBeenCalled();

    act(() => result.current.setAmount('1'));
    act(() => result.current.estimateFee());
    act(() => result.current.estimateFee());
    await waitFor(() => expect(result.current.estimatedFee).toBe('0.000005'));
    expect(estimateFee).toHaveBeenCalledTimes(1);

    // A new token drops the estimate rather than showing the old pair's.
    act(() => result.current.setToken(usdc));
    expect(result.current.estimatedFee).toBeNull();
  });

  it('submit signs nothing while the recovery-phrase check is left unconfirmed', async () => {
    requireBackup.mockResolvedValue(false);
    const { result } = renderHook(() => useSendFlowState(params));
    await waitFor(() => expect(result.current.token).not.toBeNull());

    act(() => result.current.setRecipient({ address: 'dest' }));
    act(() => result.current.setAmount('0.5'));
    await act(() => result.current.submit());

    expect(requireBackup).toHaveBeenCalled();
    expect(sendTransaction).not.toHaveBeenCalled();
    expect(result.current.txId).toBeNull();
  });

  it('submit pays the resolved address and hands the id to the receipt; reset drops it all', async () => {
    const { result } = renderHook(() => useSendFlowState(params));
    await waitFor(() => expect(result.current.token).not.toBeNull());

    act(() => result.current.setRecipient({ address: 'alice.sol', resolvedAddress: 'dest' }));
    act(() => result.current.setAmount('0.5'));
    await act(() => result.current.submit());

    expect(sendTransaction).toHaveBeenCalledWith({
      token: { address: SOL_CONSTANTS.ADDRESS, decimals: 9, symbol: 'SOL' },
      recipientAddress: 'alice.sol',
      resolvedRecipientAddress: 'dest',
      amount: 0.5,
      // The text as typed rides along: a mint with a display multiplier is
      // converted from it, not from its floating-point reading.
      amountText: '0.5',
    });
    expect(result.current.txId).toBe('sig-1');

    act(() => result.current.reset());
    expect(result.current.txId).toBeNull();
    expect(result.current.recipient).toBeNull();
    expect(result.current.amount).toBe('');
    expect(reset).toHaveBeenCalled();
  });

  describe('Max', () => {
    const ready = async () => {
      const hook = renderHook(() => useSendFlowState({ ...params, initialTokenAddress: 'USDC' }));
      await waitFor(() => expect(hook.result.current.token?.address).toBe('USDC'));
      act(() => hook.result.current.setRecipient({ address: 'dest' }));
      return hook.result;
    };

    it('tells the transfer the user asked for the whole balance', async () => {
      const result = await ready();
      act(() => result.current.setAmount('10', 'max'));
      await act(() => result.current.submit());
      expect(sendTransaction).toHaveBeenCalledWith(expect.objectContaining({ max: true }));
    });

    it('drops it once the user types over the fill', async () => {
      const result = await ready();
      act(() => result.current.setAmount('10', 'max'));
      act(() => result.current.setAmount('9'));
      await act(() => result.current.submit());
      expect(sendTransaction.mock.calls[0][0]).not.toHaveProperty('max');
    });

    it('does not carry over to another token', async () => {
      const result = await ready();
      act(() => result.current.setAmount('10', 'max'));
      act(() => result.current.setToken(sol));
      await act(() => result.current.submit());
      expect(sendTransaction.mock.calls[0][0]).not.toHaveProperty('max');
    });

    it('never applies to the amount a payment request fixed', async () => {
      const result = await ready();
      act(() => result.current.setAmount('10', 'max'));
      act(() => {
        result.current.startFromRequest(
          { recipient: 'dest', amount: '10', splToken: 'USDC', references: [] },
          params.tokens
        );
      });
      await act(() => result.current.submit());
      expect(sendTransaction.mock.calls[0][0]).not.toHaveProperty('max');
    });
  });

  describe('a Send started from a transfer request', () => {
    const request = {
      recipient: 'dest',
      amount: '2.5',
      splToken: 'USDC',
      references: ['ref-1', 'ref-2'],
      label: 'Cafe',
      message: 'Table 4',
      memo: 'pr_1',
    };

    it('locks recipient, token and amount, lands on the review, and the transfer carries the keys', async () => {
      const { result } = renderHook(() => useSendFlowState(params));
      await waitFor(() => expect(result.current.token).not.toBeNull());

      let started;
      act(() => {
        started = result.current.startFromRequest(request, params.tokens);
      });
      expect(started).toEqual({ ok: true, next: 'review' });
      // The label is not a name: it comes from the QR, and the "To" row holds
      // an address-book name everywhere else. It is shown as "Requested by".
      expect(result.current.recipient).toEqual({ address: 'dest' });
      expect(result.current.token).toBe(usdc);
      expect(result.current.amount).toBe('2.5');
      expect(result.current.request?.locked).toEqual({
        recipient: true,
        token: true,
        amount: true,
      });

      await act(() => result.current.submit());
      expect(sendTransaction).toHaveBeenCalledWith({
        token: { address: 'USDC', decimals: 6, symbol: 'USDC' },
        recipientAddress: 'dest',
        resolvedRecipientAddress: undefined,
        amount: 2.5,
        amountText: '2.5',
        memo: 'pr_1',
        references: ['ref-1', 'ref-2'],
      });
    });

    it('asks for the amount when the request names none, and pays SOL when it names no token', async () => {
      const { result } = renderHook(() => useSendFlowState(params));
      await waitFor(() => expect(result.current.token).not.toBeNull());

      let started;
      act(() => {
        started = result.current.startFromRequest(
          { recipient: 'dest', references: [] },
          params.tokens
        );
      });
      expect(started).toEqual({ ok: true, next: 'amount' });
      expect(result.current.token).toBe(sol);
      expect(result.current.request?.locked.amount).toBe(false);
    });

    it('refuses a token the account does not hold, and never substitutes another', async () => {
      const { result } = renderHook(() => useSendFlowState(params));
      await waitFor(() => expect(result.current.token).not.toBeNull());

      let started;
      act(() => {
        started = result.current.startFromRequest({ ...request, splToken: 'BONK' }, params.tokens);
      });
      expect(started).toEqual({ ok: false, reason: 'tokenNotHeld' });
      expect(result.current.request).toBeNull();
      expect(result.current.recipient).toBeNull();
    });

    it('reset and clearRequest both drop the request', async () => {
      const { result } = renderHook(() => useSendFlowState(params));
      await waitFor(() => expect(result.current.token).not.toBeNull());

      act(() => {
        result.current.startFromRequest(request, params.tokens);
      });
      act(() => result.current.clearRequest());
      expect(result.current.request).toBeNull();

      act(() => {
        result.current.startFromRequest(request, params.tokens);
      });
      act(() => result.current.reset());
      expect(result.current.request).toBeNull();
    });
  });
});

describe('a request whose amount the token cannot hold', () => {
  it('refuses more decimals than the token has, rather than rounding at pay time', async () => {
    const { result } = renderHook(() => useSendFlowState(params));
    await waitFor(() => expect(result.current.token).not.toBeNull());

    let started;
    act(() => {
      started = result.current.startFromRequest(
        { recipient: 'dest', amount: '1.2345678', splToken: 'USDC', references: [] },
        params.tokens
      );
    });
    expect(started).toEqual({ ok: false, reason: 'amountDecimals' });
    expect(result.current.request).toBeNull();
    expect(result.current.recipient).toBeNull();
  });

  it('accepts exactly as many decimals as the token has', async () => {
    const { result } = renderHook(() => useSendFlowState(params));
    await waitFor(() => expect(result.current.token).not.toBeNull());

    let started;
    act(() => {
      started = result.current.startFromRequest(
        { recipient: 'dest', amount: '1.234567', splToken: 'USDC', references: [] },
        params.tokens
      );
    });
    expect(started).toEqual({ ok: true, next: 'review' });
  });
});

/**
 * An off-curve address has no private key behind it. Typed, picked, scanned or
 * pasted as a payment request, the recipient reaches the review through this
 * state, so the review's warning is judged here once for every way in.
 */
describe('the warning about a recipient no key controls', () => {
  // An associated token account: derived from a program, so off the curve.
  const OFF_CURVE = 'HXkHFMCRQP6pw66QEGBqVsduqUQdSyrrrq82S7Rffsms';
  const WALLET = '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY';
  const validateDestinationAccount = vi.fn(async (address: string) =>
    address === OFF_CURVE
      ? { type: 'SUCCESS', code: 'off_curve_no_funds', addressType: 'PUBLIC_KEY' }
      : { type: 'SUCCESS', code: 'valid', addressType: 'PUBLIC_KEY' }
  );
  const withValidation = { ...params, account: { validateDestinationAccount } as never };

  it('warns about an off-curve recipient that arrived in a payment request', async () => {
    const { result } = renderHook(() => useSendFlowState(withValidation));
    await waitFor(() => expect(result.current.token).not.toBeNull());

    act(() => {
      result.current.startFromRequest(
        { recipient: OFF_CURVE, amount: '1', references: [] },
        params.tokens
      );
    });

    await waitFor(() =>
      expect(result.current.recipientWarning).toBe('send.validation.off_curve_no_funds')
    );
    expect(validateDestinationAccount).toHaveBeenCalledWith(OFF_CURVE);
  });

  it('judges the resolved address of a typed name, and says nothing for an ordinary one', async () => {
    const { result } = renderHook(() => useSendFlowState(withValidation));
    await waitFor(() => expect(result.current.token).not.toBeNull());

    act(() => result.current.setRecipient({ address: 'alice.sol', resolvedAddress: OFF_CURVE }));
    await waitFor(() =>
      expect(result.current.recipientWarning).toBe('send.validation.off_curve_no_funds')
    );

    act(() => result.current.setRecipient({ address: WALLET }));
    expect(result.current.recipientWarning).toBeNull();
  });

  // Off the curve is a property of the address itself: a failed lookup only
  // loses whether the account holds funds, never the warning.
  it('still warns when the network check fails', async () => {
    const failing = {
      ...params,
      account: { validateDestinationAccount: vi.fn().mockRejectedValue(new Error('fetch failed')) },
    } as never;
    const offline = {
      ...params,
      account: {
        validateDestinationAccount: vi.fn(async () => ({ type: 'ERROR', code: 'network_error' })),
      },
    } as never;

    for (const flowParams of [failing, offline]) {
      const { result } = renderHook(() => useSendFlowState(flowParams));
      await waitFor(() => expect(result.current.token).not.toBeNull());
      act(() => result.current.setRecipient({ address: OFF_CURVE }));
      await act(async () => {});
      expect(result.current.recipientWarning).toBe('send.validation.off_curve_has_funds');
    }
  });

  // The transfer pays `resolvedAddress ?? address`; the warning judges the same.
  it('judges exactly the address the transfer pays', async () => {
    const { result } = renderHook(() => useSendFlowState(withValidation));
    await waitFor(() => expect(result.current.token).not.toBeNull());

    act(() => result.current.setRecipient({ address: OFF_CURVE, resolvedAddress: '' }));
    await act(async () => {});

    expect(validateDestinationAccount).not.toHaveBeenCalledWith(OFF_CURVE);
    expect(result.current.recipientWarning).toBeNull();
  });
});

describe("Noventia's recipient check", () => {
  const FROM = 'SenderSyntheticAddress1111111111111111111111';
  const TO = 'RecipientSyntheticAddress111111111111111111';
  const withAccount = { ...params, account: { getReceiveAddress: () => FROM } as never };
  const block = { decision: 'block', reason: { text: 'A token mint.', proofs: [] } };
  const blockOutcome = { status: 'advice', advice: block };
  const clear = { status: 'clear' };

  beforeEach(() => {
    isRecipientCheckEnabled.mockReturnValue(true);
  });

  async function onReview(recipientCheckAccess?: RecipientCheckAccess) {
    const hook = renderHook(() => useSendFlowState({ ...withAccount, recipientCheckAccess }));
    await waitFor(() => expect(hook.result.current.token).not.toBeNull());
    act(() => hook.result.current.setToken(usdc));
    act(() => hook.result.current.setRecipient({ address: TO }));
    act(() => hook.result.current.setAmount('1.5'));
    return hook;
  }

  it('asks once per transfer, with the mint and the amount in base units', async () => {
    checkRecipientOutcome.mockResolvedValue(clear);
    const { result } = await onReview();

    act(() => result.current.runRecipientCheck());
    act(() => result.current.runRecipientCheck());

    expect(checkRecipientOutcome).toHaveBeenCalledTimes(1);
    expect(checkRecipientOutcome).toHaveBeenCalledWith({
      from: FROM,
      to: TO,
      mint: 'USDC',
      amount: '1500000',
    });
  });

  it('asks nothing when the check is off', async () => {
    isRecipientCheckEnabled.mockReturnValue(false);
    const { result } = await onReview();
    act(() => result.current.runRecipientCheck());
    expect(checkRecipientOutcome).not.toHaveBeenCalled();
    expect(result.current.recipientCheck).toBeNull();
    expect(result.current.recipientCheckHoldsConfirm).toBe(false);
  });

  it('holds Confirm on a block until the user sends anyway', async () => {
    checkRecipientOutcome.mockResolvedValue(blockOutcome);
    const { result } = await onReview();

    act(() => result.current.runRecipientCheck());
    await waitFor(() => expect(result.current.recipientCheck).toEqual(block));
    expect(result.current.recipientCheckHoldsConfirm).toBe(true);

    act(() => result.current.sendAnyway());
    expect(result.current.recipientCheckHoldsConfirm).toBe(false);
  });

  it('is clear on an allow: nothing shown, nothing held', async () => {
    checkRecipientOutcome.mockResolvedValue(clear);
    const { result } = await onReview();

    act(() => result.current.runRecipientCheck());
    await waitFor(() => expect(result.current.recipientCheckStatus).toBe('clear'));
    expect(result.current.recipientCheck).toBeNull();
    expect(result.current.recipientCheckNote).toBeNull();
    expect(result.current.recipientCheckHoldsConfirm).toBe(false);
  });

  it('carries the note of an allow for a new address, and holds nothing', async () => {
    const note = {
      reason: { text: 'This is a new address and the first payment to it.', proofs: [] },
    };
    checkRecipientOutcome.mockResolvedValue({ status: 'note', note });
    const { result } = await onReview();

    act(() => result.current.runRecipientCheck());
    await waitFor(() => expect(result.current.recipientCheckStatus).toBe('note'));
    expect(result.current.recipientCheckNote).toEqual(note);
    expect(result.current.recipientCheck).toBeNull();
    expect(result.current.recipientCheckHoldsConfirm).toBe(false);
  });

  it('says checking while the answer is on its way, without holding Confirm', async () => {
    let answer: (o: unknown) => void = () => undefined;
    checkRecipientOutcome.mockReturnValue(new Promise((r) => (answer = r)));
    const { result } = await onReview();

    expect(result.current.recipientCheckStatus).toBe('off');
    act(() => result.current.runRecipientCheck());
    expect(result.current.recipientCheckStatus).toBe('checking');
    expect(result.current.recipientCheckHoldsConfirm).toBe(false);

    await act(async () => answer(blockOutcome));
    expect(result.current.recipientCheckStatus).toBe('advice');
  });

  it('says the check is unavailable when it failed or was slow, and holds nothing', async () => {
    checkRecipientOutcome.mockResolvedValue({ status: 'unavailable' });
    const { result } = await onReview();

    act(() => result.current.runRecipientCheck());
    await waitFor(() => expect(result.current.recipientCheckStatus).toBe('unavailable'));
    expect(result.current.recipientCheck).toBeNull();
    expect(result.current.recipientCheckHoldsConfirm).toBe(false);
  });

  describe('the pre-warm from the amount screen', () => {
    it('opens the connection on Solana when the check is on', async () => {
      const { result } = await onReview();
      act(() => result.current.prewarmRecipientCheck());
      expect(prewarmNoventiaConnection).toHaveBeenCalledTimes(1);
    });

    it('opens nothing when the check is off', async () => {
      isRecipientCheckEnabled.mockReturnValue(false);
      const { result } = await onReview();
      act(() => result.current.prewarmRecipientCheck());
      expect(prewarmNoventiaConnection).not.toHaveBeenCalled();
    });

    it('opens nothing on another chain', async () => {
      const { result } = renderHook(() =>
        useSendFlowState({ ...withAccount, blockchain: 'bitcoin' as never })
      );
      act(() => result.current.prewarmRecipientCheck());
      expect(prewarmNoventiaConnection).not.toHaveBeenCalled();
    });

    it('waits for the browser permission (the extension), and asks the user nothing', async () => {
      const denied = { granted: vi.fn(async () => false), request: vi.fn(async () => true) };
      const first = await onReview(denied);
      act(() => first.result.current.prewarmRecipientCheck());
      await act(async () => {});
      expect(prewarmNoventiaConnection).not.toHaveBeenCalled();
      expect(denied.request).not.toHaveBeenCalled();

      const allowed = { granted: vi.fn(async () => true), request: vi.fn(async () => true) };
      const second = await onReview(allowed);
      act(() => second.result.current.prewarmRecipientCheck());
      await act(async () => {});
      expect(prewarmNoventiaConnection).toHaveBeenCalledTimes(1);
      expect(allowed.request).not.toHaveBeenCalled();
    });
  });

  describe('behind a browser permission (the extension)', () => {
    const access = (granted: boolean[], request: boolean) => {
      const answers = [...granted];
      return {
        granted: vi.fn(async () => answers.shift() ?? granted[granted.length - 1]),
        request: vi.fn(async () => request),
      };
    };
    /** Lets the access answers and the state they set land. */
    const settle = () => act(async () => {});

    it('asks Noventia nothing without the permission, and the review stays as it is', async () => {
      const gate = access([false], false);
      const { result } = await onReview(gate);

      act(() => result.current.runRecipientCheck());
      await settle();

      expect(gate.granted).toHaveBeenCalled();
      expect(checkRecipientOutcome).not.toHaveBeenCalled();
      expect(result.current.recipientCheck).toBeNull();
      expect(result.current.recipientCheckHoldsConfirm).toBe(false);
    });

    it('asks Noventia once the user grants it from the tap that opened the review', async () => {
      checkRecipientOutcome.mockResolvedValue(blockOutcome);
      const gate = access([false, true], true);
      const { result } = await onReview(gate);

      // The tap asks the browser; the review it opens runs the check at once.
      act(() => result.current.requestRecipientCheckAccess());
      act(() => result.current.runRecipientCheck());
      await settle();
      expect(gate.request).toHaveBeenCalledTimes(1);

      // The grant re-creates the callback, and the review runs it again.
      act(() => result.current.runRecipientCheck());
      await waitFor(() => expect(result.current.recipientCheck).toEqual(block));
      expect(checkRecipientOutcome).toHaveBeenCalledTimes(1);
    });

    it('asks the browser nothing when the check is off', async () => {
      isRecipientCheckEnabled.mockReturnValue(false);
      const gate = access([false], true);
      const { result } = await onReview(gate);

      act(() => result.current.requestRecipientCheckAccess());
      await settle();

      expect(gate.request).not.toHaveBeenCalled();
    });

    it('asks the browser nothing on another chain', async () => {
      const gate = access([false], true);
      const { result } = renderHook(() =>
        useSendFlowState({
          ...withAccount,
          blockchain: 'bitcoin' as never,
          recipientCheckAccess: gate,
        })
      );

      act(() => result.current.requestRecipientCheckAccess());
      await settle();

      expect(gate.request).not.toHaveBeenCalled();
    });

    it('leaves the review as it is when the user declines', async () => {
      const gate = access([false], false);
      const { result } = await onReview(gate);

      act(() => result.current.requestRecipientCheckAccess());
      act(() => result.current.runRecipientCheck());
      await settle();
      act(() => result.current.runRecipientCheck());
      await settle();

      expect(checkRecipientOutcome).not.toHaveBeenCalled();
      expect(result.current.recipientCheckHoldsConfirm).toBe(false);
    });
  });

  it('drops an answer that belongs to an earlier transfer', async () => {
    checkRecipientOutcome.mockResolvedValue(blockOutcome);
    const { result } = await onReview();

    act(() => result.current.runRecipientCheck());
    await waitFor(() => expect(result.current.recipientCheck).toEqual(block));

    act(() => result.current.setAmount('2'));
    expect(result.current.recipientCheck).toBeNull();
    expect(result.current.recipientCheckHoldsConfirm).toBe(false);
  });

  it('keeps a block when a slower answer for an earlier transfer lands after it', async () => {
    let answerEarlier: (o: unknown) => void = () => undefined;
    checkRecipientOutcome.mockReturnValueOnce(new Promise((r) => (answerEarlier = r)));
    checkRecipientOutcome.mockResolvedValueOnce(blockOutcome);
    const { result } = await onReview();

    act(() => result.current.runRecipientCheck());
    act(() => result.current.setAmount('2'));
    act(() => result.current.runRecipientCheck());
    await waitFor(() => expect(result.current.recipientCheckHoldsConfirm).toBe(true));

    await act(async () => answerEarlier(clear));
    expect(result.current.recipientCheck).toEqual(block);
    expect(result.current.recipientCheckHoldsConfirm).toBe(true);
  });

  it('finds the block again on the way back to a transfer, and asks once for each', async () => {
    checkRecipientOutcome.mockResolvedValueOnce(blockOutcome);
    checkRecipientOutcome.mockResolvedValue(clear);
    const { result } = await onReview();

    act(() => result.current.runRecipientCheck());
    await waitFor(() => expect(result.current.recipientCheckHoldsConfirm).toBe(true));
    const amount = result.current.amount;

    act(() => result.current.setAmount('2'));
    act(() => result.current.runRecipientCheck());
    await waitFor(() => expect(result.current.recipientCheckStatus).toBe('clear'));
    expect(result.current.recipientCheckHoldsConfirm).toBe(false);

    act(() => result.current.setAmount(amount));
    act(() => result.current.runRecipientCheck());
    expect(result.current.recipientCheck).toEqual(block);
    expect(result.current.recipientCheckHoldsConfirm).toBe(true);
    expect(checkRecipientOutcome).toHaveBeenCalledTimes(2);
  });

  it('keeps the block when the same amount is typed another way', async () => {
    checkRecipientOutcome.mockResolvedValueOnce(blockOutcome);
    checkRecipientOutcome.mockResolvedValue({ status: 'unavailable' });
    const { result } = await onReview();

    act(() => result.current.runRecipientCheck());
    await waitFor(() => expect(result.current.recipientCheckHoldsConfirm).toBe(true));
    const { amount } = result.current;

    act(() => result.current.setAmount(amount.includes('.') ? `${amount}0` : `${amount}.0`));
    act(() => result.current.runRecipientCheck());
    expect(result.current.amount).not.toBe(amount);
    expect(result.current.recipientCheck).toEqual(block);
    expect(result.current.recipientCheckHoldsConfirm).toBe(true);
    expect(checkRecipientOutcome).toHaveBeenCalledTimes(1);
  });

  it('drops an answer that lands after the user left the flow', async () => {
    let answerEarlier: (o: unknown) => void = () => undefined;
    checkRecipientOutcome.mockReturnValueOnce(new Promise((r) => (answerEarlier = r)));
    checkRecipientOutcome.mockResolvedValueOnce(blockOutcome);
    const { result } = await onReview();
    const { token, recipient, amount } = result.current;

    act(() => result.current.runRecipientCheck());
    act(() => result.current.reset());
    act(() => {
      result.current.setToken(token);
      result.current.setRecipient(recipient);
      result.current.setAmount(amount);
    });
    act(() => result.current.runRecipientCheck());
    await waitFor(() => expect(result.current.recipientCheckHoldsConfirm).toBe(true));

    await act(async () => answerEarlier({ status: 'unavailable' }));
    expect(result.current.recipientCheck).toEqual(block);
    expect(result.current.recipientCheckHoldsConfirm).toBe(true);
  });
});
