/**
 * @vitest-environment jsdom
 *
 * The catalogue's contract with Home, on the DOM — the mobile twin's suite is
 * `apps/mobile/src/components/PowerupsPage/PowerupsPage.test.tsx`: two
 * sections and nothing else, an entry opens its own detail inside the same
 * sheet, and the one control there adds the Powerup to Home or takes it away.
 */
import React from 'react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, screen, fireEvent } from '@testing-library/react';

// The stack holds the leaving screen a beat; the suite reads the screen, not the beat.
vi.mock('../../motion', async () => {
  const actual = await vi.importActual<typeof import('../../motion')>('../../motion');
  return {
    ...actual,
    SlideStack: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

import { renderInMode } from '../../../test/render-in-mode';
import { PowerupsPage } from './PowerupsPage';

const entries = [
  {
    id: 'memo',
    nameKey: 'memo.catalog.name',
    descriptionKey: 'memo.catalog.description',
    tier: 'core' as const,
    iconName: 'ArrowsLeftRight' as const,
    installed: false,
    details: {
      aboutKey: 'memo.catalog.about',
      actionKeys: ['memo.catalog.actions.write'],
      disclosure: [{ key: 'powerups.disclosure.address_to', params: { host: 'Salmon' } }],
      authorKey: 'powerups.author.salmon',
      networks: ['solana-mainnet'],
    },
  },
  {
    id: 'fixture-community',
    nameKey: 'memo.catalog.name',
    descriptionKey: 'memo.catalog.description',
    tier: 'community' as const,
    iconName: 'ChartPie' as const,
    installed: false,
    details: {
      aboutKey: 'memo.catalog.about',
      actionKeys: [],
      disclosure: [{ key: 'powerups.disclosure.sends_nothing' }],
      authorKey: 'powerups.author.community',
      networks: ['solana-mainnet'],
    },
  },
];

function setup(overrides: Partial<React.ComponentProps<typeof PowerupsPage>> = {}) {
  const onInstall = vi.fn();
  const onUninstall = vi.fn();
  renderInMode(
    'dark',
    <PowerupsPage
      onBack={vi.fn()}
      entries={entries}
      onInstall={onInstall}
      onUninstall={onUninstall}
      {...overrides}
    />
  );
  return { onInstall, onUninstall };
}

afterEach(cleanup);

describe('PowerupsPage', () => {
  it('opens straight onto the detail of the Powerup it was opened on', () => {
    setup({ focusId: 'memo' });

    expect(screen.getByTestId('powerups-detail-memo')).toBeTruthy();
  });

  it('says nothing about saving while installs are saved', () => {
    setup();

    expect(screen.queryByTestId('powerups-save-failed-list')).toBeNull();
  });

  it.each([
    ['list', {}],
    ['detail', { focusId: 'memo' }],
  ])('says on the %s when an install could not be saved', (where, overrides) => {
    setup({ saveFailed: true, ...overrides });

    expect(screen.getByTestId(`powerups-save-failed-${where}`)).toBeTruthy();
  });

  it('draws Core and Community, and nothing else', () => {
    setup();

    // No filters, no search, no "installed" section: the sections ARE the
    // catalogue, and an installed Powerup stays in its own tier.
    expect(screen.queryByTestId('powerups-filters')).toBeNull();
    expect(screen.queryByTestId('powerups-search-input')).toBeNull();
    expect(screen.getByTestId('powerups-row-memo')).toBeTruthy();
    expect(screen.getByTestId('powerups-row-fixture-community')).toBeTruthy();
  });

  it('opens an entry’s detail in the same sheet and installs from it', () => {
    const { onInstall } = setup();

    fireEvent.click(screen.getByTestId('powerups-row-memo'));

    expect(screen.getByTestId('powerups-detail-memo')).toBeTruthy();
    // The list is gone: the detail took the sheet, it did not stack on it.
    expect(screen.queryByTestId('powerups-row-fixture-community')).toBeNull();
    // The facts under the row: who made it, where it acts, what it uses.
    expect(screen.getByTestId('powerups-detail-author')).toBeTruthy();
    expect(screen.getByTestId('powerups-facts-memo')).toBeTruthy();

    fireEvent.click(screen.getByTestId('powerups-detail-toggle-memo'));
    expect(onInstall).toHaveBeenCalledWith('memo');
  });

  it('the row’s own control installs in place, without opening the detail', () => {
    const { onInstall } = setup();

    fireEvent.click(screen.getByTestId('powerups-row-toggle-memo'));

    expect(onInstall).toHaveBeenCalledWith('memo');
    expect(screen.queryByTestId('powerups-detail-memo')).toBeNull();
  });

  it('offers to take an installed Powerup away instead', () => {
    const { onInstall, onUninstall } = setup({
      entries: [{ ...entries[0], installed: true }, entries[1]],
    });

    fireEvent.click(screen.getByTestId('powerups-row-memo'));
    fireEvent.click(screen.getByTestId('powerups-detail-toggle-memo'));

    expect(onUninstall).toHaveBeenCalledWith('memo');
    expect(onInstall).not.toHaveBeenCalled();
  });
});
