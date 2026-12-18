/**
 * HoldToCopyButton — a secondary action that must be held, not tapped.
 *
 * The React Native counterpart of the hold logic in
 * `packages/ui/src/components/HoldToApproveButton/HoldToApproveButton.tsx` (DOM-only,
 * so it cannot be imported here). Same contract: holding for half a second
 * commits, releasing early cancels. On the copy, the primary button's salmon
 * fill and texture sweep across the outline as it is held; on an approval,
 * progress is a line along the bottom edge. Used for copying the seed phrase — the clipboard is readable by
 * anything, so the copy costs the same deliberate act as signing does.
 *
 * The hold is friction against a reflex, not a security control. With a screen
 * reader active a double-tap activates the control directly — TalkBack and
 * VoiceOver synthesize a press, and gating that behind a hold would make the
 * action inaccessible, mirroring the DOM version's immediate keyboard path.
 */
import type { Semantic, Testable } from '@salmon/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import type { AccessibilityActionEvent } from 'react-native';

import { useThemedStyles } from '../../theme/useThemedStyles';
import { PrimaryButton } from '../PrimaryButton/PrimaryButton';
import { SecondaryButton } from '../SecondaryButton/SecondaryButton';
import type { PrimaryButtonProps } from '../PrimaryButton/types';

/** How long the control must be held before it commits — same as the DOM. */
const HOLD_MS = 500;

export interface HoldToCopyButtonProps extends Testable {
  onCopy: () => void | Promise<void>;
  children: string;
  disabled?: boolean;
}

export function HoldToCopyButton({ onCopy, children, disabled, testID }: HoldToCopyButtonProps) {
  return (
    <HoldButton onCommit={onCopy} disabled={disabled} testID={testID} Button={SecondaryButton} fill>
      {children}
    </HoldButton>
  );
}

export interface HoldToApproveButtonProps extends Testable {
  onApprove: () => void | Promise<void>;
  children: string;
  disabled?: boolean;
  /**
   * On a danger sheet the held action keeps the danger sheet's look: the
   * secondary shell with the danger fill, under the primary way out.
   */
  danger?: boolean;
}

/**
 * The primary action of a review that must be held: a dApp asking for a
 * spending permission, a preview that could not tell what happens, or a
 * transaction that would fail — the extension's `HoldToApproveButton` cases.
 */
export function HoldToApproveButton({
  onApprove,
  children,
  disabled,
  danger,
  testID,
}: HoldToApproveButtonProps) {
  return (
    <HoldButton
      onCommit={onApprove}
      disabled={disabled}
      testID={testID}
      Button={danger ? DangerFillButton : PrimaryButton}
    >
      {children}
    </HoldButton>
  );
}

function DangerFillButton(props: PrimaryButtonProps) {
  return <SecondaryButton {...props} tone="danger-fill" />;
}

interface HoldButtonProps extends Testable {
  onCommit: () => void | Promise<void>;
  children: string;
  disabled?: boolean;
  Button: typeof PrimaryButton | typeof SecondaryButton | typeof DangerFillButton;
  /** Progress sweeps the primary button's fill across, instead of a bottom line. */
  fill?: boolean;
}

function HoldButton({ onCommit, children, disabled, testID, Button, fill }: HoldButtonProps) {
  const styles = useThemedStyles(stylesFor);
  const [progress, setProgress] = useState(0);
  const [width, setWidth] = useState(0);
  const frame = useRef<number | null>(null);
  const startedAt = useRef<number | null>(null);
  const [screenReaderOn, setScreenReaderOn] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (mounted) setScreenReaderOn(enabled);
    });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReaderOn);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const stop = useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    startedAt.current = null;
    setProgress(0);
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(() => {
    if (disabled || startedAt.current !== null) return;
    const began = Date.now();
    startedAt.current = began;
    function step() {
      const elapsed = Date.now() - began;
      if (elapsed >= HOLD_MS) {
        stop();
        void onCommit();
        return;
      }
      setProgress(elapsed / HOLD_MS);
      frame.current = requestAnimationFrame(step);
    }
    frame.current = requestAnimationFrame(step);
  }, [disabled, onCommit, stop]);

  return (
    <View
      style={styles.wrapper}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onTouchStart={screenReaderOn ? undefined : start}
      onTouchEnd={stop}
      onTouchCancel={stop}
    >
      <Button
        // Touch presses are the hold; only a screen reader's synthesized
        // activation goes straight through.
        onPress={screenReaderOn ? () => void onCommit() : noop}
        // Switch and voice control cannot hold a finger down: they perform the
        // control's action, which commits like a completed hold. Only an
        // accessibility service performs it (React Native dispatches it from
        // the native accessibility delegate, never from a touch or a key).
        accessibilityActions={assistiveActions(children)}
        onAccessibilityAction={(event: AccessibilityActionEvent) => {
          if (!disabled && ASSISTIVE_ACTIONS.has(event.nativeEvent.actionName)) void onCommit();
        }}
        disabled={disabled}
        testID={testID}
      >
        {children}
      </Button>
      {progress > 0 &&
        (fill ? (
          // The primary button itself, clipped to the progress: the salmon
          // fill and its texture sweep in from the left under the finger.
          <View
            testID="hold-progress"
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[styles.fill, { width: `${Math.min(progress, 1) * 100}%` }]}
          >
            <PrimaryButton onPress={noop} style={{ width }}>
              {children}
            </PrimaryButton>
          </View>
        ) : (
          <View
            testID="hold-progress"
            pointerEvents="none"
            style={[styles.progress, { width: `${Math.min(progress, 1) * 100}%` }]}
          />
        ))}
    </View>
  );
}

/** `activate` on both platforms; Android also offers `longpress`. */
const ASSISTIVE_ACTIONS = new Set(['activate', 'longpress']);

function assistiveActions(label: string) {
  return Platform.OS === 'android'
    ? [
        { name: 'activate', label },
        { name: 'longpress', label },
      ]
    : [{ name: 'activate', label }];
}

function noop() {
  // A touch tap that never became a hold does nothing at all.
}

const stylesFor = (t: Semantic) =>
  StyleSheet.create({
    wrapper: {
      position: 'relative',
      width: '100%',
    },
    fill: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      overflow: 'hidden',
    },
    progress: {
      position: 'absolute',
      left: 0,
      bottom: 0,
      height: 2,
      backgroundColor: t.text.primary,
    },
  });
