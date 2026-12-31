import { difference, isNil } from 'es-toolkit';
import { unescape } from 'es-toolkit/string';

/** Converts a stored value to plain text. */
export function toText(value: unknown): string {
  if (isNil(value)) return '';
  if (typeof value !== 'string') return JSON.stringify(value);

  return unescape(
    value
      // Keep blocks apart once their tags are gone
      .replace(/<\/(p|li|h[1-6]|blockquote)>|<br\s*\/?>/gi, ' ')
      .replace(/<[^>]*>/g, '')
      .replaceAll('&nbsp;', ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

export type WordPart = { text: string; changed: boolean };

/**
 * Splits `text` into words, preserving whitespace.
 * - Flags words missing from `other`.
 * - Compares word sets, ignoring order and repeated occurrences.
 */
export function markWords(text: string, other: string): Array<WordPart> {
  const words = (value: string) => value.split(/\s+/).filter(Boolean);
  const missing = new Set(difference(words(text), words(other)));

  return text.split(/(\s+)/).map((part) => ({
    text: part,
    changed: missing.has(part),
  }));
}
