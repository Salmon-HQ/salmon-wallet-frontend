import { describe, expect, it, vi } from 'vitest';
import type { SolanaRpc } from './networks';
import { findTransferRequestSettlement } from './transfer-request-settlement';

const REFERENCE = '82ZJ7nbGpixjeDCmEhUcmwXYfvurzAgGdtSMuHnUgyny';
const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const OWNER = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN';
const PAYER = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';

const query = { reference: REFERENCE, mint: MINT, recipientOwner: OWNER, amountAtomic: '500000' };

const thunk = <T>(value: T) => vi.fn().mockReturnValue({ send: async () => value });

function balances(pre: string, post: string, mint = MINT, owner = OWNER) {
  return {
    preTokenBalances: [{ accountIndex: 1, mint, owner, uiTokenAmount: { amount: pre } }],
    postTokenBalances: [{ accountIndex: 1, mint, owner, uiTokenAmount: { amount: post } }],
  };
}

function tx(meta: Record<string, unknown>, err: unknown = null) {
  return {
    blockTime: 1_700_000_000n,
    meta: { err, ...meta },
    transaction: { message: { accountKeys: [{ pubkey: PAYER }] } },
  };
}

function rpcWith(signatures: unknown[], transactions: Record<string, unknown>) {
  const getTransaction = vi.fn((signature: string) => ({
    send: async () => transactions[signature] ?? null,
  }));
  return {
    rpc: { getSignaturesForAddress: thunk(signatures), getTransaction } as unknown as SolanaRpc,
    getTransaction,
  };
}

describe('findTransferRequestSettlement', () => {
  it('settles on a finalized transfer of exactly the amount to the owner', async () => {
    const { rpc } = rpcWith([{ signature: 'sig1', err: null }], {
      sig1: tx(balances('1000000', '1500000')),
    });
    await expect(findTransferRequestSettlement(rpc, query)).resolves.toEqual({
      signature: 'sig1',
      payer: PAYER,
      blockTime: 1_700_000_000,
      receivedAtomic: '500000',
    });
  });

  it('settles on a transfer of more than the amount, and says how much arrived', async () => {
    const { rpc } = rpcWith([{ signature: 'sig1', err: null }], {
      sig1: tx(balances('0', '750000')),
    });
    await expect(findTransferRequestSettlement(rpc, query)).resolves.toMatchObject({
      signature: 'sig1',
      receivedAtomic: '750000',
    });
  });

  it.each([
    ['a smaller amount', balances('0', '400000')],
    ['a different mint', balances('0', '500000', 'So11111111111111111111111111111111111111112')],
    ['an account the receiver does not own', balances('0', '500000', MINT, PAYER)],
    ['no token balances at all', {}],
  ])('stays pending on %s', async (_label, meta) => {
    const { rpc } = rpcWith([{ signature: 'sig1', err: null }], { sig1: tx(meta) });
    await expect(findTransferRequestSettlement(rpc, query)).resolves.toBeNull();
  });

  it('skips an errored signature and a failed transaction, and keeps looking', async () => {
    const { rpc, getTransaction } = rpcWith(
      [
        { signature: 'failed-at-index', err: { InstructionError: [0, 'Custom'] } },
        { signature: 'failed-meta', err: null },
        { signature: 'good', err: null },
      ],
      {
        'failed-meta': tx(balances('0', '500000'), { InstructionError: [1, 'Custom'] }),
        good: tx(balances('0', '500000')),
      }
    );
    const settlement = await findTransferRequestSettlement(rpc, query);
    expect(settlement?.signature).toBe('good');
    expect(getTransaction).not.toHaveBeenCalledWith('failed-at-index', expect.anything());
  });

  it('asks the network at finalized and by the reference', async () => {
    const { rpc } = rpcWith([], {});
    await expect(findTransferRequestSettlement(rpc, query)).resolves.toBeNull();
    expect(rpc.getSignaturesForAddress).toHaveBeenCalledWith(REFERENCE, {
      limit: 1000,
      commitment: 'finalized',
    });
  });

  it('finds a payment buried under later transactions that only name the reference', async () => {
    // Anyone holding the request's QR knows the reference and can post cheap
    // transactions that name it. A node returns the newest first, so the real
    // payment is at the far end of the list.
    const burial = Array.from({ length: 40 }, (_, index) => ({
      signature: `burial-${index}`,
      err: null,
    }));
    const { rpc, getTransaction } = rpcWith([...burial, { signature: 'paid', err: null }], {
      ...Object.fromEntries(burial.map((entry) => [entry.signature, tx({})])),
      paid: tx(balances('0', '500000')),
    });

    const settlement = await findTransferRequestSettlement(rpc, query);

    expect(settlement?.signature).toBe('paid');
    // Oldest first: the payment was decided before any burial entry was read.
    expect(getTransaction).toHaveBeenCalledTimes(1);
  });

  it('pages the signature list instead of reading only the first page', async () => {
    const page = (start: number, count: number) =>
      Array.from({ length: count }, (_, index) => ({
        signature: `sig-${start + index}`,
        err: null,
      }));
    const first = page(0, 1000);
    const second = page(1000, 1);
    const getSignaturesForAddress = vi.fn((_reference: string, options: { before?: string }) => ({
      send: async () => (options.before === 'sig-999' ? second : first),
    }));
    const getTransaction = vi.fn((signature: string) => ({
      send: async () => (signature === 'sig-1000' ? tx(balances('0', '500000')) : tx({})),
    }));
    const rpc = { getSignaturesForAddress, getTransaction } as unknown as SolanaRpc;

    const settlement = await findTransferRequestSettlement(rpc, query);

    expect(getSignaturesForAddress).toHaveBeenCalledTimes(2);
    expect(settlement?.signature).toBe('sig-1000');
  });

  it('counts an errored signature as examined without reading it', async () => {
    const { rpc, getTransaction } = rpcWith(
      [
        { signature: 'failed', err: { InstructionError: [] } },
        { signature: 'other', err: null },
      ],
      { other: tx({}) }
    );
    const onResume = vi.fn();

    await findTransferRequestSettlement(rpc, query, onResume);

    expect(onResume).toHaveBeenCalledWith({ after: 'failed' });
    expect(getTransaction).toHaveBeenCalledTimes(1);
  });

  it('stops the resume point before a transaction the node could not return', async () => {
    // Oldest first: read, missing, read. The missing one may be the payment.
    const { rpc } = rpcWith(
      [
        { signature: 'later', err: null },
        { signature: 'missing', err: null },
        { signature: 'first', err: null },
      ],
      { first: tx({}), later: tx({}) }
    );
    const onResume = vi.fn();

    await findTransferRequestSettlement(rpc, query, onResume);

    expect(onResume).toHaveBeenCalledWith({ after: 'first' });
  });

  it('stops the resume point before a transaction that came back without its details', async () => {
    const { rpc } = rpcWith(
      [
        { signature: 'bare', err: null },
        { signature: 'first', err: null },
      ],
      { first: tx({}), bare: { blockTime: null, meta: null, transaction: { message: {} } } }
    );
    const onResume = vi.fn();

    await findTransferRequestSettlement(rpc, query, onResume);

    expect(onResume).toHaveBeenCalledWith({ after: 'first' });
  });

  it('keeps the resume point when the list was cut short of it, and says how far down it got', async () => {
    // Ten full pages never reached the last examined signature: moving the
    // point would skip whatever lies between.
    const full = Array.from({ length: 1000 }, (_, index) => ({
      signature: `sig-${index}`,
      err: { InstructionError: [] },
    }));
    const rpc = { getSignaturesForAddress: thunk(full), getTransaction: vi.fn() };
    const onResume = vi.fn();

    await findTransferRequestSettlement(rpc as unknown as SolanaRpc, query, onResume);

    expect(onResume).toHaveBeenCalledWith({ after: undefined, marks: ['sig-999'] });
  });

  type Listed = { signature: string; err: unknown };

  /**
   * A node that pages as a validator does: newest first, `before` exclusive,
   * and an empty answer for a `before` it does not know.
   */
  function pagingRpc(
    newestFirst: Listed[],
    paid: string,
    {
      forgets = {} as Record<string, number>,
      cuts = {} as Record<string, number>,
      unreadable = [] as string[],
    } = {}
  ) {
    const asked = new Map<string, number>();
    const getSignaturesForAddress = vi.fn(
      (_reference: string, options: { limit: number; before?: string }) => ({
        send: async () => {
          if (!options.before) return newestFirst.slice(0, options.limit);
          // Forgets a signature the nth time it is asked from: another machine behind the same address.
          const times = (asked.get(options.before) ?? 0) + 1;
          asked.set(options.before, times);
          if (forgets[options.before] === times) return [];
          // Or answers it once with a page cut short.
          const limit = times === 1 && cuts[options.before] ? cuts[options.before] : options.limit;
          const at = newestFirst.findIndex((entry) => entry.signature === options.before);
          return at < 0 ? [] : newestFirst.slice(at + 1, at + 1 + limit);
        },
      })
    );
    const getTransaction = vi.fn((signature: string) => ({
      send: async () => {
        if (unreadable.includes(signature)) return null;
        return signature === paid ? tx(balances('0', '500000')) : tx({});
      },
    }));
    return { getSignaturesForAddress, getTransaction, newestFirst };
  }

  /** Checks one after another, each taking up where the last one said, until one settles. */
  async function checksUntilSettled(
    rpc: ReturnType<typeof pagingRpc>,
    limit: number,
    betweenChecks?: (check: number) => void,
    from: { after?: string; marks?: string[] } = {}
  ) {
    let point = from;
    for (let checks = 1; checks <= limit; checks += 1) {
      const pages = rpc.getSignaturesForAddress.mock.calls.length;
      const reads = rpc.getTransaction.mock.calls.length;
      const settlement = await findTransferRequestSettlement(
        rpc as unknown as SolanaRpc,
        { ...query, ...point },
        (next) => (point = next)
      );
      // No check goes past its ten pages and its sixty transactions.
      expect(rpc.getSignaturesForAddress.mock.calls.length - pages).toBeLessThanOrEqual(10);
      expect(rpc.getTransaction.mock.calls.length - reads).toBeLessThanOrEqual(60);
      if (settlement) return { settlement, checks };
      betweenChecks?.(checks);
    }
    return null;
  }

  /** `length` entries, newest first: failed ones, except where `went` says the transaction went through. */
  const listed = (length: number, paidAt: number, went: (index: number) => boolean): Listed[] =>
    Array.from({ length }, (_, index) => ({
      signature: index === paidAt ? 'paid' : `junk-${index}`,
      err: index === paidAt || went(index) ? null : { InstructionError: [] },
    }));

  it('finds a payment behind more entries than one check reads, on the next check', async () => {
    // 70 transactions that only name the reference, posted before the payment.
    const rpc = pagingRpc(
      listed(71, 0, () => true),
      'paid'
    );
    const onResume = vi.fn();

    const first = await findTransferRequestSettlement(rpc as unknown as SolanaRpc, query, onResume);
    expect(first).toBeNull();
    expect(onResume).toHaveBeenCalledWith({ after: 'junk-11' });

    const second = await findTransferRequestSettlement(rpc as unknown as SolanaRpc, {
      ...query,
      after: 'junk-11',
    });
    expect(second?.signature).toBe('paid');
  });

  // The payment is the newest entry. Right under it sit 100 transactions that
  // went through and name the reference, more than one check reads; under
  // those, failed ones that only make the list longer than one check walks.
  it.each([
    ['more entries than one check can walk', 12_101],
    ['a list that ends one entry past a whole number of walks', 20_001],
    ['a list three walks long', 30_000],
  ])('finds a payment buried in %s', async (_label, length) => {
    const rpc = pagingRpc(
      listed(length, 0, (index) => index <= 100),
      'paid'
    );

    const result = await checksUntilSettled(rpc, 40);

    expect(result?.settlement.signature).toBe('paid');
  });

  it('reads on through a stretch that holds more transactions than one check reads', async () => {
    // 200 transactions that went through, deep under two walks of failed ones.
    const rpc = pagingRpc(
      listed(25_000, 0, (index) => index >= 21_000 && index < 21_200),
      'paid'
    );

    const result = await checksUntilSettled(rpc, 40);

    expect(result?.settlement.signature).toBe('paid');
  });

  it('finds the payment while new entries keep arriving', async () => {
    const rpc = pagingRpc(
      listed(20_001, 10_157, (index) => index % 100 === 0),
      'paid'
    );

    const result = await checksUntilSettled(rpc, 60, (check) =>
      rpc.newestFirst.unshift({ signature: `late-${check}`, err: { InstructionError: [] } })
    );

    expect(result?.settlement.signature).toBe('paid');
  });

  it('skips nothing when the node answers a mark with a page cut short', async () => {
    // The payment lies under the mark, and the oldest entry is already ruled
    // out. The walk from the mark gets 500 entries and then nothing: read as
    // the whole stretch, that would rule out the 2,500 it never saw.
    const rpc = pagingRpc(
      listed(12_000, 11_000, () => false),
      'paid',
      {
        cuts: { 'junk-8999': 500 },
      }
    );

    const result = await checksUntilSettled(rpc, 40, undefined, {
      after: 'junk-11999',
      marks: ['junk-8999'],
    });

    expect(result?.settlement.signature).toBe('paid');
  });

  it('builds nothing on an empty answer to a mark the node forgot', async () => {
    const rpc = pagingRpc(
      listed(12_000, 11_000, () => false),
      'paid',
      {
        forgets: { 'junk-8999': 1 },
      }
    );
    const onResume = vi.fn();

    await findTransferRequestSettlement(
      rpc as unknown as SolanaRpc,
      { ...query, after: 'junk-11999', marks: ['junk-8999'] },
      onResume
    );

    expect(onResume).toHaveBeenCalledWith({ after: 'junk-11999' });
  });

  it('reads the list in full when the node never knew the resume point', async () => {
    // Another node, or one that keeps only recent history: the stored point
    // is not in its list. Asking about it forever would hide the payment.
    const rpc = pagingRpc(
      listed(71, 0, () => true),
      'paid'
    );

    const result = await checksUntilSettled(rpc, 5, undefined, { after: 'gone' });

    expect(result?.settlement.signature).toBe('paid');
  });

  /** Answers each check from the next of `backends`, in turn. */
  function inTurn(backends: ReturnType<typeof pagingRpc>[]) {
    let check = -1;
    const current = () => backends[check % backends.length];
    return {
      next: () => (check += 1),
      rpc: {
        getSignaturesForAddress: vi.fn((...args: [string, { limit: number; before?: string }]) =>
          current().getSignaturesForAddress(...args)
        ),
        getTransaction: vi.fn((signature: string) => current().getTransaction(signature)),
      },
    };
  }

  async function settledWithin(turns: ReturnType<typeof inTurn>, limit: number) {
    let point: { after?: string; marks?: string[] } = {};
    for (let checks = 1; checks <= limit; checks += 1) {
      turns.next();
      const settlement = await findTransferRequestSettlement(
        turns.rpc as unknown as SolanaRpc,
        { ...query, ...point },
        (next) => (point = next)
      );
      if (settlement) return settlement;
    }
    return null;
  }

  it('finds the payment when checks alternate between a node with the whole list and one with only its newest part', async () => {
    const whole = listed(200, 0, () => true);
    const turns = inTurn([pagingRpc(whole, 'paid'), pagingRpc(whole.slice(0, 100), 'paid')]);

    expect((await settledWithin(turns, 12))?.signature).toBe('paid');
  });

  it('loses no progress to an empty answer now and then', async () => {
    // Every third check the node answers with nothing at all. Reading through
    // the 400 transactions under the payment takes more checks than that.
    const whole = pagingRpc(
      listed(401, 0, () => true),
      'paid'
    );
    const turns = inTurn([whole, whole, pagingRpc([], 'paid')]);

    expect((await settledWithin(turns, 20))?.signature).toBe('paid');
  });

  it('keeps the deepest marks when there are more than it stores', async () => {
    const rpc = pagingRpc(
      listed(10_200, -1, () => false),
      'paid'
    );
    const stored = [...Array.from({ length: 127 }, (_, index) => `mark-${index}`), 'junk-100'];
    const onResume = vi.fn();

    await findTransferRequestSettlement(
      rpc as unknown as SolanaRpc,
      { ...query, after: 'junk-10199', marks: stored },
      onResume
    );

    const { marks } = onResume.mock.calls[0][0];
    expect(marks).toHaveLength(128);
    expect(marks[0]).toBe('mark-1');
    expect(marks[127]).toBe('junk-9100');
  });

  it('finds the payment while more than a page of new entries arrives between checks', async () => {
    const rpc = pagingRpc(
      listed(20_001, 10_157, (index) => index % 100 === 0),
      'paid'
    );

    const result = await checksUntilSettled(rpc, 60, (check) =>
      rpc.newestFirst.unshift(
        ...Array.from({ length: 1_500 }, (_, index) => ({
          signature: `late-${check}-${index}`,
          err: { InstructionError: [] },
        }))
      )
    );

    expect(result?.settlement.signature).toBe('paid');
  });

  it('starts over from the newest entry rather than wait under one the node cannot return', async () => {
    // junk-11500 never comes back, and above it sit more transactions than one
    // check reads. The payment arrives later, as the newest entry, where only
    // a check that starts from the newest entry reads it.
    const rpc = pagingRpc(
      listed(12_000, -1, (index) => index >= 11_400 && index <= 11_500),
      'paid',
      { unreadable: ['junk-11500'] }
    );

    const result = await checksUntilSettled(rpc, 12, (check) => {
      if (check === 3) rpc.newestFirst.unshift({ signature: 'paid', err: null });
    });

    expect(result?.settlement.signature).toBe('paid');
  });

  it('lets an RPC failure through so the caller keeps its last state', async () => {
    const rpc = {
      getSignaturesForAddress: vi.fn().mockReturnValue({
        send: async () => {
          throw new Error('rpc down');
        },
      }),
    } as unknown as SolanaRpc;
    await expect(findTransferRequestSettlement(rpc, query)).rejects.toThrow('rpc down');
  });
});

describe('who paid', () => {
  const RELAYER = 'GDDMwNyyx8uB6zrqwBFHjLLG3TBYk2F8Az4yrQC5RzMp';

  it('names the account whose tokens left, not whoever paid the fee', async () => {
    const meta = {
      preTokenBalances: [
        { accountIndex: 1, mint: MINT, owner: OWNER, uiTokenAmount: { amount: '0' } },
        { accountIndex: 2, mint: MINT, owner: PAYER, uiTokenAmount: { amount: '900000' } },
      ],
      postTokenBalances: [
        { accountIndex: 1, mint: MINT, owner: OWNER, uiTokenAmount: { amount: '500000' } },
        { accountIndex: 2, mint: MINT, owner: PAYER, uiTokenAmount: { amount: '400000' } },
      ],
    };
    const { rpc } = rpcWith([{ signature: 'sig1', err: null }], {
      sig1: {
        blockTime: 1_700_000_000n,
        meta: { err: null, ...meta },
        transaction: { message: { accountKeys: [{ pubkey: RELAYER }] } },
      },
    });
    await expect(findTransferRequestSettlement(rpc, query)).resolves.toMatchObject({
      payer: PAYER,
    });
  });

  it('falls back to the fee payer when no token account was debited on chain', async () => {
    const { rpc } = rpcWith([{ signature: 'sig1', err: null }], {
      sig1: tx(balances('1000000', '1500000')),
    });
    await expect(findTransferRequestSettlement(rpc, query)).resolves.toMatchObject({
      payer: PAYER,
    });
  });
});
