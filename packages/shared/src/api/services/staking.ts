/**
 * Staking reads (specs 038/039; backend specs 020/021). Read-only: neither
 * endpoint builds a transaction. Amounts arrive as base-unit strings.
 */
import { apiClient } from '../client';

import type { SkrStakeResponse, StakeAccountsResponse } from '../../types';

export type {
  SkrPosition,
  SkrStakeResponse,
  StakeAccount,
  StakeAccountsResponse,
  StakeState,
} from '../../types';

const TIMEOUT = 15000;

export async function getStakeAccounts(
  networkId: string,
  address: string
): Promise<StakeAccountsResponse> {
  const { data } = await apiClient.get<StakeAccountsResponse>(
    `/v1/${networkId}/account/${address}/stakes`,
    { timeout: TIMEOUT }
  );
  return data;
}

/** SKR staking exists on mainnet only. */
export async function getSkrStake(owner: string): Promise<SkrStakeResponse> {
  const { data } = await apiClient.get<SkrStakeResponse>('/v1/solana-mainnet/skr/stake', {
    params: { owner },
    timeout: TIMEOUT,
  });
  return data;
}
