/** Decimal places a score is stored with. */
const SCORE_SCALE = 3;

/**
 * A typed score as it is stored and shown.
 * - Accepts a dot or a comma as the decimal separator.
 * - Returns a dot, up to three decimals and no padded zeros.
 * - Returns `''` for a blank and `null` for anything but a number from zero up.
 * @example toScore('11,70'); // '11.7'
 */
export function toScore(value: string): Nullable<string> {
  const text = value.trim().replace(',', '.');
  if (text === '') return '';
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return null;
  return String(Number(Number(text).toFixed(SCORE_SCALE)));
}

/** Key of a player's score for a test type. */
export const scoreKey = (player_id: string, type_id: string) =>
  `${player_id}-${type_id}`;

export type ScoreStatus =
  'unchanged' | 'created' | 'updated' | 'kept' | 'invalid';

/**
 * What saving a typed score does to the saved one.
 * - `created` / `updated`: `score` gets written
 * - `kept`: a cleared input leaves the saved score as is
 */
export function compareScore(
  saved: string | undefined,
  draft: string | undefined,
): { status: ScoreStatus; score: string } {
  const score = draft === undefined ? (saved ?? '') : toScore(draft);

  if (score === null) return { status: 'invalid', score: '' };
  if (score === '') {
    return { status: saved === undefined ? 'unchanged' : 'kept', score };
  }
  if (score === saved) return { status: 'unchanged', score };
  return { status: saved === undefined ? 'created' : 'updated', score };
}
