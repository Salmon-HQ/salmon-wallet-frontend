/**
 * Shared form logic for address book Add / Edit screens.
 *
 * Manages label, address, validation state, and input building
 * so each platform only handles rendering.
 *
 * @module hooks/useAddressBookForm
 */

import { useState, useCallback, useMemo } from 'react';
import type { AddressInput } from '../types/address';
import type { ValidationCallbackResult } from '../types/validation';
import type { UseAddressBookFormResult } from '../types/ui/settings-panels';

// ============================================================================
// Types
// ============================================================================

export interface AddressBookFormInitial {
  label?: string;
  address?: string;
  networkId: string;
  /** If editing, the resolved address (not the domain). */
  resolvedAddress?: string | null;
  isDomain?: boolean;
}

// ============================================================================
// Hook
// ============================================================================

export function useAddressBookForm(initial: AddressBookFormInitial): UseAddressBookFormResult {
  const [label, setLabel] = useState(initial.label ?? '');
  const [address, setAddress] = useState(initial.address ?? '');
  const [isAddressValid, setIsAddressValid] = useState(!!initial.resolvedAddress);
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(
    initial.resolvedAddress ?? null
  );
  const [isDomain, setIsDomain] = useState(initial.isDomain ?? false);

  const handleValidation = useCallback((result: ValidationCallbackResult) => {
    setIsAddressValid(result.isValid);
    setResolvedAddress(result.resolvedAddress || null);
    setIsDomain(result.isDomain || false);
  }, []);

  const canSave = useMemo(() => label.trim().length > 0 && isAddressValid, [label, isAddressValid]);

  const buildInput = useCallback(
    (): AddressInput => ({
      address: resolvedAddress || address,
      name: label.trim(),
      networkId: initial.networkId,
      domain: isDomain ? address : undefined,
    }),
    [resolvedAddress, address, label, initial.networkId, isDomain]
  );

  return {
    label,
    setLabel,
    address,
    setAddress,
    isAddressValid,
    resolvedAddress,
    isDomain,
    canSave,
    handleValidation,
    buildInput,
  };
}
