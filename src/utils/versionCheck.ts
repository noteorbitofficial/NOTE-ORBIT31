declare const __APP_BUILD_VERSION__: string;

const RELOAD_GUARD_KEY = 'noteorbit_reloaded_version';
const CHECK_THROTTLE_MS = 60_000;

let lastCheckAt = 0;
let reloadTriggered = false;

export function getCurrentBuildVersion(): string {
  try {
    return typeof __APP_BUILD_VERSION__ === 'string' ? __APP_BUILD_VERSION__ : 'dev';
  } catch {
    return 'dev';
  }
}

function reloadOnceForVersion(targetVersion: string): void {
  if (reloadTriggered) return;
  try {
    const alreadyReloaded = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (alreadyReloaded === targetVersion) {
      return;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, targetVersion);
  } catch {
    // If sessionStorage is unavailable, avoid looping by relying on in-memory flag only
  }
  reloadTriggered = true;
  window.location.reload();
}

export async function checkForNewBuildVersion(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  const currentVersion = getCurrentBuildVersion();
  // Skip version polling in dev mode
  if (!currentVersion || currentVersion === 'dev') return;

  const now = Date.now();
  if (!force && now - lastCheckAt < CHECK_THROTTLE_MS) return;
  lastCheckAt = now;

  try {
    const resp = await fetch(`/version.json?t=${now}`, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return;
    const data = (await resp.json()) as { version?: string };
    if (data.version && data.version !== currentVersion) {
      reloadOnceForVersion(data.version);
    }
  } catch {
    // Ignore transient network errors during background version checks
  }
}

export function initVersionValidation(): () => void {
  if (typeof window === 'undefined') return () => {};

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void checkForNewBuildVersion(false);
    }
  };

  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) {
      void checkForNewBuildVersion(true);
    }
  };

  const onPreloadError = (event: Event) => {
    event.preventDefault();
    const target = `${getCurrentBuildVersion()}_chunk_reload`;
    reloadOnceForVersion(target);
  };

  window.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pageshow', onPageShow);
  window.addEventListener('vite:preloadError', onPreloadError);

  // Schedule a non-blocking check right after initial load completes
  const timer = window.setTimeout(() => {
    void checkForNewBuildVersion(true);
  }, 4_000);

  return () => {
    window.clearTimeout(timer);
    window.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('vite:preloadError', onPreloadError);
  };
}
