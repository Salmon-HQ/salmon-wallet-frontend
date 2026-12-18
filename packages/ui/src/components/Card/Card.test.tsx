/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { createSemantic } from '@salmon/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { asRenderedColor, renderInMode } from '../../../test/render-in-mode';
import { Card } from './Card';

afterEach(cleanup);

describe('Card', () => {
  it('draws the dark ground from the active tokens', () => {
    renderInMode('dark', <Card testID="card">content</Card>);

    const card = screen.getByTestId('card');
    expect(card.tagName).toBe('DIV');
    expect(card.style.backgroundColor).toBe(
      asRenderedColor(createSemantic('dark').surface.membraneThin)
    );
  });

  it('takes the light ground when the mode is light', () => {
    const light = createSemantic('light').surface.membraneThin;
    expect(light).not.toBe(createSemantic('dark').surface.membraneThin);

    renderInMode('light', <Card testID="card">content</Card>);
    expect(screen.getByTestId('card').style.backgroundColor).toBe(asRenderedColor(light));
  });

  it('stacks its children when given a gap, as the mobile View does', () => {
    renderInMode(
      'dark',
      <Card testID="card" gap={12}>
        <span>a</span>
        <span>b</span>
      </Card>
    );

    const card = screen.getByTestId('card');
    expect(card.style.display).toBe('flex');
    expect(card.style.flexDirection).toBe('column');
  });

  it('never shrinks below its content inside a flex column', () => {
    // `overflow: hidden` zeroes a flex item's automatic minimum height, so
    // without `flex-shrink: 0` a scroll list shorter than its rows squeezed
    // every Activity card to ~30px under 49px of content.
    renderInMode(
      'dark',
      <Card testID="card" onPress={() => {}}>
        content
      </Card>
    );

    const card = screen.getByTestId('card');
    expect(card.style.overflow).toBe('hidden');
    expect(card.style.flexShrink).toBe('0');
  });

  it('becomes a button and fires when pressed', () => {
    const onPress = vi.fn();
    renderInMode(
      'dark',
      <Card testID="card" onPress={onPress} accessibilityLabel="Open">
        content
      </Card>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('dims while pressed and returns on release', () => {
    renderInMode('dark', <Card testID="card" onPress={() => {}} />);
    const card = screen.getByTestId('card');

    expect(card.style.opacity).toBe('1');
    fireEvent.pointerDown(card);
    expect(card.style.opacity).toBe('0.7');
    fireEvent.pointerUp(card);
    expect(card.style.opacity).toBe('1');
  });

  it('announces as a link when the press opens a URL', () => {
    renderInMode(
      'dark',
      <Card onPress={() => {}} accessibilityRole="link" accessibilityLabel="Explorer" />
    );
    expect(screen.getByRole('link', { name: 'Explorer' })).toBeTruthy();
  });

  it('draws nothing of its own in the clear tone, for content that only needs the layout', () => {
    renderInMode(
      'dark',
      <Card testID="clear" tone="clear" padding="none">
        content
      </Card>
    );

    const card = screen.getByTestId('clear');
    expect(card.style.backgroundColor).toBe('transparent');
    expect(card.style.padding).toBe('0px');
  });

  it('lights the featured tone with a salmon glow from its top-right corner', () => {
    renderInMode(
      'dark',
      <>
        <Card testID="featured" tone="featured">
          a
        </Card>
        <Card testID="plain">b</Card>
      </>
    );

    expect(screen.getByTestId('featured').style.backgroundImage).toContain('radial-gradient');
    expect(screen.getByTestId('plain').style.backgroundImage).toBe('');
  });
});
