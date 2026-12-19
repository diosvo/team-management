'use client';

import { useTranslations } from 'next-intl';
import {
  Button,
  CheckboxGroup,
  Fieldset,
  SimpleGrid,
  Span,
  Stack,
} from '@chakra-ui/react';

import { getColor } from '@/utils/helper';
import type { Option, Selection } from '@/types/common';

import { Checkbox } from '@/components/ui/checkbox';

type CheckboxGroupFilterProps = {
  label: string;
  value: Array<string>;
  options: Selection<string>;
  onChange: (value: string[]) => void;
};

type GroupedOptionsProps = Omit<CheckboxGroupFilterProps, 'label'>;

/**
 * Options under their `group` heading. The heading ticks every option under
 * it, and shows a dash when only some are picked. Controlled by hand: a
 * heading inside `CheckboxGroup` would join the group's value.
 */
function GroupedOptions({ value, options, onChange }: GroupedOptionsProps) {
  const picked = new Set(value);
  const set = (values: Array<string>, on: boolean) =>
    onChange(
      on
        ? [...new Set([...value, ...values])]
        : value.filter((item) => !values.includes(item)),
    );

  const sections: Array<{ group?: string; items: Array<Option<string>> }> = [];
  options.forEach((option) => {
    const last = sections.at(-1);
    if (option.group && last?.group === option.group) last.items.push(option);
    else sections.push({ group: option.group, items: [option] });
  });

  const item = ({ label, value: option }: Option<string>) => (
    <Checkbox
      key={option}
      checked={picked.has(option)}
      onCheckedChange={({ checked }) => set([option], checked === true)}
      // A long label wraps inside its column, beside the box
      alignItems="flex-start"
      _checked={{ fontWeight: 'medium' }}
    >
      {label}
    </Checkbox>
  );

  return sections.map(({ group, items }) => {
    if (!group) return items.map(item);

    const values = items.map(({ value: option }) => option);
    const count = values.filter((option) => picked.has(option)).length;
    return (
      <Stack key={group}>
        <Checkbox
          checked={
            count === values.length ? true : count > 0 ? 'indeterminate' : false
          }
          onCheckedChange={() => set(values, count < values.length)}
        >
          <Span fontWeight="medium">{group}</Span>
        </Checkbox>
        {/* Three per line, so columns line up across groups */}
        <SimpleGrid columns={3} columnGap={4} rowGap={2} paddingStart={6}>
          {items.map(item)}
        </SimpleGrid>
      </Stack>
    );
  });
}

export default function CheckboxGroupFilter({
  label,
  value,
  options,
  onChange,
}: CheckboxGroupFilterProps) {
  const t = useTranslations('components.filters');
  const grouped = options.some(({ group }) => group);
  const horizontal = !grouped && options.length <= 3;

  return (
    <Fieldset.Root>
      <CheckboxGroup value={value} onValueChange={onChange}>
        <Fieldset.Legend
          display="flex"
          justifyContent="space-between"
          fontSize="sm"
          whiteSpace="nowrap"
        >
          <Span fontWeight="medium">{label}</Span>
          <Button
            size="2xs"
            variant="ghost"
            colorPalette="red"
            visibility={value.length === 0 ? 'hidden' : 'visible'}
            onClick={() => onChange([])}
          >
            {t('clear')}
          </Button>
        </Fieldset.Legend>
        <Fieldset.Content
          display="flex"
          gap={horizontal ? 6 : 2}
          flexDirection={horizontal ? 'row' : 'column'}
        >
          {grouped ? (
            <GroupedOptions
              value={value}
              options={options}
              onChange={onChange}
            />
          ) : (
            options.map(({ label, value }) => (
              <Checkbox
                key={value}
                value={value}
                _checked={{
                  fontWeight: 'medium',
                  color: getColor(value),
                }}
              >
                {label}
              </Checkbox>
            ))
          )}
        </Fieldset.Content>
      </CheckboxGroup>
    </Fieldset.Root>
  );
}
