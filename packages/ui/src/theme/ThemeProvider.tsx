/**
 * The DOM side of the theme — the same contract mobile has, on the browser.
 *
 * `packages/shared` owns the preference (persisted in
 * `STORAGE_KEYS.APPEARANCE`) and resolves the tokens for the active mode, but
 * it cannot read the OS colour scheme: that reader is platform code. Here it
 * is `matchMedia('(prefers-color-scheme: dark)')`, live, so a system switch
 * moves the app while it is open.
 *
 * Mounting this provider does three things: it feeds the shared provider the
 * system scheme, it writes the resolved tokens onto the document root as
 * `--sw-*` custom properties (plus `color-scheme`), and it injects the global
 * baseline — the canvas inks, the focus ring, the reduced-motion clamp — that
 * `CssBaseline` used to carry before MUI left (2026-09-02).
 *
 * The hooks below are deliberately named and shaped like the mobile ones
 * (`apps/mobile/src/theme/useThemedStyles.ts`), so a component ported from RN
 * keeps reading `t.text.primary` off `useSemantic()` unchanged.
 */
import React, { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { Global, css } from '@emotion/react';
import type { Semantic, ShadowTable, SystemScheme, ThemeMode } from '@salmon/shared';
import {
  ThemeContext,
  semantic as deepWater,
  shadows as deepWaterShadows,
  ThemeProvider as SharedThemeProvider,
  SINK_OUT_MS,
  motionEasing,
} from '@salmon/shared';

import { applySemanticCssVars } from './css-vars';
import { FIELD_SHELL_CLASS, FIELD_SHELL_ERROR_CLASS, focusRing, focusRingNone } from './index';

/** `view-transition-name` of the one row that travels to a new position. */
export const VIEW_TRANSITION_RISING_ROW = 'sw-rising-row';
/** `view-transition-name` of the block that leaves (or returns) beside it. */
export const VIEW_TRANSITION_LEAVING_BLOCK = 'sw-leaving-block';
/** The CSS variable the caller sets to the verb's length before starting. */
export const VIEW_TRANSITION_MS_VAR = '--sw-view-transition-ms';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * The global baseline. Colours are the custom properties, so the sheet is
 * written once and follows the mode with the root. The ring reaches every
 * plain focusable node — `<a>`, `<button>`, `<summary>`, anything with
 * `tabIndex`; the inner `<input>` of a field whose wrapper owns its shape
 * opts out with `focusRingNone` and rings the wrapper (`PasswordInput`).
 */
const baseline = css`
  /* Same-document view transitions (a header that folds, a row that rises):
     the caller names the row \`${VIEW_TRANSITION_RISING_ROW}\` and the block
     that leaves \`${VIEW_TRANSITION_LEAVING_BLOCK}\`, and sets
     \`--sw-view-transition-ms\` to the verb it is matching before it starts
     the transition, so the travel lasts exactly as long as the sink or the
     float beside it and rides the verb's travel curve. */
  ::view-transition-group(${VIEW_TRANSITION_RISING_ROW}),
  ::view-transition-old(${VIEW_TRANSITION_LEAVING_BLOCK}),
  ::view-transition-new(${VIEW_TRANSITION_LEAVING_BLOCK}) {
    animation-duration: var(--sw-view-transition-ms, ${SINK_OUT_MS}ms);
    animation-timing-function: ${motionEasing.settle.css};
  }
  @media (prefers-reduced-motion: reduce) {
    ::view-transition-group(*),
    ::view-transition-old(*),
    ::view-transition-new(*) {
      animation: none !important;
    }
  }
  body {
    margin: 0;
    background-color: var(--sw-depth-column);
    color: var(--sw-text-primary);
  }
  :focus-visible {
    outline: ${focusRing.outline};
    outline-offset: ${focusRing.outlineOffset};
    box-shadow: ${focusRing.boxShadow};
  }
  /* Pointer focus keeps no visible outline, which is only acceptable because
     the keyboard ring above is unconditional. */
  :focus:not(:focus-visible) {
    outline: ${focusRingNone.outline};
    box-shadow: ${focusRingNone.boxShadow};
  }
  /* Every text field answers focus the same way, wherever it is drawn: the
     box that owns the field's shape wears \`FIELD_SHELL_CLASS\`, focus inside
     it turns its border accent, and keyboard focus adds the ring above. A
     field in error keeps its danger border through both. */
  .${FIELD_SHELL_CLASS} {
    transition: border-color 0.15s ease;
  }
  /* \`!important\` because the boxes that own a field's shape paint their
     resting border from an inline style (a \`Card\`, the seed-word box), and
     an inline declaration outranks any selector. The shell is the authority
     on what focus looks like, so it has to be able to say so. */
  .${FIELD_SHELL_CLASS}:focus-within:not(.${FIELD_SHELL_ERROR_CLASS}) {
    border-color: var(--sw-accent-ink) !important;
  }
  .${FIELD_SHELL_CLASS}:has(:focus-visible),
  .${FIELD_SHELL_CLASS}:focus-visible {
    outline: ${focusRing.outline};
    outline-offset: ${focusRing.outlineOffset};
    box-shadow: ${focusRing.boxShadow};
  }
  /* The ring belongs to the box, which is the shape the user sees; the input
     inside it is a bare text run. Ringing it too drew a second, hard-cornered
     rectangle inset from the rounded border (owner's screenshot). */
  .${FIELD_SHELL_CLASS} input:focus-visible {
    outline: ${focusRingNone.outline};
    box-shadow: ${focusRingNone.boxShadow};
  }
  /* Motion is dropped; the ring is not — outline and box-shadow are never
     animated here. */
  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }
`;

/**
 * Stands in when the `@salmon/shared` barrel was mocked without the context —
 * the same guard mobile carries, for the same reason: `useContext(undefined)`
 * throws, and a component test that never asked for a theme would fail on
 * that instead of on what it was written to check.
 */
const ABSENT_THEME = createContext<{ mode: ThemeMode; semantic: Semantic } | null>(null);
const THEME = (ThemeContext ?? ABSENT_THEME) as typeof ABSENT_THEME;

/** The active theme, or deep water when nothing provides one. */
function useThemeOrDeepWater(): { mode: ThemeMode; semantic: Semantic; shadows?: ShadowTable } {
  return useContext(THEME) ?? { mode: 'dark', semantic: deepWater };
}

/** The OS colour scheme, live. `null` where `matchMedia` is unavailable. */
export function useSystemScheme(): SystemScheme {
  const query = useMemo(
    () =>
      typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(DARK_QUERY) : null,
    []
  );

  return useSyncExternalStore(
    (onChange) => {
      query?.addEventListener('change', onChange);
      return () => query?.removeEventListener('change', onChange);
    },
    () => (query ? (query.matches ? 'dark' : 'light') : null),
    () => null
  );
}

/** Writes the active tokens onto the document root and mounts the baseline. */
function ThemeSurface({ children }: { children: React.ReactNode }) {
  const { mode, semantic } = useThemeOrDeepWater();

  useEffect(() => {
    if (typeof document !== 'undefined') {
      applySemanticCssVars(document.documentElement, semantic, mode);
    }
  }, [mode, semantic]);

  return (
    <>
      <Global styles={baseline} />
      {children}
    </>
  );
}

/** The app-root provider. Wrap the tree in it once. */
export function SalmonThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useSystemScheme();

  return (
    <SharedThemeProvider systemScheme={systemScheme}>
      <ThemeSurface>{children}</ThemeSurface>
    </SharedThemeProvider>
  );
}

/** The active mode's tokens — the DOM twin of mobile's `useSemantic()`. */
export function useSemantic(): Semantic {
  return useThemeOrDeepWater().semantic;
}

/** The active mode, for the places where the drawing changes, not a colour. */
export function useThemeMode(): ThemeMode {
  return useThemeOrDeepWater().mode;
}

/** The active mode's elevations. */
export function useShadows(): ShadowTable {
  return useThemeOrDeepWater().shadows ?? deepWaterShadows;
}
