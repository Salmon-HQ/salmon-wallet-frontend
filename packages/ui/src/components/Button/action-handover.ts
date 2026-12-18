import { createContext } from 'react';

/**
 * True inside `OnboardingLayout`'s action slot: `PrimaryButton` hands its fill
 * and label over between steps there (`motion/action-handover.ts` in shared).
 */
export const OnboardingActionContext = createContext(false);
