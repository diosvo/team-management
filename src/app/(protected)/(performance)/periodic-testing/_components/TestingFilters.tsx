'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { createListCollection, HStack, Portal, Select } from '@chakra-ui/react';
import { CalendarSearch } from 'lucide-react';

import { formatDate } from '@/utils/datetime';

import { usePeriodicTestingFilters } from '@/lib/nuqs';

import Filters from '@/components/filters/Filters';

export default function TestingFilters({
  dates,
  date,
}: {
  dates: Array<string>;
  date: string; // The day on screen, also when the URL has none
}) {
  const t = useTranslations('common');
  const [values, setSearchParams] = usePeriodicTestingFilters();
  const disabled = dates.length === 0;

  const dateCollection = useMemo(
    () =>
      createListCollection({
        items: dates.map((value) => ({ label: formatDate(value), value })),
      }),
    [dates],
  );

  const currentDate = values.date || date;

  return (
    <Filters
      filters={[]}
      values={values}
      defaults={usePeriodicTestingFilters.defaults}
      disabled={disabled}
      onApply={(next) => setSearchParams({ ...next, page: 1 })}
      actions={
        <Select.Root
          collection={dateCollection}
          minWidth={36}
          flexShrink={0}
          width="max-content"
          disabled={disabled}
          size={{ base: 'sm', md: 'md' }}
          value={currentDate ? [currentDate] : []}
          onValueChange={({ value }) =>
            setSearchParams(
              { date: value[0], type: [], page: 1 },
              { shallow: false },
            )
          }
        >
          <Select.HiddenSelect />
          <Select.Control>
            <Select.Trigger>
              <HStack>
                <CalendarSearch size={16} />
                <Select.ValueText placeholder={t('date')} />
              </HStack>
            </Select.Trigger>
            <Select.IndicatorGroup>
              <Select.Indicator />
            </Select.IndicatorGroup>
          </Select.Control>
          <Portal>
            <Select.Positioner>
              <Select.Content>
                {dateCollection.items.map((item) => (
                  <Select.Item item={item} key={item.value}>
                    {item.label}
                    <Select.ItemIndicator />
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Positioner>
          </Portal>
        </Select.Root>
      }
    />
  );
}
