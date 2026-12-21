import { initStorage, initStash, setApiPlatform } from '@salmon/shared';
import { startExtensionAnalytics } from './analytics';

/** Starts what every extension page needs before its app module loads. */
export function startExtensionRuntime(): void {
  // Storage with the Chrome extension adapter.
  initStorage({ platform: 'extension' });
  // Session data, kept by the background worker.
  initStash('extension');
  // The backend's availability gate reads the platform on every request (spec 018).
  setApiPlatform('extension');
  // Anonymous, opt-in usage analytics (no events until the user opts in).
  startExtensionAnalytics();
}
