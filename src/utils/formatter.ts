import { deburr, words } from 'es-toolkit';

/**
 * Unit label: hidden at 0, words pluralized, symbols as-is.
 * @example formatValueUnit(3, 'game'); // 'games'
 */
export function formatValueUnit(count: number, unit: string): Nullable<string> {
  if (!/^[a-z]+$/i.test(unit)) return unit;
  if (count === 0) return null;
  return count > 1 && !unit.endsWith('s') ? `${unit}s` : unit;
}

/** @example pluralize(3, 'match'); // '3 matches' */
export function pluralize(count: number, noun: string): string {
  if (count === 1) return `${count} ${noun}`;
  const suffix = /(s|x|z|ch|sh)$/i.test(noun) ? 'es' : 's';
  return `${count} ${noun}${suffix}`;
}

/**
 * Title Case for snake_case or kebab-case.
 * @example toLabel('team-rule'); // 'Team Rule'
 */
export function toLabel(value: string): string {
  return value
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Lowercases, collapses spaces, strips accents (and `đ`): "doi hinh" matches "Đội hình". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/** Comparable name: no accents (đ → d), lower case, words sorted. */
export const normalizeName = (name: Nullish<string>): string =>
  words(deburr(name ?? '').toLowerCase())
    .sort()
    .join(' ');

/**
 * Hides all but the last 4 characters of an ID number.
 * @example maskId('079123451219'); // '********1219'
 */
export function maskId(id: string): string {
  return id.length > 4 ? `${'*'.repeat(id.length - 4)}${id.slice(-4)}` : id;
}
