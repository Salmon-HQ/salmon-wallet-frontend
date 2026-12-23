/** The Web Locks name every read-modify-write of the stored wallets holds. */
const VAULT_WRITE_LOCK = 'salmon-vault-write';

let vaultWriteQueue: Promise<unknown> = Promise.resolve();

interface LockManagerLike {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

/**
 * Runs one read-modify-write of the stored wallets with no other running.
 *
 * The extension's wallet windows share one storage, and the Web Locks API
 * (`navigator.locks`) makes each wait for the others: a lock is held by name
 * across every document of the extension's origin. React Native has no such
 * API, and one app runs one JS runtime, so there the writes queue in it.
 */
export function withVaultWriteLock<T>(write: () => Promise<T>): Promise<T> {
  const locks = (globalThis as { navigator?: { locks?: LockManagerLike } }).navigator?.locks;
  if (typeof locks?.request === 'function') return locks.request(VAULT_WRITE_LOCK, write);
  const run = vaultWriteQueue.then(write, write);
  vaultWriteQueue = run.catch(() => undefined);
  return run;
}
