type FbqFn = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  push?: (...args: unknown[]) => void;
  loaded?: boolean;
  version?: string;
  queue?: unknown[];
};

declare global {
  interface Window {
    fbq?: FbqFn;
    _fbq?: FbqFn;
  }
}

export type AdsConsentState = 'yes' | 'no' | null;
export type ContactMethod = 'phone' | 'whatsapp' | 'telegram' | 'email' | 'form';

export interface TrackableCar {
  id: string | number;
  make?: string;
  model?: string;
  year?: number;
  name?: string;
}

const PIXEL_ID = (import.meta.env.VITE_META_PIXEL_ID || '').trim();
const CONSENT_KEY = 'adsConsent';

let activeCar: TrackableCar | null = null;
let lastTrackedViewContentId: string | null = null;

const consentListeners = new Set<(state: AdsConsentState) => void>();
const openPrefsListeners = new Set<() => void>();

function isAdminRoute(pathname?: string): boolean {
  if (typeof window === 'undefined' && !pathname) return false;
  const path = pathname ?? window.location.pathname;
  return path === '/admin' || path.startsWith('/admin/');
}

function readConsent(): AdsConsentState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const value = window.localStorage.getItem(CONSENT_KEY);
    if (value === 'yes' || value === 'no') return value;
    return null;
  } catch {
    return null;
  }
}

function writeConsent(value: 'yes' | 'no'): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // Ignore storage errors (private mode, restricted in-app browsers)
  }
}

export function getCarContentName(car: TrackableCar): string {
  return car.name?.trim() || [car.make, car.model].filter(Boolean).join(' ').trim();
}

export function buildCarParams(car: TrackableCar): Record<string, unknown> {
  return {
    content_name: getCarContentName(car),
    content_ids: [String(car.id)],
    content_type: 'product',
  };
}

function loadPixel(): void {
  try {
    if (typeof window === 'undefined' || !PIXEL_ID || isAdminRoute() || window.fbq) return;

    const n: FbqFn = function (...args: unknown[]) {
      if (n.callMethod) {
        n.callMethod(...args);
      } else {
        n.queue?.push(args);
      }
    };
    window.fbq = n;
    window._fbq = window._fbq || n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);

    window.fbq('init', PIXEL_ID);
    window.fbq('track', 'PageView');
  } catch {
    // Never break the site if script injection or blockers fail
  }
}

/** Call once when the app starts (after any SPA URL restoration). */
export function startPixel(): void {
  if (readConsent() === 'yes' && !isAdminRoute()) {
    loadPixel();
  }
}

export function getAdsConsent(): AdsConsentState {
  return readConsent();
}

export function subscribeConsent(listener: (state: AdsConsentState) => void): () => void {
  consentListeners.add(listener);
  return () => {
    consentListeners.delete(listener);
  };
}

export function openCookiePreferences(): void {
  openPrefsListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribeOpenCookiePreferences(listener: () => void): () => void {
  openPrefsListeners.add(listener);
  return () => {
    openPrefsListeners.delete(listener);
  };
}

/** Call from the cookie banner when the visitor accepts or refuses ads cookies. */
export function setAdsConsent(accepted: boolean): void {
  const nextState: 'yes' | 'no' = accepted ? 'yes' : 'no';
  writeConsent(nextState);

  consentListeners.forEach((listener) => {
    try {
      listener(nextState);
    } catch {
      // Ignore listener errors
    }
  });

  try {
    if (accepted) {
      if (!isAdminRoute()) {
        if (!window.fbq) {
          loadPixel();
        } else {
          window.fbq('consent', 'grant');
        }
      }
      if (activeCar && lastTrackedViewContentId !== String(activeCar.id)) {
        trackViewContent(activeCar);
      }
    } else {
      window.fbq?.('consent', 'revoke');
    }
  } catch {
    // Never break the site
  }
}

/** Shared safe event sender. Does nothing until consent is granted. */
export function track(event: string, params?: Record<string, unknown>, eventID?: string): void {
  try {
    if (typeof window === 'undefined' || isAdminRoute() || readConsent() !== 'yes' || !window.fbq) {
      return;
    }
    if (eventID) {
      window.fbq('track', event, params || {}, { eventID });
    } else {
      window.fbq('track', event, params || {});
    }
  } catch {
    // Never break the site
  }
}

export function setActiveCar(car: TrackableCar | null): void {
  activeCar = car;
  if (car === null) {
    lastTrackedViewContentId = null;
  }
}

export function trackViewContent(car: TrackableCar): void {
  if (!car?.id) return;
  const carId = String(car.id);
  if (typeof window === 'undefined' || isAdminRoute() || readConsent() !== 'yes' || !window.fbq) {
    return;
  }
  if (lastTrackedViewContentId === carId) return;
  lastTrackedViewContentId = carId;
  track('ViewContent', buildCarParams(car));
}

export function trackLead(car: TrackableCar, requestId?: string): void {
  const eventID = requestId
    ? `lead-${requestId}`
    : typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `lead-${crypto.randomUUID()}`
      : undefined;
  track('Lead', buildCarParams(car), eventID);
}

export function trackContact(method: ContactMethod, car?: TrackableCar | null): void {
  if (isAdminRoute()) return;
  const params: Record<string, unknown> = { method };
  const targetCar =
    car ??
    (method !== 'form' &&
    typeof window !== 'undefined' &&
    /^\/cars\/[^/]+/.test(window.location.pathname)
      ? activeCar
      : null);

  if (targetCar) {
    params.content_name = getCarContentName(targetCar);
  }
  track('Contact', params);
}
