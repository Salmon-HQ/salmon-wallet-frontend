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

  /** A node that honours `until`: only what is newer than that signature. */
  function resumableRpc(newestFirst: string[], paid: string) {
    const getSignaturesForAddress = vi.fn((_reference: string, options: { until?: string }) => ({
      send: async () => {
        const end = options.until ? newestFirst.indexOf(options.until) : newestFirst.length;
        return newestFirst.slice(0, end).map((signature) => ({ signature, err: null }));
      },
    }));
    const getTransaction = vi.fn((signature: string) => ({
      send: async () => (signature === paid ? tx(balances('0', '500000')) : tx({})),
    }));
    return { getSignaturesForAddress, getTransaction } as unknown as SolanaRpc;
  }

  it('finds a payment behind more entries than one check reads, on the next check', async () => {
    // 70 transactions that only name the reference, posted before the payment.
    const junk = Array.from({ length: 70 }, (_, index) => `junk-${index}`);
    const rpc = resumableRpc(['paid', ...[...junk].reverse()], 'paid');
    const examined: string[] = [];

    const first = await findTransferRequestSettlement(rpc, query, (signature) =>
      examined.push(signature)
    );
    expect(first).toBeNull();
    expect(examined).toEqual(['junk-59']);

    const second = await findTransferRequestSettlement(rpc, { ...query, after: 'junk-59' });
    expect(second?.signature).toBe('paid');
  });

  it('counts an errored signature as examined without reading it', async () => {
    const { rpc, getTransaction } = rpcWith(
      [
        { signature: 'failed', err: { InstructionError: [] } },
        { signature: 'other', err: null },
      ],
      { other: tx({}) }
    );
    const onExamined = vi.fn();

    await findTransferRequestSettlement(rpc, query, onExamined);

    expect(onExamined).toHaveBeenCalledWith('failed');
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
    const onExamined = vi.fn();

    await findTransferRequestSettlement(rpc, query, onExamined);

    expect(onExamined).toHaveBeenCalledWith('first');
  });

  it('stops the resume point before a transaction that came back without its details', async () => {
    const { rpc } = rpcWith(
      [
        { signature: 'bare', err: null },
        { signature: 'first', err: null },
      ],
      { first: tx({}), bare: { blockTime: null, meta: null, transaction: { message: {} } } }
    );
    const onExamined = vi.fn();

    await findTransferRequestSettlement(rpc, query, onExamined);

    expect(onExamined).toHaveBeenCalledWith('first');
  });

  it('keeps the resume point when the list was cut short of it', async () => {
    // Ten full pages never reached the last examined signature: moving the
    // point would skip whatever lies between.
    const full = Array.from({ length: 1000 }, (_, index) => ({
      signature: `sig-${index}`,
      err: { InstructionError: [] },
    }));
    const rpc = { getSignaturesForAddress: thunk(full), getTransaction: vi.fn() };
    const onExamined = vi.fn();

    await findTransferRequestSettlement(rpc as unknown as SolanaRpc, query, onExamined);

    expect(onExamined).not.toHaveBeenCalled();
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
