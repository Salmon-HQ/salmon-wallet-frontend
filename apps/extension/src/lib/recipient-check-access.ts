/**
 * The extension's side of Noventia's recipient check: the browser permission
 * for `https://core.noventia.app/*`.
 *
 * The host is an optional permission (`optional_host_permissions`, and
 * `optional_permissions` on Firefox MV2), so an update never asks every user
 * for it. It is asked for the first time a review would run the check, from
 * the tap that opens the review: a browser shows its prompt only during a
 * user gesture, so `request` reaches `permissions.request` without awaiting
 * anything first. The prompt is shown once: an answer, yes or no, is
 * remembered in `storage.local`, and a declined check stays off.
 */
import { browser } from 'wxt/browser';
import { NOVENTIA_API_HOST_PATTERN, type RecipientCheckAccess } from '@salmon/shared';

const ASKED_KEY = 'noventiaRecipientCheckAsked';

/** The parts of the browser API this reads; tests hand in their own. */
export interface RecipientCheckAccessApi {
  permissions: {
    contains: (permissions: { origins: string[] }) => Promise<boolean>;
    request: (permissions: { origins: string[] }) => Promise<boolean>;
  };
  storage: {
    local: {
      get: (key: string) => Promise<Record<string, unknown>>;
      set: (items: Record<string, unknown>) => Promise<void>;
    };
  };
}

export function createRecipientCheckAccess(
  api: RecipientCheckAccessApi = browser as unknown as RecipientCheckAccessApi
): RecipientCheckAccess {
  const permission = { origins: [NOVENTIA_API_HOST_PATTERN] };
  // Unknown until storage answers; while unknown, nothing prompts.
  let asked: boolean | null = null;
  api.storage.local.get(ASKED_KEY).then(
    (items) => {
      asked = items[ASKED_KEY] === true;
    },
    () => {
      asked = null;
    }
  );

  const granted = () => api.permissions.contains(permission).catch(() => false);

  return {
    granted,
    request: () => {
      if (asked !== false) return granted();
      asked = true;
      let answer: Promise<boolean>;
      try {
        answer = api.permissions.request(permission);
      } catch {
        answer = Promise.reject(new Error('permissions.request threw'));
      }
      return answer.then(
        (yes) => {
          void api.storage.local.set({ [ASKED_KEY]: true }).catch(() => undefined);
          return yes;
        },
        // Refused without a prompt (no gesture): nothing was asked, so the
        // next tap may ask.
        () => {
          asked = false;
          return false;
        }
      );
    },
  };
}
