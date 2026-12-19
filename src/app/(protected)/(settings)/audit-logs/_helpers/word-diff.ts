import { difference } from 'es-toolkit';
import { unescape } from 'es-toolkit/string';

/** A stored value as plain text: HTML drops its tags, other values their JSON quotes */
export function toText(value: unknown): string {
  if (value == null) return '';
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
 * `text` split into words (spaces kept), each flagged when `other` lacks it.
 * Compares sets of words, not their order: a word that only moved, or that
 * also appears elsewhere in `other`, stays unflagged.
 */
export function markWords(text: string, other: string): Array<WordPart> {
  const words = (value: string) => value.split(/\s+/).filter(Boolean);
  const missing = new Set(difference(words(text), words(other)));

  return text.split(/(\s+)/).map((part) => ({
    text: part,
    changed: missing.has(part),
  }));
}
