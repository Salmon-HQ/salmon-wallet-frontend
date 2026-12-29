import { describe, expect, it, vi } from 'vitest';
import type { KitBlock } from '../../types/ui/block-list';
import { skrBlocks, type SkrScreenInput } from './skr-blocks';
import type { SkrView } from './skr-view';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}:${JSON.stringify(options)}` : key;

const view: SkrView = {
  empty: false,
  apy: '15.10%',
  staked: { value: '46,045.71', caption: '≈ $746.86' },
  earned: { value: '+6,045.71', caption: '≈ $98.06' },
  available: { value: '0.00', caption: '≈ $0.00' },
  unstaking: null,
  guardians: [
    { key: 'DPJ5', name: 'Solana Mobile Guardian', commission: '0% commission', active: true },
  ],
  perDay: { value: '≈ +19.05', caption: '≈ $0.31' },
  days: 260,
  earnedTotal: '+6,045.71 SKR',
  history: [{ key: 'h-1', date: '2026-10-08', value: '+41.00 SKR', caption: '$0.67' }],
  totalStaked: 5_026_970_696.86,
  payout: { every: 2, countdown: 'in 1d 4h', progress: 0.4, last: '+41.00 SKR' },
  bars: { values: [41.09, 41], average: '$0.67' },
  historySince: '2026-10-06',
  historyAvailable: true,
  priceAvailable: true,
};
const chart = {
  data: [{ timestamp: 1, price: 0.016 }],
  selectedPeriod: '1M' as const,
  onPeriodChange: vi.fn(),
  loading: false,
  error: false,
};
const input = (over: Partial<SkrScreenInput> = {}): SkrScreenInput => ({
  state: 'ready',
  view,
  market: {
    logo: 'https://img/skr.png',
    price: '$0.01622',
    change: { label: '−4.20% · 1M', tone: 'negative' },
    totalSupply: 10_644_670_846,
    circulatingSupply: 7_144_670_823,
  },
  chart,
  refresh: vi.fn(),
  ...over,
});
const find = (blocks: readonly KitBlock[], key: string): KitBlock | undefined => {
  for (const block of blocks) {
    if (block.key === key) return block;
    if (block.kind === 'card') {
      const inner = find(block.blocks, key);
      if (inner) return inner;
    }
  }
  return undefined;
};

describe('skrBlocks', () => {
  it('is the header, the stake card, daily, rewards, then About SKR', () => {
    expect(skrBlocks(input(), t).map((b) => b.key)).toEqual([
      'header',
      'stake',
      'daily-title',
      'daily',
      'rewards-title',
      'rewards-chart',
      'h-1',
      'about-title',
      'price',
      'chart',
      'supply',
    ]);
  });

  it('opens the stake card on the staked amount, large, then earned and available', () => {
    const blocks = skrBlocks(input(), t);

    expect(find(blocks, 'staked')).toMatchObject({
      kind: 'stats',
      props: { items: [{ value: '46,045.71', unit: 'SKR', size: 'hero', caption: '≈ $746.86' }] },
    });
    expect(find(blocks, 'split')).toMatchObject({
      props: {
        items: [
          { key: 'earned', value: '+6,045.71', tone: 'positive' },
          { key: 'available', value: '0.00' },
        ],
      },
    });
  });

  it('lights the stake card as the one card the tab is about', () => {
    expect(find(skrBlocks(input(), t), 'stake')).toMatchObject({
      kind: 'card',
      props: { tone: 'featured' },
    });
  });

  it('shows each guardian sunk into the card, with its status as a pill', () => {
    expect(find(skrBlocks(input(), t), 'guardian-DPJ5')).toMatchObject({
      kind: 'row',
      props: {
        tone: 'ink',
        title: 'Solana Mobile Guardian',
        subtitle: '0% commission',
        pill: { tone: 'success', dot: true, label: 'skr.guardian.active' },
      },
    });
  });

  it('puts the rate on the header as a pill, and leaves it off when unknown', () => {
    expect(find(skrBlocks(input(), t), 'header')).toMatchObject({
      props: { pill: { label: 'skr.apy:{"value":"15.10%"}', tone: 'accent', icon: 'Percent' } },
    });
    const noRate = skrBlocks(input({ view: { ...view, apy: null, perDay: null } }), t);
    expect(find(noRate, 'header')).not.toHaveProperty('props.pill');
  });

  it('drops the daily section when neither the estimate, the days nor the schedule are known', () => {
    const keys = skrBlocks(
      input({ view: { ...view, perDay: null, days: null, payout: null } }),
      t
    ).map((b) => b.key);
    expect(keys).not.toContain('daily');
    expect(keys).not.toContain('daily-title');
  });

  it('heads the tab with the token itself, not a card', () => {
    expect(find(skrBlocks(input(), t), 'header')).toMatchObject({
      props: { tone: 'clear', padding: 'none', subtitle: 'skr.header.subtitle' },
    });
  });

  it('shows the price large, its change beside it, then the chart as the token screen draws it', () => {
    const blocks = skrBlocks(input(), t);

    expect(blocks.find((b) => b.key === 'price')).toMatchObject({
      kind: 'stats',
      props: {
        items: [
          { value: '$0.01622', size: 'hero', pill: { label: '−4.20% · 1M', tone: 'negative' } },
        ],
      },
    });
    expect(blocks.find((b) => b.key === 'chart')).toMatchObject({ kind: 'chart' });
  });

  it("closes the supply card with the program's staked ratio: the figure, its share, the bar", () => {
    const supply = find(skrBlocks(input(), t), 'supply');
    expect(supply).toMatchObject({ kind: 'card' });
    expect((supply as Extract<KitBlock, { kind: 'card' }>).blocks.map((b) => b.key)).toEqual([
      'supply-figures',
      'supply-divider',
      'network-staked',
      'staked-share',
    ]);
    expect(find(skrBlocks(input(), t), 'network-staked')).toMatchObject({
      props: {
        items: [
          {
            label: 'skr.about.staked',
            value: '5.03B',
            unit: 'SKR',
            note: { text: 'skr.about.ofCirculating:{"value":"70.36%"}', tone: 'accent' },
          },
        ],
      },
    });
    expect(find(skrBlocks(input(), t), 'staked-share')).toMatchObject({
      kind: 'progress',
      props: { value: 5_026_970_696.86 / 7_144_670_823 },
    });
  });

  it('keeps the supply card without the staked figures from an older backend', () => {
    const blocks = skrBlocks(input({ view: { ...view, totalStaked: null } }), t);
    expect(find(blocks, 'supply')).toBeDefined();
    expect(find(blocks, 'staked-share')).toBeUndefined();
  });

  it('adds the unstaking amount and its date to the stake card', () => {
    const blocks = skrBlocks(
      input({ view: { ...view, unstaking: { value: '5.00', withdrawable: '2026-10-10' } } }),
      t
    );
    expect(find(blocks, 'unstaking')).toMatchObject({
      props: { items: [{ value: '5.00' }, { value: '2026-10-10' }] },
    });
  });

  it('explains an empty history in its place, with the day it counts from', () => {
    const blocks = skrBlocks(input({ view: { ...view, history: [], bars: null } }), t);
    expect(find(blocks, 'history-empty')).toMatchObject({
      kind: 'state',
      props: { title: 'skr.history.empty:{"date":"2026-10-06"}' },
    });
    expect(find(blocks, 'rewards-chart')).toBeUndefined();
  });

  it('says the rewards could not be loaded, with a retry, instead of calling them empty', () => {
    const refresh = vi.fn();
    const blocks = skrBlocks(
      input({ refresh, view: { ...view, history: [], bars: null, historyAvailable: false } }),
      t
    );
    expect(find(blocks, 'history-empty')).toBeUndefined();
    const failed = find(blocks, 'history-unavailable');
    expect(failed).toMatchObject({
      kind: 'state',
      props: { tone: 'error', title: 'skr.history.unavailable', retryLabel: 'actions.retry' },
    });
    (failed as { props: { onRetry: () => void } }).props.onRetry();
    expect(refresh).toHaveBeenCalled();
  });

  it('says the price is unavailable under the stake when there is none', () => {
    const staked = { value: '46,045.71' };
    const blocks = skrBlocks(input({ view: { ...view, staked, priceAvailable: false } }), t);
    expect(find(blocks, 'staked')).toMatchObject({
      props: { items: [{ caption: 'skr.price.unavailable' }] },
    });
  });

  it('says the position may be out of date when the last refresh failed', () => {
    expect(find(skrBlocks(input(), t), 'header')).toMatchObject({
      props: { subtitle: 'skr.header.subtitle' },
    });
    expect(find(skrBlocks(input({ stale: true }), t), 'header')).toMatchObject({
      props: { subtitle: 'skr.header.stale' },
    });
  });

  it('adds the payout cadence to the daily figures, then the countdown to the next payout', () => {
    const blocks = skrBlocks(input(), t);

    expect(find(blocks, 'daily-stats')).toMatchObject({
      props: { items: [{ key: 'per-day' }, { key: 'days' }, { key: 'every', value: '2' }] },
    });
    const daily = find(blocks, 'daily') as Extract<KitBlock, { kind: 'card' }>;
    expect(daily.blocks.map((b) => b.key)).toEqual([
      'daily-stats',
      'daily-divider',
      'next-payout',
      'payout-progress',
    ]);
    expect(find(blocks, 'next-payout')).toMatchObject({
      kind: 'row',
      props: { title: 'skr.payout.next', value: { value: 'in 1d 4h' } },
    });
    expect(find(blocks, 'payout-progress')).toMatchObject({
      kind: 'progress',
      props: { value: 0.4, startLabel: 'skr.payout.last:{"value":"+41.00 SKR"}' },
    });
  });

  it('charts the last payouts with their average above the reward rows', () => {
    const blocks = skrBlocks(input(), t);

    expect(find(blocks, 'rewards-chart-label')).toMatchObject({
      kind: 'label',
      props: {
        variant: 'caps',
        children: 'skr.rewards.lastPayouts:{"count":2}',
        trailing: 'skr.rewards.average:{"value":"$0.67"}',
      },
    });
    expect(find(blocks, 'rewards-bars')).toMatchObject({
      kind: 'bars',
      props: { values: [41.09, 41] },
    });
  });

  it('shows the five newest rewards, and all of them once asked', () => {
    const history = Array.from({ length: 7 }, (_, i) => ({
      key: `h-${i}`,
      date: `d${i}`,
      value: '+1.00 SKR',
    }));
    const expand = vi.fn();
    const few = skrBlocks(input({ view: { ...view, history }, expandRewards: expand }), t);

    expect(few.filter((b) => b.key.startsWith('h-'))).toHaveLength(5);
    const button = find(few, 'rewards-all') as Extract<KitBlock, { kind: 'button' }>;
    expect(button.props.children).toBe('skr.rewards.seeAll');
    button.props.onPress();
    expect(expand).toHaveBeenCalled();

    const all = skrBlocks(input({ view: { ...view, history }, rewardsExpanded: true }), t);
    expect(all.filter((b) => b.key.startsWith('h-'))).toHaveLength(7);
    expect(find(all, 'rewards-all')).toBeUndefined();
  });

  it("draws the token screen's own chart for the price", () => {
    expect(find(skrBlocks(input(), t), 'chart')).toEqual({
      kind: 'chart',
      key: 'chart',
      props: chart,
    });
  });

  it('has the loading, error and empty states', () => {
    expect(skrBlocks(input({ state: 'loading' }), t)[0]!.kind).toBe('skeleton');
    expect(skrBlocks(input({ state: 'error' }), t)[0]).toMatchObject({
      props: { tone: 'error', testID: 'skr-error', retryLabel: 'actions.retry' },
    });
    expect(skrBlocks(input({ state: 'empty' }), t)[0]).toMatchObject({
      props: { tone: 'empty', title: 'skr.empty.title', body: 'skr.empty.body' },
    });
  });
});
