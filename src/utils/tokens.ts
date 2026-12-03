import type { Tokens } from '@/types';

const ACCESS_KEY = 'skilltree_access_token';
const REFRESH_KEY = 'skilltree_refresh_token';

/** Small wrapper so the rest of the app never touches localStorage keys directly. */
export const tokenStorage = {
  getAccess: () => localStorage.getItem(ACCESS_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  set(tokens: Tokens) {
    localStorage.setItem(ACCESS_KEY, tokens.accessToken);
    localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
  /** Demo mock tokens look like `mock.<userId>.<timestamp>`. */
  mockUserId(): string | null {
    const token = this.getAccess();
    if (!token?.startsWith('mock.')) return null;
    return token.split('.')[1] || null;
  },
};
