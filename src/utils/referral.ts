/** Referral code capture. The cookie lasts 30 days and is read again at checkout. */

import { api } from '@/services/apiClient';

const COOKIE_NAME = 'skilltree_ref';
const MAX_AGE = 60 * 60 * 24 * 30;

export function setRefCookie(code: string) {
  const clean = code.trim().slice(0, 32);
  if (!clean) return;
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(clean)}; path=/; max-age=${MAX_AGE}; SameSite=Lax`;
}

export function getRefCookie(): string | null {
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${COOKIE_NAME}=`));
  if (!match) return null;
  try {
    return decodeURIComponent(match.split('=')[1]);
  } catch {
    return null;
  }
}

export function clearRefCookie() {
  document.cookie = `${COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
}

/**
 * Record the landing click in the API so affiliate click-through stats are real.
 * Attribution is still decided by the code sent when the order is placed.
 */
export async function recordReferralClick(code: string, productSlug?: string) {
  const clean = code.trim().slice(0, 32);
  if (!clean) return;
  try {
    await api.post('/referral/click', { code: clean, productSlug });
  } catch {
    // An unknown or inactive code must never break the public site experience.
  }
}

/** On first visit, capture ?ref=CODE and remove it from the address bar. */
export function captureRefFromUrl() {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const code = url.searchParams.get('ref');
  if (!code) return;
  setRefCookie(code);
  // A product link also counts toward that product's clicks.
  void recordReferralClick(code, url.pathname.match(/^\/shop\/([^/]+)/)?.[1]);
  url.searchParams.delete('ref');
  window.history.replaceState({}, document.title, `${url.pathname}${url.hash}`);
}
