/**
 * PrimaryButton - Main call-to-action button
 *
 * A salmon fill carrying `accent.onFill` ink at 6.50:1 — the only legal ink
 * on a salmon fill. Disabled changes the whole object to `surface.crest` with
 * disabled ink rather than dimming the fill: at 50% opacity the near-black
 * ink sat on a muddy red and read as neither alive nor disabled. The salmon
 * is either alive or absent — and so is the flesh inside it.
 */
import { useContext, useEffect, useState } from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  componentSizes,
  fontFamilyNative,
  fontSize,
  letterSpacing,
  motionMs,
  previousActionLit,
  recordActionLit,
  shadowsCSS,
  type Semantic,
} from '@salmon/shared';
import { OnboardingActionContext } from './action-handover';

import { useSemantic, useThemedStyles } from '../../theme/useThemedStyles';
import { FleshBackground } from '../FleshBackground';
import { PressSpecular } from '../PressSpecular';
import { usePressMotion } from '../../../hooks/usePressMotion';

import type { PrimaryButtonProps } from './types';
import { Spinner } from '../Spinner';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

export function PrimaryButton({
  onPress,
  children,
  disabled,
  loading,
  style,
  testID,
  accessibilityActions,
  onAccessibilityAction,
}: PrimaryButtonProps) {
  const isDisabled = disabled || loading;
  const styles = useThemedStyles(stylesFor);
  const { text, accent } = useSemantic();
  const { pressStyle, pressHandlers, specular } = usePressMotion();
  const handover = useContext(OnboardingActionContext);
  const reduceMotion = useReducedMotion();
  // In onboarding the fill eases in and out instead of switching, starting
  // from the previous step's button (see `action-handover`).
  const [startLit] = useState(() => (handover ? previousActionLit() : null) ?? !isDisabled);
  const lit = useSharedValue(startLit ? 1 : 0);
  useEffect(() => {
    if (!handover) return;
    recordActionLit(!isDisabled);
    lit.value = withTiming(isDisabled ? 0 : 1, {
      duration: reduceMotion ? 0 : motionMs.contentChange,
    });
  }, [handover, isDisabled, lit, reduceMotion]);
  const fillStyle = useAnimatedStyle(() => ({ opacity: lit.value }));
  const Label = handover ? Animated.Text : Text;

  return (
    <AnimatedTouchable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={children}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.8}
      {...pressHandlers}
      style={[styles.button, (isDisabled || handover) && styles.disabled, style, pressStyle]}
    >
      {/* The flesh: the myosepta of a cut fillet, pressed into the salmon
          fill. A filled button is mass, not surface, so the material it shows
          is the inside of the fish rather than its skin. Every band is paler
          than the fill, so the 6.50:1 ink composite is a floor here, not a
          budget. Absent when the fill is absent. */}
      {handover ? (
        <Animated.View style={[StyleSheet.absoluteFill, styles.fill, fillStyle]}>
          <FleshBackground scale={componentSizes.buttonFleshScale} />
        </Animated.View>
      ) : (
        !isDisabled && <FleshBackground scale={componentSizes.buttonFleshScale} />
      )}
      {loading ? (
        <Spinner color={isDisabled ? text.disabled : accent.onFill} />
      ) : (
        <Label
          // In onboarding a new label fades in where the last one was.
          key={handover ? children : undefined}
          {...(handover && !reduceMotion
            ? { entering: FadeIn.duration(motionMs.contentChange) }
            : {})}
          style={[styles.text, isDisabled && styles.textDisabled]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {children}
        </Label>
      )}
      {/* The specular is drawn last so it sits over the flesh, and the pill's
          `overflow: 'hidden'` clips it to the control's own radius. */}
      {!isDisabled && <PressSpecular {...specular} />}
    </AnimatedTouchable>
  );
}

const stylesFor = (t: Semantic) =>
  StyleSheet.create({
    button: {
      width: '100%',
      height: componentSizes.buttonHeight,
      backgroundColor: t.accent.fill,
      borderRadius: componentSizes.buttonRadius,
      alignItems: 'center',
      justifyContent: 'center',
      // The flesh is drawn at absolute-fill; clip it to the pill's own radius.
      overflow: 'hidden',
      // The same bezel string the DOM half uses. React Native parses CSS
      // box-shadow syntax since the new renderer and clips inset shadows to the
      // view's border radius, so no 1px overlay views are needed and the two
      // platforms cannot drift. Android draws inset shadows from API 29 up; below
      // that the bezel is simply absent.
      boxShadow: shadowsCSS.bezel,
    },
    disabled: {
      backgroundColor: t.surface.crest,
    },
    fill: {
      backgroundColor: t.accent.fill,
    },
    textDisabled: {
      color: t.text.disabled,
    },
    text: {
      color: t.accent.onFill,
      fontFamily: fontFamilyNative.bold,
      fontSize: fontSize.bodyLg,
      letterSpacing: letterSpacing.normal,
      // `adjustsFontSizeToFit` stretches the Text to the full button width, so
      // without an explicit center the label left-aligns (visible on short labels
      // like a review's "Confirm (13)" countdown).
      textAlign: 'center',
    },
  });
