import bs58 from 'bs58';
import {
  Keypair,
  SystemProgram,
  Transaction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import { describe, expect, it } from 'vitest';
import { toSignAllTransactionsRequest, toSignAndSendRequest, withSignature } from './mwa-wire';

// TEST-ONLY keys: no funds, never used outside tests.
const payer = Keypair.fromSeed(new Uint8Array(32).fill(1));
const salmon = Keypair.fromSeed(new Uint8Array(32).fill(2));
const recipient = Keypair.fromSeed(new Uint8Array(32).fill(3)).publicKey;
const recentBlockhash = Keypair.fromSeed(new Uint8Array(32).fill(4)).publicKey.toBase58();
const transfer = SystemProgram.transfer({
  fromPubkey: salmon.publicKey,
  toPubkey: recipient,
  lamports: 1,
});

/** v0 transaction the dApp's co-signer (payer) already signed; Salmon's slot is empty. */
function coSignedV0() {
  const message = new TransactionMessage({
    payerKey: payer.publicKey,
    recentBlockhash,
    instructions: [transfer],
  }).compileToV0Message();
  const tx = new VersionedTransaction(message);
  tx.sign([payer]);
  return tx;
}

describe('withSignature', () => {
  it("fills Salmon's slot and keeps the co-signer's signature (v0)", () => {
    const dAppTx = coSignedV0();
    const wire = dAppTx.serialize();
    const expected = coSignedV0();
    expected.sign([salmon]);
    const salmonSignature = bs58.encode(expected.signatures[1]);

    const out = withSignature(wire, salmon.publicKey.toBase58(), salmonSignature);

    expect(Buffer.from(out).equals(Buffer.from(expected.serialize()))).toBe(true);
  });

  it("fills Salmon's slot in a legacy transaction", () => {
    const tx = new Transaction({ feePayer: payer.publicKey, recentBlockhash }).add(transfer);
    tx.partialSign(payer);
    const wire = tx.serialize({ requireAllSignatures: false });
    tx.partialSign(salmon);

    const signature = bs58.encode(tx.signatures[1].signature!);
    const out = withSignature(wire, salmon.publicKey.toBase58(), signature);

    expect(Buffer.from(out).equals(tx.serialize())).toBe(true);
  });

  it('refuses a signer the transaction does not require', () => {
    const wire = coSignedV0().serialize();
    const stranger = Keypair.fromSeed(new Uint8Array(32).fill(9)).publicKey.toBase58();

    expect(() => withSignature(wire, stranger, bs58.encode(new Uint8Array(64)))).toThrow(
      /not a required signer/
    );
  });
});

describe('request builders', () => {
  it('turns wire transactions into the signAllTransactions request the approval path signs', () => {
    const tx = coSignedV0();

    const request = toSignAllTransactionsRequest('r1', [tx.serialize()]);

    expect(request).toEqual({
      id: 'r1',
      method: 'signAllTransactions',
      params: { messages: [bs58.encode(tx.message.serialize())] },
    });
  });

  it('carries the full transaction for sign-and-send so co-signer signatures survive', () => {
    const tx = coSignedV0();

    const request = toSignAndSendRequest('r2', tx.serialize(), { skipPreflight: true });

    expect(request).toEqual({
      id: 'r2',
      method: 'signAndSendTransaction',
      params: {
        message: bs58.encode(tx.message.serialize()),
        transaction: bs58.encode(tx.serialize()),
        options: { skipPreflight: true, preflightCommitment: undefined },
      },
    });
  });

  it('refuses bytes that are not a transaction', () => {
    expect(() => toSignAllTransactionsRequest('r3', [new Uint8Array([1, 2, 3])])).toThrow(
      /not a valid transaction/
    );
  });
});

describe('commitment', () => {
  it('carries the dApp commitment as the preflight commitment the send path honours', () => {
    const request = toSignAndSendRequest('r', coSignedV0().serialize(), {
      commitment: 'confirmed',
    });
    expect(request.params?.options).toEqual({
      commitment: 'confirmed',
      preflightCommitment: 'confirmed',
    });
  });
});
