export interface StoredUtmParams {
  utm_source: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
}

const UTM_STORAGE_KEY = 'ad';
const MAX_UTM_LENGTH = 100;

/** Treat UTM values as untrusted text: strip control/HTML chars and cap length. */
export function sanitizeUtmValue(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, MAX_UTM_LENGTH);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Capture UTM parameters from the landing URL into sessionStorage
 * before the SPA router changes the URL.
 */
export function captureUtmParams(): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;

    const params = new URLSearchParams(window.location.search);
    const utm_source = sanitizeUtmValue(params.get('utm_source'));
    const utm_campaign = sanitizeUtmValue(params.get('utm_campaign'));
    const utm_content = sanitizeUtmValue(params.get('utm_content'));

    if (!utm_source && !utm_campaign && !utm_content) {
      return;
    }

    const payload: StoredUtmParams = {
      utm_source,
      utm_campaign,
      utm_content,
    };

    window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors in restricted or private browsers
  }
}

/** Read and sanitize stored UTM parameters for attaching to a reservation request. */
export function getStoredUtmParams(): StoredUtmParams | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(UTM_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredUtmParams> | null;
    if (!parsed || typeof parsed !== 'object') return null;

    const utm_source = sanitizeUtmValue(parsed.utm_source);
    const utm_campaign = sanitizeUtmValue(parsed.utm_campaign);
    const utm_content = sanitizeUtmValue(parsed.utm_content);

    if (!utm_source && !utm_campaign && !utm_content) {
      return null;
    }

    return { utm_source, utm_campaign, utm_content };
  } catch {
    return null;
  }
}
