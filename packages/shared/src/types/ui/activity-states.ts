/**
 * The props of the activity list's three non-list states, the same on both
 * platforms, by state: the loading skeleton, the empty state and the failed
 * state.
 */
export interface ActivityStatesPropsBase {
  /** `count`: how many rows the skeleton draws; 5 when left out. */
  skeleton: { count?: number };
  /** `subtitle`: the body in place of the default copy, because under an active filter only this slice of the history is empty. */
  empty: { subtitle?: string };
  /** `onRetry`: called when the retry is pressed. */
  error: { onRetry?: () => void };
}
