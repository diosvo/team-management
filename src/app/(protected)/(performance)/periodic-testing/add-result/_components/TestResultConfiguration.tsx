'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Button, HStack, Span, Text, VStack } from '@chakra-ui/react';

import { ESTABLISHED_DATE } from '@/utils/constants';
import { formatDate } from '@/utils/datetime';

import { getTestTypes } from '@/actions/test-type';
import DatePicker from '@/components/date-picker/DatePicker';
import SearchableSelect from '@/components/SearchableSelect';
import { Field } from '@/components/ui/field';
import { PlayerSelectionWithActions } from '@/components/user/PlayerSelection';
import { enumLabel } from '@/i18n/enums';
import type {
  TestConfigurationSelection,
  TestTypeOption,
} from '@/types/periodic-testing';

/** How many of the latest test dates to offer as shortcuts. */
const RECENT_DATES = 5;

type TestResultConfigurationProps = {
  dates: Array<string>; // Dates with results, newest first
  selection: TestConfigurationSelection;
  setSelection: React.Dispatch<
    React.SetStateAction<TestConfigurationSelection>
  >;
};

export default function TestResultConfiguration({
  dates,
  selection,
  setSelection,
}: TestResultConfigurationProps) {
  const t = useTranslations('periodicTesting.addResult');
  const tEnums = useTranslations('enums');
  const locale = useLocale();
  const { players, types, date: current } = selection;

  const setDate = (date: string) => setSelection((prev) => ({ ...prev, date }));

  return (
    <VStack gap={4}>
      <PlayerSelectionWithActions
        selection={players}
        selectedLabel={
          players.length ? t('playerCount', { count: players.length }) : ''
        }
        onSelectionChange={(selected) =>
          setSelection((prev) => ({
            ...prev,
            players: selected,
          }))
        }
      />
      <SearchableSelect<TestTypeOption>
        multiple={true}
        label="types"
        action={getTestTypes}
        maxItems={5}
        // The list is cached per tab: refetch it to show added and deleted types.
        swrOptions={{ revalidateOnMount: true, revalidateOnFocus: true }}
        value={types}
        selectedLabel={
          types.length ? t('typeCount', { count: types.length }) : ''
        }
        fieldProps={{ required: true, label: t('selectTypes') }}
        itemToString={({ name }) => name}
        itemToValue={({ type_id }) => type_id}
        renderItem={(item) => (
          <>
            {item.name}{' '}
            <Span fontSize="xs" color="GrayText">
              (
              {enumLabel(tEnums, 'testTypeUnit', item.unit).toLocaleLowerCase(
                locale,
              )}
              )
            </Span>
          </>
        )}
        onChange={(selected) =>
          setSelection((prev) => ({
            ...prev,
            types: selected,
          }))
        }
      />
      <Field label={t('testDate')} required>
        <DatePicker min={ESTABLISHED_DATE} value={current} onChange={setDate} />
      </Field>
      {dates.length > 0 && (
        <VStack width="full" alignItems="start" gap={2}>
          <Text fontSize="xs" color="fg.muted">
            {t('datesWithResults')}
          </Text>
          <HStack flexWrap="wrap">
            {dates.slice(0, RECENT_DATES).map((date) => (
              <Button
                key={date}
                size="xs"
                variant="outline"
                aria-pressed={date === current}
                borderColor={date === current ? 'fg' : undefined}
                onClick={() => setDate(date)}
              >
                {formatDate(date)}
              </Button>
            ))}
          </HStack>
        </VStack>
      )}
    </VStack>
  );
}
