/**
 * The browser permission behind Noventia's recipient check: optional, asked
 * for once, from the tap that opens the review, and never asked again after
 * an answer.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { NOVENTIA_API_HOST_PATTERN } from '@salmon/shared';

import { createRecipientCheckAccess, type RecipientCheckAccessApi } from './recipient-check-access';

const ORIGINS = { origins: [NOVENTIA_API_HOST_PATTERN] };

function fakeApi({
  stored = {} as Record<string, unknown>,
  storageAnswers = true,
  held = false,
  answer = true as boolean | 'refused',
} = {}) {
  const api = {
    permissions: {
      contains: vi.fn(async () => held),
      request: vi.fn(() =>
        answer === 'refused'
          ? Promise.reject(new Error('This function must be called during a user gesture'))
          : Promise.resolve(answer)
      ),
    },
    storage: {
      local: {
        get: vi.fn(() => (storageAnswers ? Promise.resolve(stored) : new Promise<never>(() => {}))),
        set: vi.fn(async () => undefined),
      },
    },
  } satisfies RecipientCheckAccessApi;
  return api;
}

/** Lets the stored answer be read. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createRecipientCheckAccess', () => {
  it('asks the browser from inside the tap, before anything is awaited', async () => {
    const api = fakeApi();
    const access = createRecipientCheckAccess(api);
    await settle();

    const answer = access.request();
    // Synchronously: a prompt is shown only during the user gesture.
    expect(api.permissions.request).toHaveBeenCalledWith(ORIGINS);
    await expect(answer).resolves.toBe(true);
    expect(api.storage.local.set).toHaveBeenCalledWith({ noventiaRecipientCheckAsked: true });
  });

  it('asks once: after an answer, it only reads what the browser holds', async () => {
    const api = fakeApi({ answer: false });
    const access = createRecipientCheckAccess(api);
    await settle();

    await expect(access.request()).resolves.toBe(false);
    await expect(access.request()).resolves.toBe(false);
    expect(api.permissions.request).toHaveBeenCalledTimes(1);
    expect(api.permissions.contains).toHaveBeenCalledWith(ORIGINS);
  });

  it('never asks again once an earlier session has asked', async () => {
    const api = fakeApi({ stored: { noventiaRecipientCheckAsked: true }, held: true });
    const access = createRecipientCheckAccess(api);
    await settle();

    await expect(access.request()).resolves.toBe(true);
    expect(api.permissions.request).not.toHaveBeenCalled();
  });

  it('never prompts before it knows whether it asked already', async () => {
    const api = fakeApi({ storageAnswers: false });
    const access = createRecipientCheckAccess(api);

    await expect(access.request()).resolves.toBe(false);
    expect(api.permissions.request).not.toHaveBeenCalled();
  });

  it('may ask on the next tap when the browser refused to prompt (no gesture)', async () => {
    const api = fakeApi({ answer: 'refused' });
    const access = createRecipientCheckAccess(api);
    await settle();

    await expect(access.request()).resolves.toBe(false);
    expect(api.storage.local.set).not.toHaveBeenCalled();
    await expect(access.request()).resolves.toBe(false);
    expect(api.permissions.request).toHaveBeenCalledTimes(2);
  });

  it('reads the permission without prompting, and a failed read is a no', async () => {
    const api = fakeApi({ held: true });
    const access = createRecipientCheckAccess(api);
    await expect(access.granted()).resolves.toBe(true);

    api.permissions.contains.mockRejectedValueOnce(new Error('gone'));
    await expect(access.granted()).resolves.toBe(false);
    expect(api.permissions.request).not.toHaveBeenCalled();
  });

  it('the manifest makes the same host optional, on Chrome and on Firefox', () => {
    const config = readFileSync(path.resolve(__dirname, '../../wxt.config.ts'), 'utf8');
    expect(config).toContain(`optional_host_permissions: ['${NOVENTIA_API_HOST_PATTERN}']`);
    expect(config).toContain(`optional_permissions: ['${NOVENTIA_API_HOST_PATTERN}']`);
    expect(config).not.toMatch(/(?<!optional_)host_permissions: \[[^\]]*core\.noventia\.app/);
  });
});
