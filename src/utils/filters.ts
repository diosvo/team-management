import type { DateRange, Option, Selection } from '@/types/common';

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

/** Splits options into runs that share a heading. */
export function groupOptions(options: Selection<string>) {
  const sections: Array<{ group?: string; items: Selection<string> }> = [];
  options.forEach((option) => {
    const last = sections.at(-1);
    if (option.group && last?.group === option.group) last.items.push(option);
    else sections.push({ group: option.group, items: [option] });
  });
  return sections;
}

/** Label that stands on its own, _e.g.,_ `Matches · Create` */
export const optionLabel = ({ group, label }: Option<string>) =>
  group ? `${group} · ${label}` : label;

type FieldAccessor<T> = keyof T | ((item: T) => unknown);

const read = <T>(item: T, field: FieldAccessor<T>): unknown =>
  typeof field === 'function' ? field(item) : item[field];

interface PredicateConfig<T> {
  /**
   * Case-insensitive search; passes when any field includes the query.
   * - A key, or an accessor like `(item) => item.location?.name`.
   */
  search?: { query: string; fields: Array<FieldAccessor<T>> };
  /** Multi-select filters, AND-ed; an empty selection is ignored. */
  match?: Partial<Record<keyof T, ReadonlyArray<unknown>>>;
  /** Inclusive ISO-day window on a date field, once both ends are set; dateless items excluded. */
  within?: { field: FieldAccessor<T>; range: DateRange };
}

/**
 * Filters items by config:
 * - `search`: case-insensitive OR
 * - `match`: AND-ed `includes` by property
 */
export function buildPredicate<T>({
  search,
  match,
  within,
}: PredicateConfig<T>) {
  const query = search?.query.trim().toLowerCase() ?? '';
  const matchEntries = Object.entries(match ?? {}) as Array<
    [keyof T, ReadonlyArray<unknown>]
  >;

  return (item: T): boolean => {
    if (query) {
      const matched = search!.fields.some((field) => {
        const value = read(item, field);
        return typeof value === 'string' && value.toLowerCase().includes(query);
      });
      if (!matched) return false;
    }

    if (within?.range.from && within.range.to) {
      const value = read(item, within.field);
      if (
        typeof value !== 'string' ||
        value < within.range.from ||
        value > within.range.to
      )
        return false;
    }

    return matchEntries.every(
      ([key, selected]) =>
        selected.length === 0 || selected.includes(item[key]),
    );
  };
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
