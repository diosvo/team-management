/** The login page path. */
export const LOGIN_PATH = '/login';

/** Sign-in routes; signed-in users are sent to the dashboard. */
export const AUTH_ROUTES = new Set([LOGIN_PATH, '/forgot-password']);

/** Routes open to the public; `/new-password` also opens while signed in. */
export const PUBLIC_ROUTES = new Set([...AUTH_ROUTES, '/new-password']);

/** Where sign-in redirects by default. */
export const DEFAULT_LOGIN_REDIRECT = '/dashboard' as const;
