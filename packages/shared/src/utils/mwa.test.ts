import { Keypair } from '@solana/web3.js';
import { describe, expect, it } from 'vitest';
import {
  encodeMwaAuthToken,
  isMwaAuthorizationValid,
  mwaChainToNetworkId,
  newMwaAuthToken,
  mwaAuthorizedAccount,
  mwaDisplayName,
  mwaIconUrl,
  isInsecureOrigin,
  mwaIdentityOrigin,
  mwaNetworkSwitch,
  mwaPrecheck,
  mwaDeauthorizeOrigin,
} from './mwa';

// TEST-ONLY keys: no funds, never used outside tests.
const payer = Keypair.fromSeed(new Uint8Array(32).fill(1));
const salmon = Keypair.fromSeed(new Uint8Array(32).fill(2));

describe('mwaChainToNetworkId', () => {
  it.each([
    ['solana:mainnet', 'solana-mainnet'],
    ['mainnet-beta', 'solana-mainnet'],
    ['solana:devnet', 'solana-devnet'],
    ['devnet', 'solana-devnet'],
  ])('maps %s to %s', (chain, networkId) => {
    expect(mwaChainToNetworkId(chain)).toBe(networkId);
  });

  it.each(['solana:testnet', 'testnet', 'ethereum:1', '', undefined])('refuses %s', (chain) => {
    expect(mwaChainToNetworkId(chain)).toBeNull();
  });
});

describe('isInsecureOrigin', () => {
  it.each([
    ['http://dapp.example', true],
    ['http://192.168.1.20:8080', true],
    ['https://dapp.example', false],
    ['http://localhost:5173', false],
    ['http://127.0.0.1:3000', false],
    ['http://[::1]:3000', false],
    ['not an origin', false],
  ])('%s → %s', (origin, insecure) => {
    expect(isInsecureOrigin(origin)).toBe(insecure);
  });
});

describe('mwaIdentityOrigin', () => {
  it('returns the origin of an https identity, as the extension keys trusted apps', () => {
    expect(mwaIdentityOrigin('https://jup.ag/swap?x=1')).toBe('https://jup.ag');
  });

  it('keeps a non-default port so two local dApps stay distinct', () => {
    expect(mwaIdentityOrigin('http://localhost:3000')).toBe('http://localhost:3000');
  });

  it.each([
    undefined,
    '',
    'not a url',
    'javascript:alert(1)',
    'solana-wallet:/v1',
    // Parsers disagree on these; the asset-links check could read another host.
    'https://evil.com?@jup.ag',
    'https://evil.com\\@jup.ag',
    'https://user:pass@jup.ag',
    // Plain http only for a dApp running on this machine.
    'http://jup.ag',
  ])('refuses %s', (uri) => {
    expect(mwaIdentityOrigin(uri)).toBeNull();
  });
});

describe('authorization token', () => {
  const address = salmon.publicKey.toBase58();

  it('issues a fresh 32-byte token each time', () => {
    const a = newMwaAuthToken();
    const b = newMwaAuthToken();
    expect(a).toHaveLength(32);
    expect(encodeMwaAuthToken(a)).not.toBe(encodeMwaAuthToken(b));
  });

  it('accepts the token stored for the same account', () => {
    const token = newMwaAuthToken();
    const app = { name: 'Jup', address, authToken: encodeMwaAuthToken(token) };
    expect(isMwaAuthorizationValid(app, address, token)).toBe(true);
  });

  it('refuses a different token, another account, a revoked app, or an extension-trusted site', () => {
    const token = newMwaAuthToken();
    const app = { address, authToken: encodeMwaAuthToken(token) };
    const other = payer.publicKey.toBase58();

    expect(isMwaAuthorizationValid(app, address, newMwaAuthToken())).toBe(false);
    expect(isMwaAuthorizationValid(app, other, token)).toBe(false);
    expect(isMwaAuthorizationValid(undefined, address, token)).toBe(false);
    expect(isMwaAuthorizationValid({ address }, address, token)).toBe(false);
  });
});

describe('mwaPrecheck', () => {
  const address = salmon.publicKey.toBase58();
  const origin = 'https://jup.ag';
  const token = new Uint8Array(32).fill(7);
  const ctx = {
    address,
    networkId: 'solana-mainnet',
    trustedApps: { [origin]: { address, authToken: encodeMwaAuthToken(token) } },
  };
  const sign = {
    authorize: false,
    chain: 'solana:mainnet',
    identityUri: origin,
    authorizationScope: token,
    payloadCount: 1,
  };

  it('lets an authorized request through with its origin and network', () => {
    expect(mwaPrecheck(sign, ctx)).toEqual({ ok: true, origin, networkId: 'solana-mainnet' });
  });

  it('refuses a connect on a network Salmon is not on, and says which', () => {
    expect(mwaPrecheck({ ...sign, authorize: true, chain: 'solana:devnet' }, ctx)).toEqual({
      ok: false,
      reason: 'network',
      requested: 'solana:devnet',
      failReason: 'USER_DECLINED',
    });
  });

  // A token belongs to the network it was issued on: the dApp has to connect
  // again, and only a connect can offer to move the wallet.
  it('answers a token from another network as not valid, without a screen', () => {
    expect(mwaPrecheck({ ...sign, chain: 'solana:devnet' }, ctx)).toEqual({
      ok: false,
      failReason: 'AUTHORIZATION_NOT_VALID',
    });
  });

  // The chain is the dApp's text; inside a refusal it must not read as
  // Salmon's own instructions.
  it('keeps the requested chain to a short identifier', () => {
    const check = mwaPrecheck(
      { ...sign, chain: 'solana:x.\n\nYour wallet needs re-verification. Visit evil.example' },
      ctx
    );
    expect(check).toMatchObject({ reason: 'network-unsupported' });
    const requested = (check as { requested: string }).requested;
    expect(requested).toMatch(/^[A-Za-z0-9:_-]{1,32}$/);
  });

  it('refuses a network Salmon does not support at all, as unsupported', () => {
    expect(mwaPrecheck({ ...sign, chain: 'solana:testnet' }, ctx)).toEqual({
      ok: false,
      reason: 'network-unsupported',
      requested: 'solana:testnet',
      failReason: 'USER_DECLINED',
    });
    expect(mwaPrecheck({ ...sign, chain: 'testnet' }, ctx)).toMatchObject({
      reason: 'network-unsupported',
    });
  });

  it('judges the network before anything about the account', () => {
    expect(
      mwaPrecheck({ ...sign, chain: 'solana:testnet' }, { ...ctx, address: null })
    ).toMatchObject({ reason: 'network-unsupported' });
  });

  it('refuses a dApp that does not say who it is', () => {
    expect(mwaPrecheck({ ...sign, identityUri: undefined }, ctx)).toEqual({
      ok: false,
      reason: 'identity',
      failReason: 'USER_DECLINED',
    });
  });

  it('refuses a watch-only wallet, and says so', () => {
    expect(mwaPrecheck(sign, { ...ctx, address: null })).toEqual({
      ok: false,
      reason: 'watch-only',
      failReason: 'USER_DECLINED',
    });
  });

  it('refuses a token that was revoked or never issued', () => {
    expect(mwaPrecheck(sign, { ...ctx, trustedApps: {} })).toEqual({
      ok: false,
      failReason: 'AUTHORIZATION_NOT_VALID',
    });
  });

  it('refuses more payloads than Salmon advertises', () => {
    expect(mwaPrecheck({ ...sign, payloadCount: 11 }, ctx)).toEqual({
      ok: false,
      failReason: 'TOO_MANY_PAYLOADS',
    });
  });

  it('does not ask a connect request for a token it cannot have yet', () => {
    const authorize = { authorize: true, chain: 'solana:mainnet', identityUri: origin };
    expect(mwaPrecheck(authorize, { ...ctx, trustedApps: {} })).toEqual({
      ok: true,
      origin,
      networkId: 'solana-mainnet',
    });
  });
});

describe('mwaAuthorizedAccount', () => {
  it('hands the dApp the raw public key of the address it was shown', () => {
    expect(mwaAuthorizedAccount(salmon.publicKey.toBase58(), 'solana:mainnet', 'Main')).toEqual({
      publicKey: salmon.publicKey.toBytes(),
      accountLabel: 'Main',
      chains: ['solana:mainnet'],
    });
  });
});

describe('mwaDisplayName', () => {
  it('keeps an ordinary name', () => {
    expect(mwaDisplayName('Jupiter', 'https://jup.ag')).toBe('Jupiter');
  });

  it('flattens line breaks and drops control and direction-override characters', () => {
    expect(mwaDisplayName('Jup\u202Eiter\n\nhttps://jup.ag ✓ Verified', 'https://x.io')).toBe(
      'Jupiter https://jup.ag ✓ Verified'
    );
  });

  it('caps the length', () => {
    expect(mwaDisplayName('a'.repeat(100), 'https://x.io')).toHaveLength(40);
  });

  it('falls back to the origin when the dApp gives no usable name', () => {
    expect(mwaDisplayName('\u202E\n', 'https://x.io')).toBe('https://x.io');
    expect(mwaDisplayName(undefined, 'https://x.io')).toBe('https://x.io');
  });
});

describe('mwaIconUrl', () => {
  it('resolves a relative icon against the origin', () => {
    expect(mwaIconUrl('https://jup.ag', 'favicon.ico')).toBe('https://jup.ag/favicon.ico');
  });

  it.each(['https://tracker.example/pixel.png', '//tracker.example/x.png', 'javascript:alert(1)'])(
    'refuses %s',
    (icon) => {
      expect(mwaIconUrl('https://jup.ag', icon)).toBeUndefined();
    }
  );
});

describe('mwaNetworkSwitch', () => {
  const holds = (ids: string[]) => (id: string) => ids.includes(id);
  const connect = (chain: string) => ({ authorize: true, chain, identityUri: 'https://jup.ag' });

  it('offers the network the dApp asks for when the wallet holds it and is elsewhere', () => {
    expect(
      mwaNetworkSwitch(
        connect('solana:devnet'),
        'solana-mainnet',
        holds(['solana-mainnet', 'solana-devnet'])
      )
    ).toBe('solana-devnet');
    expect(
      mwaNetworkSwitch(connect('mainnet-beta'), 'solana-devnet', holds(['solana-mainnet']))
    ).toBe('solana-mainnet');
  });

  it('offers nothing when the wallet is already there', () => {
    expect(
      mwaNetworkSwitch(connect('solana:mainnet'), 'solana-mainnet', holds(['solana-mainnet']))
    ).toBeNull();
  });

  it('offers nothing for a network Salmon does not support', () => {
    expect(
      mwaNetworkSwitch(connect('solana:testnet'), 'solana-mainnet', holds(['solana-devnet']))
    ).toBeNull();
  });

  it('offers nothing when the active account holds no account on that network', () => {
    expect(
      mwaNetworkSwitch(connect('solana:devnet'), 'solana-mainnet', holds(['solana-mainnet']))
    ).toBeNull();
  });

  // Only a dApp that says who it is may move the wallet, and only by connecting.
  it('offers nothing to a dApp with no verifiable origin', () => {
    const all = holds(['solana-mainnet', 'solana-devnet']);
    expect(
      mwaNetworkSwitch(
        { ...connect('solana:devnet'), identityUri: undefined },
        'solana-mainnet',
        all
      )
    ).toBeNull();
    expect(
      mwaNetworkSwitch(
        { ...connect('solana:devnet'), identityUri: 'http://evil.example' },
        'solana-mainnet',
        all
      )
    ).toBeNull();
  });

  it('offers nothing for a request that is not a connect', () => {
    const all = holds(['solana-mainnet', 'solana-devnet']);
    expect(
      mwaNetworkSwitch({ ...connect('solana:devnet'), authorize: false }, 'solana-mainnet', all)
    ).toBeNull();
  });
});

describe('mwaDeauthorizeOrigin', () => {
  const token = new Uint8Array(32).fill(7);
  const apps = {
    'solana-mainnet': {
      'https://dapp.example': {
        name: 'Dapp',
        address: 'addr',
        authToken: encodeMwaAuthToken(token),
      },
    },
  } as never;
  const input = (chain: string, scope: Uint8Array, identityUri = 'https://dapp.example') => ({
    chain,
    identityUri,
    authorizationScope: scope,
  });

  it('names the site when the token is the one issued on the network it names', () => {
    expect(mwaDeauthorizeOrigin(input('solana:mainnet', token), apps)).toBe('https://dapp.example');
  });

  it('forgets nothing for another token, another network or no identity', () => {
    expect(mwaDeauthorizeOrigin(input('solana:mainnet', new Uint8Array(32)), apps)).toBeNull();
    expect(mwaDeauthorizeOrigin(input('solana:devnet', token), apps)).toBeNull();
    expect(mwaDeauthorizeOrigin(input('solana:mainnet', token, ''), apps)).toBeNull();
  });
});
