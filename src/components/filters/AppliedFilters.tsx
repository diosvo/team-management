import { useTranslations } from 'next-intl';
import { Button, Wrap } from '@chakra-ui/react';
import { X } from 'lucide-react';

import { groupOptions, optionLabel } from '@/utils/filters';

import type { Selection } from '@/types/common';

type AppliedFiltersProps = {
  filters: Array<{
    key: string;
    options: Selection<string>;
    value: Array<string>;
  }>;
  onChange: (key: string, value: Array<string>) => void;
  onReset: () => void;
};

/** One chip per picked option; a group picked in full gets a single chip. */
function toChips(options: Selection<string>, value: Array<string>) {
  return groupOptions(options).flatMap(({ group, items }) => {
    const picked = items.filter((item) => value.includes(item.value));
    if (group && items.length > 1 && picked.length === items.length)
      return [{ label: group, values: items.map((item) => item.value) }];
    return picked.map((item) => ({
      label: optionLabel(item),
      values: [item.value],
    }));
  });
}

/** What the table is filtered by, removable without opening the drawer. */
export default function AppliedFilters({
  filters,
  onChange,
  onReset,
}: AppliedFiltersProps) {
  const t = useTranslations('components.filters');
  const chips = filters.flatMap(({ key, options, value }) =>
    toChips(options, value).map((chip) => ({ ...chip, key, value })),
  );

  if (chips.length === 0) return null;

  return (
    <Wrap gap={2} align="center">
      {chips.map(({ key, label, value, values }) => (
        <Button
          key={`${key}:${values[0]}`}
          size="xs"
          variant="outline"
          borderRadius="full"
          aria-label={t('remove', { label })}
          onClick={() =>
            onChange(
              key,
              value.filter((item) => !values.includes(item)),
            )
          }
        >
          {label}
          <X />
        </Button>
      ))}
      <Button size="xs" variant="ghost" colorPalette="red" onClick={onReset}>
        {t('resetAll')}
      </Button>
    </Wrap>
  );
}
