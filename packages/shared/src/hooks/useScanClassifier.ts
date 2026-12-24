/**
 * useScanClassifier — what a scanned payload is, for the active chain.
 *
 * The scanner's door to the classifier: a screen does not import chain code,
 * so it takes the reader from here.
 *
 * @module hooks/useScanClassifier
 */

import { useCallback } from 'react';
import { classifyScanPayload, type ScanClassification } from '../blockchain';
import type { BlockchainType } from '../config';

export function useScanClassifier(
  activeChain: BlockchainType
): (raw: string) => ScanClassification {
  return useCallback((raw: string) => classifyScanPayload(raw, activeChain), [activeChain]);
}
