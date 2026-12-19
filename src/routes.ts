/** The login page path. */
export const LOGIN_PATH = '/login';

/** Authentication routes. */
export const AUTH_ROUTES = new Set([
  LOGIN_PATH,
  '/forgot-password',
  '/new-password',
]);

/** Routes open to the public, no sign-in needed. */
export const PUBLIC_ROUTES = new Set([...AUTH_ROUTES]);

/** Where sign-in redirects by default. */
export const DEFAULT_LOGIN_REDIRECT = '/dashboard' as const;
