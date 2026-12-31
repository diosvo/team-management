import type { useTranslations } from 'next-intl';
import { addSeconds } from 'date-fns';

import { formatTime } from './datetime';
import { Status } from './response';

const GENERIC_MESSAGE = 'Rate limit exceeded. Please try again later.';

type AuthErrorContext = {
  error: Partial<{ code: string; message: string; statusText: string }>;
  response: { status: number; headers: Headers };
};

type AuthErrorTranslator = ReturnType<typeof useTranslations<'auth.errors'>>;

export function rateLimitMessage(
  headers: Headers,
  t?: AuthErrorTranslator,
): string {
  const seconds = Number(
    headers.get('X-Retry-After') ?? headers.get('Retry-After'),
  );
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return t ? t('rateLimit') : GENERIC_MESSAGE;
  }

  const time = formatTime(addSeconds(new Date(), seconds));
  return t
    ? t('rateLimitRetryAt', { time })
    : `Rate limit exceeded. Retry at ${time}`;
}

/** Sentinel (lib/auth) sends these as plain messages, with no error code. */
const SENTINEL_MESSAGES = {
  'Access from your location is not allowed.': 'geoBlocked',
  'Automated access is not allowed.': 'botDetected',
  'Anonymous connections (VPN, proxy, Tor) are not allowed.':
    'anonymousConnection',
  'Too many attempts. Please try again later.': 'tooManyAttempts',
  'Too many failed attempts. Please try again later.': 'tooManyAttempts',
  'This password has been found in data breaches. Please choose a different password.':
    'compromisedPassword',
  'Login blocked due to suspicious location change.': 'impossibleTravel',
} as const;

export function authErrorMessage(
  { error, response }: AuthErrorContext,
  t?: AuthErrorTranslator,
): string {
  if (response.status === Status.TOO_MANY_REQUESTS) {
    return rateLimitMessage(response.headers, t);
  }
  // better-auth error codes, e.g. `INVALID_EMAIL_OR_PASSWORD`
  if (t && error.code && t.has(error.code as never)) {
    return t(error.code as never);
  }
  const sentinelKey =
    SENTINEL_MESSAGES[error.message as keyof typeof SENTINEL_MESSAGES];
  if (t && sentinelKey) {
    return t(sentinelKey);
  }
  return (
    error.message ||
    error.statusText ||
    (t ? t('generic') : 'Something went wrong.')
  );
}
