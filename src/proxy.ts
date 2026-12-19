import { type NextRequest, NextResponse } from 'next/server';
import { getCookieCache, getSessionCookie } from 'better-auth/cookies';

import { COOKIE } from '@/utils/constants';
import { Resource, type UserRole } from '@/utils/enum';
import { Status } from '@/utils/response';

import {
  AUTH_ROUTES,
  DEFAULT_LOGIN_REDIRECT,
  LOGIN_PATH,
  PUBLIC_ROUTES,
} from '@/routes';

import { docsUrl, i18n, parseDocsPath } from './app/docs/_lib/i18n';
import { can } from './utils/permissions';

/**
 * Resolves a pathname to its `Resource` by prefix.
 * @example `/periodic-testing/add-result` → `periodic-testing`
 */
function resolveResource(pathname: string) {
  for (const resource of Object.values(Resource)) {
    if (pathname.startsWith(`/${resource}`)) {
      return resource;
    }
  }
  return undefined;
}

/** Returns whether the session cache uses the secure cookie prefix. */
function secureCookies() {
  const baseURL = process.env.BETTER_AUTH_URL;
  return baseURL ? baseURL.startsWith('https://') : undefined;
}

/** `sgr.session_token`, `__Secure-sgr.session_data`, chunks like `.0`, ... */
const SESSION_COOKIE = new RegExp(
  `^(__Secure-)?${COOKIE.prefix}\\.session_(token|data)(\\.\\d+)?$`,
);

/** Expires the session cookies, ending a `/login` ↔ dashboard loop on a stale cache. */
function clearSessionCookies(req: NextRequest, res: NextResponse) {
  for (const { name } of req.cookies.getAll()) {
    if (!SESSION_COOKIE.test(name)) continue;
    res.cookies.set(name, '', {
      path: '/',
      maxAge: 0,
      secure: name.startsWith('__Secure-'),
    });
  }
  return res;
}

/**
 * Docs live at `src/app/docs/[lang]`, English unprefixed:
 * - `/docs/roster` serves `/docs/en/roster`; `/docs/vi/roster` as-is.
 * - `/docs/en/...` redirects to the unprefixed URL.
 */
function handleDocs(
  req: NextRequest,
  docs: NonNullable<ReturnType<typeof parseDocsPath>>,
) {
  if (!docs.explicit) {
    const url = new URL(req.nextUrl);
    url.pathname = `/docs/${i18n.defaultLanguage}${req.nextUrl.pathname.slice('/docs'.length)}`;
    return NextResponse.rewrite(url);
  }

  if (docs.lang === i18n.defaultLanguage) {
    const url = new URL(req.nextUrl);
    url.pathname = docsUrl(docs.slugs, docs.lang);
    return NextResponse.redirect(url, Status.PERMANENT_REDIRECT);
  }

  return NextResponse.next();
}

export default async function proxy(req: NextRequest) {
  // Server actions own their own auth via `withAuth`
  if (req.headers.has('next-action')) {
    return NextResponse.next();
  }

  const currentPath = req.nextUrl.pathname;

  // Docs are public and need no session; they only need the language rewrite.
  const docs = parseDocsPath(currentPath);
  if (docs) return handleDocs(req, docs);
  const isProtectedRoute = !PUBLIC_ROUTES.has(currentPath);
  const isAuthRoute = AUTH_ROUTES.add('/').has(currentPath);

  const redirectTo = (path: string) =>
    NextResponse.redirect(new URL(path, req.nextUrl));

  // Fast check: Cookie read only, no DB (always GET/navigation request)
  const sessionCookie = getSessionCookie(req, { cookiePrefix: COOKIE.prefix });
  const isLoggedIn = !!sessionCookie;

  // Fast redirect: no cookie
  if (!isLoggedIn && isProtectedRoute) {
    return redirectTo(LOGIN_PATH);
  }

  // Fast redirect: Cookie exists and on auth route
  if (isLoggedIn && isAuthRoute) {
    return redirectTo(DEFAULT_LOGIN_REDIRECT);
  }

  if (isLoggedIn && isProtectedRoute) {
    // Full validation: Cookie cache read + Protected route
    const session = await getCookieCache(req, {
      cookiePrefix: COOKIE.prefix,
      isSecure: secureCookies(),
      strategy: COOKIE.strategy,
    });

    if (!session) {
      // Cookie still present but its cache is invalid: sign out locally
      return clearSessionCookies(req, redirectTo(LOGIN_PATH));
    }

    const resource = resolveResource(currentPath);

    if (resource) {
      const role = session.user.role as UserRole;

      if (!can(role, resource, 'view')) {
        return redirectTo('/forbidden');
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Matches every path except:
     * - api (API routes)
     * - llms (markdown exports of the docs)
     * - _next/static, _next/image
     * - static assets (png, svg, ico, etc.)
     */
    '/((?!api|llms|_next/static|_next/image|.*\\.(?:png|svg|jpg|jpeg|gif|ico|webp)$).*)',
  ],
};
