export type GoogleMapsFailure = 'load' | 'authorization' | 'timeout';

export class GoogleMapsLoadError extends Error {
  constructor(public readonly reason: GoogleMapsFailure) {
    super('The satellite map could not be opened.');
    this.name = 'GoogleMapsLoadError';
  }
}

declare global {
  interface Window {
    gm_authFailure?: () => void;
    __stormGoogleMapsReady?: () => void;
  }
}

let libraryPromise: Promise<google.maps.MapsLibrary> | null = null;
let configuredKey: string | null = null;
let authorizationFailed = false;
let authorizationInstalled = false;
const authorizationListeners = new Set<() => void>();

function observeAuthorizationFailure() {
  if (authorizationInstalled) return;
  authorizationInstalled = true;
  const previous = window.gm_authFailure;
  window.gm_authFailure = () => {
    authorizationFailed = true;
    for (const listener of authorizationListeners) listener();
    previous?.();
  };
}

export function subscribeGoogleMapsAuthorizationFailure(listener: () => void) {
  observeAuthorizationFailure();
  authorizationListeners.add(listener);
  if (authorizationFailed) queueMicrotask(listener);
  return () => {
    authorizationListeners.delete(listener);
  };
}

/** Load the official SDK once, only when the post-capture map is actually requested. */
export function loadGoogleMaps(apiKey: string): Promise<google.maps.MapsLibrary> {
  if (typeof window === 'undefined' || !apiKey.trim())
    return Promise.reject(new GoogleMapsLoadError('load'));
  if (configuredKey && configuredKey !== apiKey)
    return Promise.reject(new GoogleMapsLoadError('authorization'));
  if (authorizationFailed) return Promise.reject(new GoogleMapsLoadError('authorization'));
  if (libraryPromise) return libraryPromise;
  configuredKey = apiKey;
  observeAuthorizationFailure();

  libraryPromise = new Promise<google.maps.MapsLibrary>((resolve, reject) => {
    const timeout = window.setTimeout(() => fail('timeout'), 15_000);
    let settled = false;
    const unsubscribe = subscribeGoogleMapsAuthorizationFailure(() => fail('authorization'));
    function fail(reason: GoogleMapsFailure) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      unsubscribe();
      reject(new GoogleMapsLoadError(reason));
    }
    async function ready() {
      if (settled) return;
      try {
        const library = (await google.maps.importLibrary('maps')) as google.maps.MapsLibrary;
        if (settled) return;
        if (authorizationFailed) return fail('authorization');
        settled = true;
        window.clearTimeout(timeout);
        unsubscribe();
        resolve(library);
      } catch {
        fail('load');
      }
    }
    if (typeof google !== 'undefined' && typeof google.maps?.importLibrary === 'function') {
      void ready();
      return;
    }

    window.__stormGoogleMapsReady = () => void ready();
    const parameters = new URLSearchParams({
      key: apiKey,
      loading: 'async',
      callback: '__stormGoogleMapsReady',
      v: 'quarterly',
      language: 'en',
      region: 'US',
      auth_referrer_policy: 'origin',
    });
    const script = document.createElement('script');
    script.id = 'storm-google-maps-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?${parameters}`;
    script.async = true;
    const nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce;
    if (nonce) script.nonce = nonce;
    script.onerror = () => fail('load');
    document.head.append(script);
  });
  return libraryPromise;
}
