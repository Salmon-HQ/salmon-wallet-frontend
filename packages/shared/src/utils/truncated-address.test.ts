import { describe, expect, it } from 'vitest';

// Through the package entry, as both AddressCopyRow twins import it, so the
// row's text is pinned wherever the function lives.
import { truncatedAddress } from '../index';

const ADDRESS = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';

describe('truncatedAddress, the address an AddressCopyRow shows', () => {
  it('keeps 4, 6 or 8 characters on each side, or the whole address', () => {
    expect([
      truncatedAddress(ADDRESS, 'short'),
      truncatedAddress(ADDRESS, 'medium'),
      truncatedAddress(ADDRESS, 'long'),
      truncatedAddress(ADDRESS, false),
    ]).toEqual(['7xKX...gAsU', '7xKXtg...osgAsU', '7xKXtg2C...uJosgAsU', ADDRESS]);
  });

  it('shows a short address whole, and an empty one as it came', () => {
    expect(truncatedAddress('0x1234', 'short')).toBe('0x1234');
    expect(truncatedAddress('', 'long')).toBe('');
  });
});
