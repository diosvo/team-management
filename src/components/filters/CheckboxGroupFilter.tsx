import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Button,
  CheckboxGroup,
  Collapsible,
  Fieldset,
  HStack,
  Input,
  InputGroup,
  Span,
  Stack,
  StackSeparator,
  Text,
  VisuallyHidden,
  Wrap,
} from '@chakra-ui/react';
import { sumBy } from 'es-toolkit';
import { ChevronDown, Search } from 'lucide-react';

import { groupOptions, optionLabel } from '@/utils/filters';
import { normalize } from '@/utils/formatter';
import { getColor } from '@/utils/helper';

import { Checkbox } from '@/components/ui/checkbox';
import type { Selection } from '@/types/common';

import FilterChip from './FilterChip';
import OptionCount from './OptionCount';

type CheckboxGroupFilterProps = {
  label: string;
  value: Array<string>;
  options: Selection<string>;
  onChange: (value: Array<string>) => void;
} & Partial<{
  chips: boolean; // Options as wrapping chips instead of a checkbox list
  searchPlaceholder: string; // Adds a search box over grouped options
}>;

/** Row height that is easy to tap. */
const ROW_PROPS = { minHeight: 10, alignItems: 'center' } as const;

type GroupedOptionsProps = Omit<CheckboxGroupFilterProps, 'label' | 'chips'>;

/** Total of a group; nothing when its options carry no counts. */
const sumCounts = (items: Selection<string>) =>
  items.some(({ count }) => count !== undefined)
    ? sumBy(items, ({ count }) => count ?? 0)
    : undefined;

/** Options grouped by heading: one collapsible row each, partial selection included. */
function GroupedOptions({
  value,
  options,
  onChange,
  searchPlaceholder,
}: GroupedOptionsProps) {
  const t = useTranslations('components.filters');
  const picked = new Set(value);
  const [query, setQuery] = useState('');
  // Pages with a selection start open
  const [opened, setOpened] = useState(() =>
    options.flatMap(({ value: option, group }) =>
      group && picked.has(option) ? [group] : [],
    ),
  );
  const search = normalize(query);
  const shown = options.filter((option) =>
    normalize(optionLabel(option)).includes(search),
  );
  const toggle = (values: Array<string>, on: boolean) =>
    onChange(
      on
        ? [...new Set([...value, ...values])]
        : value.filter((item) => !values.includes(item)),
    );

  const rows = (
    <Stack gap={0} separator={<StackSeparator />}>
      {groupOptions(shown).map(({ group, items }) => {
        const values = items.map((item) => item.value);
        const count = values.filter((option) => picked.has(option)).length;
        const all = count === values.length;

        // Nothing to expand: the page and its only action share the row
        if (!group || items.length === 1) {
          return (
            <Checkbox
              key={values[0]}
              checked={all}
              onCheckedChange={() => toggle(values, !all)}
              {...ROW_PROPS}
              width="full"
              css={{
                '& > [data-part=label]': { display: 'flex', flexGrow: 1 },
              }}
            >
              <Span flexGrow={1}>{optionLabel(items[0]!)}</Span>
              <OptionCount count={items[0]!.count} />
            </Checkbox>
          );
        }

        return (
          <Collapsible.Root
            key={group}
            // Matches always show while searching
            open={search !== '' || opened.includes(group)}
            disabled={search !== ''}
            onOpenChange={({ open }) =>
              setOpened((prev) =>
                open ? [...prev, group] : prev.filter((item) => item !== group),
              )
            }
          >
            <HStack gap={0}>
              <Checkbox
                checked={all || (count > 0 && 'indeterminate')}
                onCheckedChange={() => toggle(values, !all)}
                gap={0}
                {...ROW_PROPS}
              >
                <VisuallyHidden>{group}</VisuallyHidden>
              </Checkbox>
              <Collapsible.Trigger asChild>
                <HStack
                  as="button"
                  flexGrow={1}
                  paddingStart={2}
                  textAlign="start"
                  textStyle="secondary"
                  cursor="pointer"
                  {...ROW_PROPS}
                >
                  <Span flexGrow={1} fontWeight="medium">
                    {group}
                  </Span>
                  {count > 0 && (
                    <Span textStyle="caption" color="cyan.fg">
                      {t('picked', { count, total: values.length })}
                    </Span>
                  )}
                  <OptionCount count={sumCounts(items)} />
                  <Collapsible.Indicator
                    color="fg.muted"
                    transition="transform 0.2s"
                    _open={{ transform: 'rotate(180deg)' }}
                  >
                    <ChevronDown size={16} />
                  </Collapsible.Indicator>
                </HStack>
              </Collapsible.Trigger>
            </HStack>
            <Collapsible.Content>
              <Wrap gap={2} paddingStart={6} paddingBottom={3}>
                {items.map((item) => (
                  <FilterChip
                    key={item.value}
                    checked={picked.has(item.value)}
                    onCheckedChange={({ checked }) =>
                      toggle([item.value], checked === true)
                    }
                  >
                    {item.label}
                    <OptionCount count={item.count} />
                  </FilterChip>
                ))}
              </Wrap>
            </Collapsible.Content>
          </Collapsible.Root>
        );
      })}
    </Stack>
  );

  if (!searchPlaceholder) return rows;

  return (
    <Stack>
      <InputGroup startElement={<Search size={14} />}>
        <Input
          type="search"
          size="sm"
          value={query}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          onChange={(e) => setQuery(e.target.value)}
        />
      </InputGroup>
      {shown.length > 0 ? (
        rows
      ) : (
        <Text textStyle="secondary" color="fg.muted" role="status">
          {t('noMatches')}
        </Text>
      )}
    </Stack>
  );
}

export default function CheckboxGroupFilter({
  label,
  value,
  options,
  onChange,
  chips = false,
  searchPlaceholder,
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
              searchPlaceholder={searchPlaceholder}
            />
          ) : chips ? (
            <Wrap gap={2}>
              {options.map((option) => (
                <FilterChip key={option.value} value={option.value}>
                  {option.label}
                  <OptionCount count={option.count} />
                </FilterChip>
              ))}
            </Wrap>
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
