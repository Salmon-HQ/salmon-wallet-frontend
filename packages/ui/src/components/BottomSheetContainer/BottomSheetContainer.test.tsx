/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createSemantic, ThemeProvider, useParentSheetHeight } from '@salmon/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { asRenderedColor, renderInMode } from '../../../test/render-in-mode';
import { BottomSheetContainer } from './BottomSheetContainer';
import { SheetTitle } from './SheetTitle';

function stubMatchMedia(reduceMotion: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') && reduceMotion,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('BottomSheetContainer', () => {
  it('renders content and the dark backdrop token when visible', () => {
    stubMatchMedia(false);
    renderInMode(
      'dark',
      <BottomSheetContainer visible onClose={vi.fn()} testID="sheet">
        <div>sheet body</div>
      </BottomSheetContainer>
    );

    expect(screen.getByTestId('sheet').tagName).toBe('DIALOG');
    expect(screen.getByText('sheet body')).toBeTruthy();
  });

  it('tells the sheets it opens what height it is drawn at', () => {
    const Probe = () => {
      const height = useParentSheetHeight();
      return <span data-testid="probe">{height === null ? 'none' : String(height)}</span>;
    };
    expect(renderInMode('dark', <Probe />).getByTestId('probe').textContent).toBe('none');
    cleanup();
    renderInMode(
      'dark',
      <BottomSheetContainer visible onClose={() => {}} height={420}>
        <Probe />
      </BottomSheetContainer>
    );
    expect(screen.getByTestId('probe').textContent).toBe('420');
  });

  it('is named by its title and described by what the caller points at', () => {
    stubMatchMedia(false);
    renderInMode(
      'dark',
      <BottomSheetContainer
        visible
        onClose={vi.fn()}
        testID="sheet"
        title={<SheetTitle subtitle="A hint">Hide Bitcoin?</SheetTitle>}
        describedBy="message"
      >
        <p id="message">Your Bitcoin stays.</p>
      </BottomSheetContainer>
    );

    const dialog = screen.getByRole('dialog', { name: 'Hide Bitcoin?' });
    expect(dialog.getAttribute('aria-describedby')).toBe('message');
  });

  it('carries no dangling label when it has no title', () => {
    stubMatchMedia(false);
    renderInMode(
      'dark',
      <BottomSheetContainer visible onClose={vi.fn()} testID="sheet">
        <div>sheet body</div>
      </BottomSheetContainer>
    );

    expect(screen.getByTestId('sheet').hasAttribute('aria-labelledby')).toBe(false);
    expect(screen.getByTestId('sheet').hasAttribute('aria-describedby')).toBe(false);
  });

  it('renders nothing when not visible', () => {
    stubMatchMedia(false);
    renderInMode(
      'dark',
      <BottomSheetContainer visible={false} onClose={vi.fn()} testID="sheet">
        <div>sheet body</div>
      </BottomSheetContainer>
    );

    expect(screen.queryByTestId('sheet')).toBeNull();
  });

  it('draws the drag handle from the mode-correct token, both modes', () => {
    stubMatchMedia(false);
    const dark = createSemantic('dark').sheet.handle;
    const light = createSemantic('light').sheet.handle;
    expect(dark).not.toBe(light);

    const { unmount } = renderInMode(
      'dark',
      <BottomSheetContainer visible onClose={vi.fn()}>
        <div>content</div>
      </BottomSheetContainer>
    );
    const handleDark = document.querySelector('[style*="border-radius: 9999px"]');
    expect(handleDark?.getAttribute('style')).toContain(asRenderedColor(dark));
    unmount();

    renderInMode(
      'light',
      <BottomSheetContainer visible onClose={vi.fn()}>
        <div>content</div>
      </BottomSheetContainer>
    );
    const handleLight = document.querySelector('[style*="border-radius: 9999px"]');
    expect(handleLight?.getAttribute('style')).toContain(asRenderedColor(light));
  });

  it('requests close on a backdrop click', () => {
    stubMatchMedia(false);
    const onClose = vi.fn();
    renderInMode(
      'dark',
      <BottomSheetContainer visible onClose={onClose} testID="sheet">
        <div>content</div>
      </BottomSheetContainer>
    );

    const dialog = screen.getByTestId('sheet');
    const backdrop = dialog.firstElementChild as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open on a backdrop click when not dismissible', () => {
    stubMatchMedia(false);
    const onClose = vi.fn();
    renderInMode(
      'dark',
      <BottomSheetContainer visible onClose={onClose} dismissible={false} testID="sheet">
        <div>content</div>
      </BottomSheetContainer>
    );

    const dialog = screen.getByTestId('sheet');
    const backdrop = dialog.firstElementChild as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('requests close on the platform Escape signal, and is swallowed when not dismissible', () => {
    stubMatchMedia(false);
    const onClose = vi.fn();
    renderInMode(
      'dark',
      <BottomSheetContainer visible onClose={onClose} dismissible={false} testID="sheet">
        <div>content</div>
      </BottomSheetContainer>
    );

    const dialog = screen.getByTestId('sheet');
    const cancelled = fireEvent(dialog, new Event('cancel', { cancelable: true }));
    // Always prevented, so the dialog never self-closes ahead of the exit animation.
    expect(cancelled).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('rises from the closed position: 100% on the first paint, 0 one frame later', async () => {
    stubMatchMedia(false);
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    render(
      <ThemeProvider systemScheme="dark">
        <BottomSheetContainer visible onClose={vi.fn()} testID="sheet">
          <div>content</div>
        </BottomSheetContainer>
      </ThemeProvider>
    );
    const sheet = screen.getByTestId('sheet').querySelector('div + div') as HTMLElement;
    // The closed position is what the browser paints first — and it is forced
    // into the style tree before the open transform is scheduled.
    expect(sheet.style.transform).toBe('translateY(100%)');
    expect(rect).toHaveBeenCalled();

    await waitFor(() => expect(sheet.style.transform).toBe('translateY(0)'));
    expect(sheet.style.transition).toContain('transform');
    rect.mockRestore();
  });

  it('rises the same way when it was already mounted closed — the path every sheet takes', async () => {
    // The case above mounts with `visible` already true, which only the very
    // first sheet of a session does. Every real sheet is mounted closed by the
    // screen that owns it and flipped open later, and that path runs the effect
    // twice — once before the dialog exists. The rise has to survive that.
    stubMatchMedia(false);
    const Host = ({ open }: { open: boolean }) => (
      <ThemeProvider systemScheme="dark">
        <BottomSheetContainer visible={open} onClose={vi.fn()} testID="sheet">
          <div>content</div>
        </BottomSheetContainer>
      </ThemeProvider>
    );
    const { rerender } = render(<Host open={false} />);
    expect(screen.queryByTestId('sheet')).toBeNull();

    rerender(<Host open />);
    const sheet = screen.getByTestId('sheet').querySelector('div + div') as HTMLElement;
    expect(sheet.style.transform).toBe('translateY(100%)');

    await waitFor(() => expect(sheet.style.transform).toBe('translateY(0)'));
    expect(sheet.style.transition).toContain('transform');
  });

  it('fires onClosed once the exit has actually left, under reduced motion', async () => {
    stubMatchMedia(true);
    const onClosed = vi.fn();
    const sheet = (visible: boolean) => (
      <ThemeProvider systemScheme="dark">
        <BottomSheetContainer
          visible={visible}
          onClose={vi.fn()}
          onClosed={onClosed}
          testID="sheet"
        >
          <div>content</div>
        </BottomSheetContainer>
      </ThemeProvider>
    );
    const { rerender } = render(sheet(true));

    rerender(sheet(false));

    await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('sheet')).toBeNull();
  });
});

describe('BottomSheetContainer parent and child', () => {
  function Pair({
    childOpen,
    onParentClose = vi.fn(),
    onChildClose = vi.fn(),
  }: {
    childOpen: boolean;
    onParentClose?: () => void;
    onChildClose?: () => void;
  }) {
    return (
      <ThemeProvider systemScheme="dark">
        <BottomSheetContainer visible onClose={onParentClose} testID="parent">
          <div>list</div>
          <BottomSheetContainer visible={childOpen} onClose={onChildClose} testID="child">
            <div>detail</div>
          </BottomSheetContainer>
        </BottomSheetContainer>
      </ThemeProvider>
    );
  }
  const parentSheet = () => screen.getByTestId('parent').querySelector('[data-yielded]');

  it('the parent yields while the child is up, and comes back once it has left', async () => {
    stubMatchMedia(true);
    const { rerender } = render(<Pair childOpen={false} />);
    expect(parentSheet()).toBeNull();

    rerender(<Pair childOpen />);
    await waitFor(() => expect(parentSheet()).not.toBeNull());
    // The child draws no backdrop of its own: the parent's stays up.
    expect(screen.getByTestId('child-backdrop').style.opacity).toBe('0');

    rerender(<Pair childOpen={false} />);
    await waitFor(() => expect(screen.queryByTestId('child')).toBeNull());
    expect(parentSheet()).toBeNull();
  });

  it('a click on the backdrop under the child closes both, nothing returns', async () => {
    stubMatchMedia(true);
    const onParentClose = vi.fn();
    const onChildClose = vi.fn();
    render(<Pair childOpen onParentClose={onParentClose} onChildClose={onChildClose} />);
    await waitFor(() => expect(screen.getByTestId('child')).toBeTruthy());

    fireEvent.click(screen.getByTestId('child-backdrop'));

    expect(onChildClose).toHaveBeenCalledTimes(1);
    expect(onParentClose).toHaveBeenCalledTimes(1);
  });
});

describe('BottomSheetContainer parent whose content unmounts with the child inside', () => {
  it('leaves for good when dismissed under a child that never ran its exit', async () => {
    stubMatchMedia(true);
    function Host() {
      const [detail, setDetail] = React.useState<string | null>('tx');
      return (
        <ThemeProvider systemScheme="dark">
          <BottomSheetContainer
            visible={detail !== null}
            onClose={() => setDetail(null)}
            testID="parent"
          >
            {detail && (
              <BottomSheetContainer visible onClose={() => setDetail(null)} testID="child">
                <div>explorers</div>
              </BottomSheetContainer>
            )}
          </BottomSheetContainer>
        </ThemeProvider>
      );
    }
    render(<Host />);
    await waitFor(() => expect(screen.getByTestId('child')).toBeTruthy());

    // The detail's own close: its content — and the child sheet — unmount at once.
    fireEvent.click(screen.getByTestId('child-backdrop'));

    await waitFor(() => expect(screen.queryByTestId('parent')).toBeNull());
  });
});
