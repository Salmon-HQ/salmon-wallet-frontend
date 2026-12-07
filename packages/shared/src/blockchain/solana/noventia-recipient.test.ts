/**
 * Noventia recipient check: what the review shows for each answer, that every
 * failure is `unavailable` (fail-open, and said on the review), and that the
 * pre-warm carries nothing but the address of the check.
 *
 * Addresses and signatures here are synthetic: they belong to nobody.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  RECIPIENT_CHECK_TIMEOUT_MS,
  checkRecipientOutcome,
  isRecipientCheckEnabled,
  noventiaAddressUrl,
  noventiaProofUrl,
  prewarmNoventiaConnection,
  toRecipientAdvice,
  type NoventiaDecision,
  type NoventiaProof,
} from './noventia-recipient';

const FROM = '7XhW2nVaYb3mCqTn5Kd8LpRs4Fg6JkMuEw9HzBcDxQyA';
const TO = '7XhWq9RtLm2Nb5Vc8Xz3Kp6Jw4Hd1Gf7Sa9QeTyUxQyA';
const TX_PROOF: NoventiaProof = {
  kind: 'solana-tx',
  signature: '5Synthetic1Signature2For3Tests4Only5NotOnChain6Anywhere7AbCdEfGhJkLmNpQrStUvWxYz', // no-secrets-ignore: synthetic, made up for this test
  slot: 300000000,
};

const answer = (decision: NoventiaDecision, proofs: unknown[] = [TX_PROOF]) => ({
  verdict: {
    decision,
    complete: true,
    reasons: [
      {
        code: decision === 'block' ? 'not_a_wallet' : 'look_alike_address',
        decision,
        messageCode: `verdict.recipient.${decision}`,
        text: `A ${decision} sentence from the core.`,
        params: {},
        factIds: [],
        proofs,
      },
    ],
  },
});

const respond = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('toRecipientAdvice', () => {
  it('shows nothing on allow', () => {
    expect(toRecipientAdvice(answer('allow'))).toBeNull();
  });

  it('carries the strictest reason and its proofs on review and on block', () => {
    expect(toRecipientAdvice(answer('review'))).toMatchObject({
      decision: 'review',
      reason: { text: 'A review sentence from the core.', proofs: [TX_PROOF] },
    });
    expect(toRecipientAdvice(answer('block'))?.decision).toBe('block');
  });

  it('drops a proof it cannot open, and keeps the rest', () => {
    const advice = toRecipientAdvice(
      answer('review', [{ kind: 'solana-account', address: TO }, TX_PROOF, null, 'x'])
    );
    expect(advice?.reason.proofs).toEqual([TX_PROOF]);
  });

  it.each([null, undefined, {}, { verdict: {} }, { verdict: { decision: 'maybe', reasons: [] } }])(
    'shows nothing for an answer that is not the published shape: %j',
    (body) => {
      expect(toRecipientAdvice(body)).toBeNull();
    }
  );

  it('shows nothing for a review without a reason to show', () => {
    expect(
      toRecipientAdvice({ verdict: { decision: 'review', complete: false, reasons: [] } })
    ).toBeNull();
  });
});

describe('checkRecipientOutcome', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv('VITE_NOVENTIA_API_KEY', 'test-key');
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    fetchMock.mockReset();
  });

  it('is off, and calls nothing, without a key', async () => {
    vi.stubEnv('VITE_NOVENTIA_API_KEY', '');
    expect(isRecipientCheckEnabled()).toBe(false);
    await expect(checkRecipientOutcome({ from: FROM, to: TO })).resolves.toEqual({
      status: 'clear',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks the public recipient check with the key, and reads its verdict', async () => {
    fetchMock.mockReturnValueOnce(respond(200, answer('block')));
    const outcome = await checkRecipientOutcome({ from: FROM, to: TO, amount: '1000' });
    expect(outcome.status === 'advice' && outcome.advice.decision).toBe('block');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://core.noventia.app/v1/public/recipient');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('omit');
    expect(init.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(init.body)).toEqual({ from: FROM, to: TO, amount: '1000' });
  });

  it('is clear on an allow, and gives the advice on a review', async () => {
    fetchMock.mockReturnValueOnce(respond(200, answer('allow')));
    await expect(checkRecipientOutcome({ from: FROM, to: TO })).resolves.toEqual({
      status: 'clear',
    });
    fetchMock.mockReturnValueOnce(respond(200, answer('review')));
    const outcome = await checkRecipientOutcome({ from: FROM, to: TO });
    expect(outcome.status === 'advice' && outcome.advice.decision).toBe('review');
  });

  it.each([
    ['an error status', () => respond(429, { error: { code: 'rate_limited' } })],
    ['a server error', () => respond(500, { error: { code: 'upstream_failed' } })],
    ['a body that is not JSON', () => Promise.resolve(new Response('<html>', { status: 200 }))],
    ['a network failure', () => Promise.reject(new TypeError('Failed to fetch'))],
    [
      'an answer of a shape it cannot read',
      () => respond(200, { verdict: { decision: 'review', reasons: [] } }),
    ],
  ])('is unavailable on %s', async (_, reply) => {
    fetchMock.mockImplementationOnce(reply);
    await expect(checkRecipientOutcome({ from: FROM, to: TO })).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('gives up after 2.5 s and says the check is unavailable', async () => {
    expect(RECIPIENT_CHECK_TIMEOUT_MS).toBe(2500);
    vi.useFakeTimers();
    fetchMock.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('The operation was aborted.', 'AbortError'))
          );
        })
    );
    const pending = checkRecipientOutcome({ from: FROM, to: TO });
    await vi.advanceTimersByTimeAsync(RECIPIENT_CHECK_TIMEOUT_MS - 1);
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toEqual({ status: 'unavailable' });
  });
});

describe('prewarmNoventiaConnection', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv('VITE_NOVENTIA_API_KEY', 'test-key');
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('sends one OPTIONS to the check, with no key, no body and no cookies', () => {
    fetchMock.mockReturnValueOnce(Promise.resolve(new Response(null, { status: 204 })));
    prewarmNoventiaConnection();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://core.noventia.app/v1/public/recipient');
    expect(init).toEqual({ method: 'OPTIONS', credentials: 'omit' });
  });

  it('sends nothing when the check is off', () => {
    vi.stubEnv('VITE_NOVENTIA_API_KEY', '');
    prewarmNoventiaConnection();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('drops a failure: nothing throws, nothing is left unhandled', async () => {
    fetchMock.mockReturnValueOnce(Promise.reject(new TypeError('Failed to fetch')));
    expect(() => prewarmNoventiaConnection()).not.toThrow();
    fetchMock.mockImplementationOnce(() => {
      throw new TypeError('fetch is not available');
    });
    expect(() => prewarmNoventiaConnection()).not.toThrow();
    await Promise.resolve();
  });
});

describe('the links the notice opens', () => {
  it('opens a transaction, or the account it was read at, on Solana Explorer', () => {
    expect(noventiaProofUrl(TX_PROOF)).toBe(
      `https://explorer.solana.com/tx/${TX_PROOF.kind === 'solana-tx' ? TX_PROOF.signature : ''}`
    );
    expect(noventiaProofUrl({ kind: 'solana-account', address: TO, slot: 1 })).toBe(
      `https://explorer.solana.com/address/${TO}`
    );
  });

  it("opens Noventia's page about the address", () => {
    expect(noventiaAddressUrl(TO)).toBe(`https://noventia.app/a/${TO}`);
    expect(noventiaAddressUrl('a/../b')).toBe('https://noventia.app/a/a%2F..%2Fb');
  });
});
