/**
 * BottomSheetContainer — shared infrastructure for every bottom sheet, on
 * the DOM.
 *
 * The mobile twin is
 * `apps/mobile/src/components/BottomSheetContainer/BottomSheetContainer.tsx`;
 * same anatomy (backdrop, drag-handle bar, header slot, thermocline ground)
 * and the same `BottomSheetContainerPropsBase` contract. What differs is how
 * the sheet enters, leaves and dismisses, per spec 028's DOM-alternative
 * table:
 *
 * - Built on the native `<dialog>` element (`showModal()` / `close()`) — the
 *   top layer, the focus trap and Escape all come from the platform instead
 *   of being redrawn.
 * - Dismissal is Escape (the dialog's native `cancel` event, intercepted so
 *   the exit can animate first) and a backdrop click. No drag, no swipe — the
 *   grip bar is still drawn at 44×5 for the same reason mobile draws it
 *   (a handle, not a rule), but it carries no gesture here.
 * - Enter/exit is a CSS transition on `transform`/`opacity` driven by
 *   `motionMs.rise` / `SHEET_EXIT_MS` (`motionMs.ebb`) and
 *   `motionEasing.current` / `motionEasing.sink` — the same numbers mobile's
 *   Reanimated timing uses, collapsed to an instant cut under
 *   `useReducedMotion()`. `sink-and-float`'s verb is tuned for content
 *   depth (scale + a small travel); a full-height sheet slide is the CSS
 *   alternative the brief calls out instead.
 * - `showFadeGradient` / `scrollOffsetValue` / `fadeGradientTop` /
 *   `dragAreaStyle` are RN-only (an `Animated.Value` and a pan gesture) and
 *   have no DOM consumer yet — not mirrored here; see the component report.
 */
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  borderRadius,
  borderWidth,
  componentSizes,
  motionEasing,
  motionMs,
  shadowsCSS,
  spacing,
  SheetHeightContext,
  SheetParentContext,
  useHeldSheetSize,
  useSheetTurn,
  type SheetTurnMotion,
  SHEET_EXIT_MS,
  SHEET_EXIT_WATCHDOG_GRACE_MS,
} from '@salmon/shared';

import { useSemantic } from '../../theme/ThemeProvider';
import { useReducedMotion } from '../../motion';
import { injectKeyframes } from '../../utils/inject-keyframes';
import { Thermocline } from '../Thermocline';
import { SheetTitleIdContext } from './SheetTitle';
import type { BottomSheetContainerProps } from './types';

/** The drag handle, redrawn identically to mobile: 44×5, decorative on the DOM. */
const HANDLE_WIDTH = 44;
const HANDLE_HEIGHT = 5;

export { SHEET_EXIT_MS };

/**
 * The browser's default `::backdrop` paints its own dim behind `<dialog>`.
 * The sheet draws its own backdrop div (mirroring mobile's
 * `TouchableWithoutFeedback` overlay) so the fade is driven by the same
 * `motionMs`/`motionEasing` tokens as the sheet itself — so the native one is
 * turned off, once, globally.
 */
injectKeyframes(
  'sw-sheet-backdrop-reset',
  'dialog.sw-sheet::backdrop { background: transparent; }'
);

// Nothing inside a sheet shows a scrollbar (owner, 2026-09-17): the body's
// own scroller, a token list's, the catalogue's — one rule for every
// scroller a sheet will ever hold, rather than one `scrollbarWidth` per
// component. `scrollbar-width` is the standard; the `::-webkit-scrollbar`
// rule covers the engines that still draw the legacy one.
injectKeyframes(
  'sw-sheet-scrollbars',
  'dialog.sw-sheet, dialog.sw-sheet * { scrollbar-width: none; } ' +
    'dialog.sw-sheet ::-webkit-scrollbar, dialog.sw-sheet::-webkit-scrollbar { display: none; }'
);

export function BottomSheetContainer({
  visible,
  onClose,
  onClosed,
  children,
  title,
  headerContent,
  background,
  dismissible = true,
  contentGutter = true,
  maxHeight,
  height,
  style,
  className,
  testID,
  describedBy,
}: BottomSheetContainerProps) {
  const t = useSemantic();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isRendered, setIsRendered] = useState(visible);

  // The ceiling a sheet opens with is the ceiling it keeps (`useHeldSheetSize`).
  const {
    sheetHeight,
    sheetMaxHeight,
    release: releaseHeld,
  } = useHeldSheetSize(visible, height, maxHeight);
  const [isOpen, setIsOpen] = useState(false);
  // What this sheet is drawn at, for the sheets it opens: a nested sheet
  // reads it and rises to exactly this (`useParentSheetHeight`).
  const sheetRef = useRef<HTMLDivElement>(null);
  const [measuredHeight, setMeasuredHeight] = useState<number | null>(null);
  useEffect(() => {
    const node = sheetRef.current;
    if (!node) return undefined;
    setMeasuredHeight(node.offsetHeight);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setMeasuredHeight(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
    // Re-armed when the sheet mounts; content changes reach it through the observer.
  }, [isRendered]);
  const isReduceMotionEnabled = useReducedMotion();
  const closedReportedRef = useRef(false);

  const resolvedBackground = background ?? (
    <Thermocline tier="thick" style={{ position: 'absolute', inset: 0, borderRadius: 'inherit' }} />
  );

  // A fresh presentation may report `onClosed` again.
  useEffect(() => {
    if (visible) closedReportedRef.current = false;
  }, [visible]);

  const completeClose = useCallback(() => {
    const dialog = dialogRef.current;
    // jsdom (and any UA without full `<dialog>` support) has no `close()` —
    // same "the platform may not have this" guard `canAnimate` uses for WAAPI.
    if (dialog) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
    setIsRendered(false);
    releaseHeld();
    if (closedReportedRef.current) return;
    closedReportedRef.current = true;
    onClosed?.();
    releaseParentTurnRef.current();
  }, [onClosed, releaseHeld]);

  // The rise is a Web Animation, the one driver of the sheet on its way up.
  // A CSS transition needs the browser to have seen the closed position
  // first, and inside the side panel React can commit the open state before
  // that frame ever paints — the sheet was simply there (owner, 2026-09-17).
  // An animation has no such dependency, and having only one driver means
  // no second curve finishing a beat later under it. The transition stays
  // for the way down (yield, exit), which starts from a painted position.
  // `motionMs.rise` + `motionEasing.current` is the iOS sheet's own clock and
  // curve, the pair Ionic and Vaul use for the same reason.
  const rise = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet || isReduceMotionEnabled || typeof sheet.animate !== 'function') return;
    sheet.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], {
      duration: motionMs.rise,
      easing: motionEasing.current.css,
    });
  }, [isReduceMotionEnabled]);

  // Sequential, never stacked (see `useSheetTurn`, shared with the mobile
  // twin): as a child this sheet rises only after the parent has slid down
  // and draws no backdrop of its own; as a parent, `yielded` keeps it
  // mounted, off-screen, backdrop up, while its child is showing. The DOM's
  // sink is the `yielded` state itself (the transform derives from it); the
  // rise is the Web Animation; leaving under a child has no transform
  // transition to wait for, so the backdrop fades on its own clock.
  const turnMotion: SheetTurnMotion = {
    sink: () => {},
    rise,
    leave: () => {
      setIsOpen(false);
      setTimeout(() => latest.current.completeClose(), isReduceMotionEnabled ? 0 : SHEET_EXIT_MS);
    },
  };
  const {
    parent,
    yielded,
    isYielded,
    childEnterDelayMs,
    parentHandle,
    holdParentTurn,
    releaseParentTurn,
  } = useSheetTurn(visible, onClose, isReduceMotionEnabled, turnMotion);
  const releaseParentTurnRef = useRef(releaseParentTurn);
  releaseParentTurnRef.current = releaseParentTurn;

  // Read at call time by the open / close effect, so a callback's identity
  // never re-runs it (a nested sheet used to rise and fall in a loop that
  // way). Refreshed before any passive effect of this render runs.
  const latest = useRef({ completeClose, rise, childEnterDelayMs, holdParentTurn });
  useLayoutEffect(() => {
    latest.current = { completeClose, rise, childEnterDelayMs, holdParentTurn };
  });

  // Open / close the native dialog and flip the transform in on the next
  // frame, so the browser paints the closed position before transitioning to
  // open — the same "start off-screen, then animate in" mobile does with
  // `translateY(SCREEN_HEIGHT)` as the shared value's initial value.
  //
  // `showModal()` takes the dialog out of `display: none`, and an element
  // that has never been rendered has no before-change style for a transition
  // to start from: if the open transform lands before the browser has
  // recalculated style once, the sheet appears in place with no rise (the
  // owner's Receive screenshot, 2026-09-02). Reading a layout property right
  // after `showModal()` forces that recalculation, so the closed position
  // exists before the frame that opens it.
  useEffect(() => {
    if (visible) {
      setIsRendered(true);
      const dialog = dialogRef.current;
      if (dialog && !dialog.open) {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
        void dialog.getBoundingClientRect();
      }
      latest.current.holdParentTurn();
      let raf = 0;
      const timer = setTimeout(() => {
        raf = requestAnimationFrame(() => {
          latest.current.rise();
          setIsOpen(true);
        });
      }, latest.current.childEnterDelayMs);
      return () => {
        clearTimeout(timer);
        cancelAnimationFrame(raf);
      };
    }

    if (isRendered) {
      // A yielded parent waits for its child to leave (`releaseFromChild`).
      if (isYielded()) return undefined;
      setIsOpen(false);
      const exitMs = isReduceMotionEnabled ? 0 : SHEET_EXIT_MS;
      const watchdog = setTimeout(
        () => latest.current.completeClose(),
        exitMs + SHEET_EXIT_WATCHDOG_GRACE_MS
      );
      return () => clearTimeout(watchdog);
    }

    return undefined;
    // Only the state that opens or closes re-runs this; see `latest`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, isRendered, isReduceMotionEnabled]);

  const handleBackdropClick = useCallback(() => {
    if (!dismissible) return;
    onClose();
    // Under a child the backdrop is the parent's: a click on it closes both.
    parent?.dismissWithChild();
  }, [dismissible, onClose, parent]);

  // The dialog's native `cancel` event fires on Escape and closes it
  // immediately by default — prevented so the exit can animate first, same
  // as `dismissible` gating mobile's hardware-back handler.
  const handleCancel = useCallback(
    (event: React.SyntheticEvent<HTMLDialogElement>) => {
      event.preventDefault();
      if (dismissible) onClose();
    },
    [dismissible, onClose]
  );

  const handleSheetTransitionEnd = useCallback(
    (event: React.TransitionEvent<HTMLDivElement>) => {
      if (event.propertyName === 'transform' && !isOpen && !isYielded()) completeClose();
    },
    [isOpen, completeClose, isYielded]
  );

  if (!isRendered) return null;

  const isUp = isOpen && !yielded;
  // The backdrop fades on the sheet's clock both ways; the sheet's own
  // transition only ever sinks — up is the Web Animation's job (`rise`).
  const backdropMs = isReduceMotionEnabled ? 0 : isOpen ? motionMs.rise : SHEET_EXIT_MS;
  const backdropEasing = isOpen ? motionEasing.current.css : motionEasing.sink.css;
  const transitionMs = isReduceMotionEnabled || isUp ? 0 : SHEET_EXIT_MS;
  const easing = motionEasing.sink.css;

  const overlay: React.CSSProperties = {
    position: 'fixed',
    inset: 0,
    margin: 0,
    padding: 0,
    border: 'none',
    background: 'transparent',
    width: '100vw',
    height: '100dvh',
    maxWidth: 'none',
    maxHeight: 'none',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
  };

  const backdrop: React.CSSProperties = {
    position: 'absolute',
    inset: 0,
    backgroundColor: t.overlay.backdrop,
    // A child draws no backdrop: the parent's stays up through the handoff.
    opacity: isOpen && !parent ? 1 : 0,
    transition: `opacity ${backdropMs}ms ${backdropEasing}`,
  };

  const sheetContainer: React.CSSProperties = {
    position: 'relative',
    boxSizing: 'border-box',
    borderTopLeftRadius: borderRadius.header,
    borderTopRightRadius: borderRadius.header,
    // The edge follows the two top corners (see the mobile twin): stroke on
    // top and both sides, none at the bottom where the sheet meets the edge.
    border: `${borderWidth.sheet}px solid ${t.border.default}`,
    borderBottom: 'none',
    // A ceiling in pixels, when the caller measured one: Home's catalogue
    // stops just below the Send / Receive / Activity row instead of covering
    // it.
    maxHeight: sheetMaxHeight != null ? sheetMaxHeight : '92%',
    // A fixed height, when the caller measured one: Home's catalogue rises
    // exactly to the sub-tab row however little it has to show.
    ...(sheetHeight != null ? { height: sheetHeight } : null),
    boxShadow: shadowsCSS.lg,
    overflow: 'hidden',
    transform: isUp ? 'translateY(0)' : 'translateY(100%)',
    transition: `transform ${transitionMs}ms ${easing}`,
    ...style,
  };

  return (
    <dialog
      ref={dialogRef}
      className={['sw-sheet', className].filter(Boolean).join(' ')}
      style={overlay}
      onCancel={handleCancel}
      data-testid={testID}
      // A `SheetTitle` in `title` takes this id, so the sheet is announced by name.
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={describedBy}
    >
      <div
        style={backdrop}
        onClick={handleBackdropClick}
        data-testid={testID ? `${testID}-backdrop` : undefined}
      />
      <div
        ref={sheetRef}
        style={sheetContainer}
        onTransitionEnd={handleSheetTransitionEnd}
        aria-hidden={yielded || undefined}
        data-yielded={yielded || undefined}
      >
        <SheetHeightContext.Provider value={sheetHeight ?? measuredHeight}>
          <SheetParentContext.Provider value={parentHandle}>
            {resolvedBackground}

            <div style={{ position: 'relative' }}>
              {/* Drag handle bar — decorative on the DOM, no gesture attached. */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  paddingTop: spacing.md,
                  paddingBottom: spacing.sm,
                }}
              >
                <div
                  style={{
                    width: HANDLE_WIDTH,
                    height: HANDLE_HEIGHT,
                    borderRadius: borderRadius.full,
                    backgroundColor: t.sheet.handle,
                    opacity: componentSizes.sheetHandleOpacity,
                  }}
                />
              </div>

              <SheetTitleIdContext.Provider value={titleId}>
                {headerContent ?? title ?? null}
              </SheetTitleIdContext.Provider>
            </div>

            {/* The gutter every sheet shares, held once here rather than
            re-declared by each body: a sheet's content starts one screen
            gutter in from its edge, as mobile's sheet bodies each do with
            `spacing.screenGutter`. A body that must bleed to the edge opts
            out with `contentGutter={false}`. */}
            <div
              style={{
                position: 'relative',
                overflow: 'auto',
                paddingLeft: contentGutter ? spacing.screenGutter : 0,
                paddingRight: contentGutter ? spacing.screenGutter : 0,
              }}
            >
              {children}
            </div>
          </SheetParentContext.Provider>
        </SheetHeightContext.Provider>
      </div>
    </dialog>
  );
}
