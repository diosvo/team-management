import type { ColorPalette } from '@chakra-ui/react';

import { pluralize } from '@/utils/formatter';

import type { Level, Site } from './types';

/** Name and Chakra color, for badges, chart and text alike. */
type Look = { label: string; color: ColorPalette };
export const SITES: Record<Site, Look> = {
  portal: { label: 'Portal', color: 'green' },
  intro: { label: 'Intro', color: 'blue' },
};
export const LEVELS: Record<Level, Look> = {
  high: { label: 'High', color: 'red' },
  medium: { label: 'Medium', color: 'orange' },
  low: { label: 'Low', color: 'gray' },
};
export const SITE_KEYS: Array<Site> = ['portal', 'intro'];

/** `vi-VN` has digits only, in the order the other reports use. */
const createFormat = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    ...options,
  });
  return (seconds: number) => format.format(new Date(seconds * 1000));
};
const DATE = { day: '2-digit', month: '2-digit' } as const;
const TIME = { hour: '2-digit', minute: '2-digit' } as const;

/** @example 1798273889 → '15:31:29 26/12/2026' */
export const formatDateTime = createFormat({
  ...DATE,
  ...TIME,
  year: 'numeric',
  second: '2-digit',
});
const formatDate = createFormat(DATE);
/** @example 1798273889 → '26/12' */
export const formatDay = (seconds: number) =>
  formatDate(seconds).replace('-', '/');
/** @example 1798273889 → '15:31' */
export const formatHour = createFormat(TIME);

/** fail2ban ends a permanent ban on the last day of year 9999. */
const FOREVER = Date.UTC(9999, 0) / 1000;
/** @example 1798273889 → 'until 15:31:29 26/12/2026' */
export const formatBanEnd = (seconds: number) =>
  seconds > FOREVER ? 'forever' : `until ${formatDateTime(seconds)}`;

const numbers = new Intl.NumberFormat('en-US');
export const formatNumber = (value: number) => numbers.format(value);
/** @example formatCount(1357, 'request') → '1,357 requests' */
export const formatCount = (count: number, noun: string) =>
  pluralize(count, noun).replace(String(count), formatNumber(count));
export const toPercent = (part: number, total: number) =>
  total ? Math.round((part / total) * 100) : 0;
/** @example formatShare(979, 4861) → '20% (979 / 4,861)' */
export const formatShare = (part: number, total: number) =>
  `${toPercent(part, total)}% (${formatNumber(part)} / ${formatNumber(total)})`;

const UNITS: Record<string, string> = { m: 'minute', h: 'hour', d: 'day' };
/** @example '7d' → '7 days' */
export const formatWindow = (window: string) =>
  pluralize(Number.parseInt(window), UNITS[window.slice(-1)] ?? '');

const countries = new Intl.DisplayNames(['en'], { type: 'region' });
const vietnameseCountries = new Intl.DisplayNames(['vi'], { type: 'region' });
/** @example 'BE' → 'Belgium' */
export const toCountryName = (code: string) => countries.of(code) ?? code;
/** For searching. @example 'BE' → 'Bỉ' */
export const toVietnameseCountryName = (code: string) =>
  vietnameseCountries.of(code) ?? code;

/** @example 'VN' → '🇻🇳' */
export const toFlag = (code: string) =>
  String.fromCodePoint(
    ...[...code].map((letter) => 0x1f1a5 + letter.charCodeAt(0)),
  );
