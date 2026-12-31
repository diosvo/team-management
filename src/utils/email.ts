import { NO_EMAIL_DOMAIN } from './constants';

/** Unique stand-in email: required and unique on the user; swap in the real one later. */
export const placeholderEmail = (): string =>
  `${crypto.randomUUID()}@${NO_EMAIL_DOMAIN}`;

export const isPlaceholderEmail = (email: string): boolean =>
  email.trim().toLowerCase().endsWith(`@${NO_EMAIL_DOMAIN}`);

/** Mail to a reserved `.invalid` domain can never arrive, so never send it. */
export const isDeliverable = (email: string): boolean =>
  !email.trim().toLowerCase().endsWith('.invalid');

/** The email to show, or `null` for a placeholder ("No email"). */
export const visibleEmail = (email: string): Nullable<string> =>
  isPlaceholderEmail(email) ? null : email;
