import type { DateRange } from '@/types/common';

import { normalize } from './formatter';

const sameValue = (a: unknown, b: unknown): boolean => {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    const bSet = new Set(b);
    return a.every((value) => bSet.has(value));
  }
  return a === b;
};

/** Counts filters that differ from defaults, ignoring `page`/`q`; order-insensitive arrays. */
export const countActiveFilters = <T extends Record<string, unknown>>(
  values: T,
  defaults: T,
): number =>
  Object.keys(defaults).filter(
    (key) =>
      !['page', 'q'].includes(key) && !sameValue(values[key], defaults[key]),
  ).length;

type FieldAccessor<T> = keyof T | ((item: T) => unknown);

const read = <T>(item: T, field: FieldAccessor<T>): unknown =>
  typeof field === 'function' ? field(item) : item[field];

type PredicateConfig<T> = Partial<{
  /**
   * Case- and accent-insensitive search; passes when any field includes the query.
   * - A key, or an accessor like `(item) => item.location?.name`.
   */
  search: { query: string; fields: Array<FieldAccessor<T>> };
  /** Multi-select filters, AND-ed; an empty selection is ignored. */
  match: Partial<Record<keyof T, ReadonlyArray<unknown>>>;
  /** Inclusive ISO-day window on a date field, once both ends are set; dateless items excluded. */
  within: { field: FieldAccessor<T>; range: DateRange };
}>;

/** Whether an ISO day falls in the inclusive window; an unset window takes all. */
const isWithin = (value: unknown, { from, to }: DateRange): boolean => {
  if (!from || !to) return true;
  return typeof value === 'string' && value >= from && value <= to;
};

/**
 * Filters items by config:
 * - `search`: case- and accent-insensitive OR
 * - `match`: AND-ed `includes` by property
 */
export function buildPredicate<T>({
  search,
  match,
  within,
}: PredicateConfig<T>) {
  const query = normalize(search?.query ?? '');
  const matchEntries = Object.entries(match ?? {}) as Array<
    [keyof T, ReadonlyArray<unknown>]
  >;

  const matchesQuery = (item: T) =>
    !query ||
    search!.fields.some((field) => {
      const value = read(item, field);
      return typeof value === 'string' && normalize(value).includes(query);
    });
  const matchesWindow = (item: T) =>
    !within || isWithin(read(item, within.field), within.range);
  const matchesSelections = (item: T) =>
    matchEntries.every(
      ([key, selected]) =>
        selected.length === 0 || selected.includes(item[key]),
    );

  return (item: T): boolean =>
    matchesQuery(item) && matchesWindow(item) && matchesSelections(item);
}

export function paginateData<T>(
  data: Array<T>,
  page: number,
  pageSize: number = 10,
): Array<T> {
  const start = (page - 1) * pageSize;
  const end = Math.min(start + pageSize, data.length);

  return data.slice(start, end);
}
