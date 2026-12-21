/**
 * PrimaryButton - the screen's one committing action, on the DOM.
 *
 * The mobile twin is `apps/mobile/src/components/PrimaryButton/PrimaryButton.tsx`.
 * A salmon fill carrying `accent.onFill` ink at 6.50:1 — the only legal ink
 * on a salmon fill. Disabled changes the whole object to `surface.crest` with
 * disabled ink rather than dimming the fill: the salmon is either alive or
 * absent, and so is the flesh inside it.
 *
 * The flesh texture reuses the existing `FleshBackground` DOM component —
 * the same `fleshFills`/`fleshTile` geometry from `@salmon/shared` that
 * mobile draws with `react-native-svg`, already serialised for the DOM there
 * (spec 028's DOM-alternatives table); this component does not redraw it.
 */
import { useContext, useEffect, useState } from 'react';
import {
  componentSizes,
  fontFamily,
  fontSize,
  fontWeight,
  letterSpacing,
  motionEasing,
  motionMs,
  previousActionLit,
  recordActionLit,
} from '@salmon/shared';
import { OnboardingActionContext } from './action-handover';

import { useSemantic } from '../../theme/ThemeProvider';
import { useReducedMotion } from '../../motion';
import { usePressed } from '../../utils/usePressed';
import { FleshBackground } from '../FleshBackground';
import { Spinner } from '../Spinner';
import { PressSpecular, setSpecularOrigin } from '../PressSpecular';
import type { PrimaryButtonProps } from './types';

/** Mobile's `PRESS_SCALE` — DESIGN.md §Motion's `scale(0.985)`. */
const PRESS_SCALE = 0.985;

export function PrimaryButton({
  onPress,
  children,
  disabled,
  loading,
  fullWidth,
  style,
  className,
  testID,
  ariaDescribedBy,
}: PrimaryButtonProps) {
  const isDisabled = disabled || loading;
  const { text, accent, surface } = useSemantic();
  const { pressed, handlers } = usePressed();
  const reducedMotion = useReducedMotion();
  const handover = useContext(OnboardingActionContext);
  // In onboarding the fill eases in and out instead of switching, starting
  // from the previous step's button (see `action-handover`), and a new label
  // fades in where the last one was.
  const [lit, setLit] = useState(() => (handover ? previousActionLit() : null) ?? !isDisabled);
  const [labelShown, setLabelShown] = useState(!handover);
  useEffect(() => {
    if (!handover) return;
    recordActionLit(!isDisabled);
    const frame = requestAnimationFrame(() => setLit(!isDisabled));
    return () => cancelAnimationFrame(frame);
  }, [handover, isDisabled]);
  useEffect(() => {
    if (!handover) return;
    setLabelShown(false);
    const frame = requestAnimationFrame(() => setLabelShown(true));
    return () => cancelAnimationFrame(frame);
  }, [handover, children]);
  const ease = reducedMotion
    ? 'none'
    : `opacity ${motionMs.contentChange}ms ${motionEasing.current.css}`;

  return (
    <button
      type="button"
      data-testid={testID}
      aria-label={typeof children === 'string' ? children : undefined}
      aria-disabled={isDisabled || undefined}
      aria-busy={loading || undefined}
      aria-describedby={ariaDescribedBy}
      onClick={onPress}
      disabled={isDisabled}
      className={className}
      onPointerDown={(e) => {
        handlers.onPointerDown();
        setSpecularOrigin(e);
      }}
      onPointerUp={handlers.onPointerUp}
      onPointerLeave={handlers.onPointerLeave}
      onBlur={handlers.onBlur}
      style={{
        position: 'relative',
        overflow: 'hidden',
        boxSizing: 'border-box',
        width: fullWidth === false ? 'auto' : '100%',
        height: componentSizes.buttonHeight,
        backgroundColor: isDisabled || handover ? surface.crest : accent.fill,
        border: 'none',
        borderRadius: componentSizes.buttonRadius,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: isDisabled ? 'default' : 'pointer',
        fontFamily: fontFamily.sans,
        fontSize: fontSize.bodyLg,
        fontWeight: fontWeight.bold,
        letterSpacing: letterSpacing.normal,
        color: isDisabled ? text.disabled : accent.onFill,
        transform: !isDisabled && pressed ? `scale(${PRESS_SCALE})` : 'scale(1)',
        transition: reducedMotion ? 'none' : 'transform 90ms',
        ...style,
      }}
    >
      {/* The flesh: the myosepta of a cut fillet, pressed into the salmon
          fill. A filled button is mass, not surface, so the material it
          shows is the inside of the fish rather than its skin. Absent when
          the fill is absent. */}
      {handover ? (
        <span
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: accent.fill,
            opacity: lit ? 1 : 0,
            transition: ease,
          }}
        >
          <FleshBackground scale={componentSizes.buttonFleshScale} />
        </span>
      ) : (
        !isDisabled && <FleshBackground scale={componentSizes.buttonFleshScale} />
      )}
      {loading ? (
        <Spinner color={isDisabled ? text.disabled : accent.onFill} size={24} />
      ) : (
        <span
          style={{
            position: 'relative',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            opacity: labelShown ? 1 : 0,
            transition: labelShown ? ease : 'none',
          }}
        >
          {children}
        </span>
      )}
      {/* Drawn last so it sits over the flesh; the button's own
          `overflow: hidden` clips it to the pill's radius. */}
      {!isDisabled && <PressSpecular pressed={pressed} reducedMotion={reducedMotion} />}
    </button>
  );
}
