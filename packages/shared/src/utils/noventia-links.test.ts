/** The links the notice opens. Addresses and signatures are synthetic. */
import { describe, expect, it } from 'vitest';

import type { NoventiaProof } from '../blockchain';
import { noventiaAddressUrl, noventiaProofUrl } from './noventia-links';

const TO = '7XhWq9RtLm2Nb5Vc8Xz3Kp6Jw4Hd1Gf7Sa9QeTyUxQyA';
const TX_PROOF: NoventiaProof = {
  kind: 'solana-tx',
  signature: '5Synthetic1Signature2For3Tests4Only5NotOnChain6Anywhere7AbCdEfGhJkLmNpQrStUvWxYz', // no-secrets-ignore: synthetic, made up for this test
  slot: 300000000,
};

describe('the links the notice opens', () => {
  it('opens a transaction, or the account it was read at, on Solana Explorer', () => {
    expect(noventiaProofUrl(TX_PROOF)).toBe(
      `https://explorer.solana.com/tx/${TX_PROOF.kind === 'solana-tx' ? TX_PROOF.signature : ''}`
    );
    expect(noventiaProofUrl({ kind: 'solana-account', address: TO, slot: 1 })).toBe(
      `https://explorer.solana.com/address/${TO}`
    );
  });

  it("opens Noventia's check of the address on its site", () => {
    expect(noventiaAddressUrl(TO)).toBe(`https://noventia.app/check/recipient#recipient=${TO}`);
    expect(noventiaAddressUrl('a/../b')).toBe(
      'https://noventia.app/check/recipient#recipient=a%2F..%2Fb'
    );
  });
});
