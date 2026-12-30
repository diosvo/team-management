import { type Messages, useLocale, useTranslations } from 'next-intl';

import { TestTypeUnit } from '@/utils/enum';

import type { Selection } from '@/types/common';

type Enums = Messages['enums'];
export type EnumGroup = Exclude<keyof Enums, `${string}Hint` | 'all'>;

/** Minimal shape shared by `useTranslations('enums')` and `getTranslations('enums')` */
type EnumTranslator = {
  (key: never): string;
  has(key: never): boolean;
};

/** Enum value label, e.g. `enumLabel(t, 'userRole', 'coach')` → "Coach"; raw value if missing. */
export function enumLabel(
  t: EnumTranslator,
  group: EnumGroup,
  value: Nullish<string | boolean>,
): string {
  if (value == null) return '-';
  const key = `${group}.${value}` as never;
  return t.has(key) ? t(key) : String(value);
}

/**
 * Full enum name from `<group>Hint`, e.g. `power_forward` → "Power Forward" (label "PF").
 * - Falls back to `enumLabel`.
 */
export function enumFullLabel(
  t: EnumTranslator,
  group: EnumGroup,
  value: Nullish<string | boolean>,
): string {
  const hint = `${group}Hint.${value}` as never;
  return value != null && t.has(hint) ? t(hint) : enumLabel(t, group, value);
}

/** Translates `label`/`description` of a constant `Selection` by its values. */
export function translateSelection<T>(
  t: EnumTranslator,
  selection: Selection<T>,
  group: EnumGroup,
): Selection<T> {
  return selection.map((option) => {
    const hint = `${group}Hint.${option.value}` as never;
    return {
      ...option,
      label: enumLabel(t, group, String(option.value)),
      description: t.has(hint) ? t(hint) : option.description,
    };
  });
}

/** Client/server component hook for `translateSelection` */
export function useSelection<T>(selection: Selection<T>, group: EnumGroup) {
  const t = useTranslations('enums');
  return translateSelection(t, selection, group);
}

/**
 * Test unit as shown next to a value, in the reader's language.
 * @example unitLabel('reps'); // 'reps' (en), 'lần' (vi)
 * @example unitLabel('percent'); // '%'
 */
export function useUnitLabel() {
  const t = useTranslations('enums');
  const locale = useLocale();
  return (unit: Nullish<string>): string => {
    if (!unit) return '';
    if (unit === TestTypeUnit.PERCENT) return '%';
    return enumLabel(t, 'testTypeUnit', unit).toLocaleLowerCase(locale);
  };
}
