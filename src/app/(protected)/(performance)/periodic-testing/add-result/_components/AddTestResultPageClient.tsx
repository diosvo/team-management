'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Button,
  Highlight,
  HStack,
  SimpleGrid,
  Skeleton,
} from '@chakra-ui/react';
import { format } from 'date-fns';
import { Save } from 'lucide-react';
import useSWR from 'swr';

import { DEFAULT_DATE_FORMAT } from '@/utils/constants';
import { formatDate } from '@/utils/datetime';
import { compareScore, scoreKey } from '@/utils/score';

import { createTestResult, getTestResult } from '@/actions/test-result';
import StepIndicator from '@/components/StepIndicator';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { toaster } from '@/components/ui/toaster';
import type {
  TestConfigurationSelection,
  TestResult,
} from '@/types/periodic-testing';

import TestResultConfiguration from './TestResultConfiguration';
import TestResultTable from './TestResultTable';

/** Saved scores of a date, keyed by `scoreKey`. */
const toSavedScores = (result?: TestResult): Record<string, string> =>
  Object.fromEntries(
    (result?.players ?? []).flatMap(({ player_id, tests }) =>
      (result?.headers ?? []).flatMap(({ type_id, name }) =>
        tests[name] ? [[scoreKey(player_id, type_id), tests[name].result]] : [],
      ),
    ),
  );

/**
 * Selection for a date with results.
 * - Holds the players and types tested that day.
 * - Keeps the ones the user already typed a score for.
 */
const openResult = (
  prev: TestConfigurationSelection,
  { headers, players }: TestResult,
  drafts: Record<string, string>,
): TestConfigurationSelection => {
  const isTyped = (player_id: string, type_id: string) =>
    Boolean(drafts[scoreKey(player_id, type_id)]);
  const player_ids = new Set(players.map(({ player_id }) => player_id));
  const type_ids = new Set(headers.map(({ type_id }) => type_id));

  return {
    ...prev,
    players: [
      ...players.map(({ player_id: id, player_name: name }) => ({
        id,
        name,
        image: null,
      })),
      ...prev.players.filter(
        ({ id }) =>
          !player_ids.has(id) &&
          prev.types.some(({ type_id }) => isTyped(id, type_id)),
      ),
    ],
    types: [
      ...headers,
      ...prev.types.filter(
        ({ type_id }) =>
          !type_ids.has(type_id) &&
          prev.players.some(({ id }) => isTyped(id, type_id)),
      ),
    ],
  };
};

export default function AddTestResultPageClient({
  dates,
}: {
  dates: Array<string>; // Dates with results, newest first
}) {
  const t = useTranslations('periodicTesting.addResult');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const [selection, setSelection] = useState<TestConfigurationSelection>({
    players: [],
    types: [],
    date: format(new Date(), DEFAULT_DATE_FORMAT),
  });
  const { players, types, date } = selection;

  const [isPending, startTransition] = useTransition();
  // Typed scores, keyed by `scoreKey`; they stay when the date changes.
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const { data, error, isValidating, mutate } = useSWR(
    date ? ['test-result', date] : null,
    ([, day]) => getTestResult(day),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
      // Reopening a date always reads its scores again.
      dedupingInterval: 0,
      onSuccess: (result) => {
        if (result.headers.length > 0) {
          setSelection((prev) => openResult(prev, result, drafts));
        }
      },
    },
  );

  const saved = useMemo(
    () => toSavedScores(isValidating ? undefined : data),
    [data, isValidating],
  );
  const isUpdating = Object.keys(saved).length > 0;
  // A failed query reads as empty: a listed date always has results.
  const isLoadFailed =
    !isValidating &&
    (Boolean(error) || (Boolean(data) && !isUpdating && dates.includes(date)));

  const cells = useMemo(
    () =>
      players.flatMap(({ id }) =>
        types.map(({ type_id }) => {
          const key = scoreKey(id, type_id);
          return {
            type_id,
            player_id: id,
            ...compareScore(saved[key], drafts[key]),
          };
        }),
      ),
    [players, types, saved, drafts],
  );
  const changes = cells.filter(
    ({ status }) => status === 'created' || status === 'updated',
  );
  const hasInvalid = cells.some(({ status }) => status === 'invalid');

  const saveLabel = () => {
    const count = changes.length;
    if (count === 0) return tCommon('save');
    return isUpdating
      ? t('saveChanges', { count })
      : t('saveResults', { count });
  };

  const onSave = () => {
    const id = toaster.create({
      type: 'loading',
      title: t('saving'),
    });

    startTransition(async () => {
      const { success, message: description } = await createTestResult(
        changes.map(({ type_id, player_id, score }) => ({
          type_id,
          player_id,
          result: score,
          date,
        })),
      );

      toaster.update(id, {
        type: success ? 'success' : 'error',
        title: success ? t('saved') : t('saveError'),
        description,
      });

      if (success) {
        // Redirect to the periodic testing page with the selected date
        router.replace(`/periodic-testing?date=${date}`);
      }
    });
  };

  return (
    <SimpleGrid
      columns={{ base: 1, lg: 2 }}
      gap={6}
      templateColumns={{ lg: '1fr 2fr' }}
      alignItems="start"
    >
      <Card
        title={
          <HStack>
            <StepIndicator step={1} done={cells.length > 0 && Boolean(date)} />
            {t('configuration')}
          </HStack>
        }
        description={
          <Highlight
            query={t('activeQuery')}
            styles={{ px: '0.5', backgroundColor: 'green.100' }}
          >
            {t('activeOnly')}
          </Highlight>
        }
      >
        <TestResultConfiguration
          dates={dates}
          selection={selection}
          setSelection={setSelection}
        />
      </Card>
      <Card
        minWidth={0}
        title={
          <HStack>
            <StepIndicator step={2} />
            {t('result')}
          </HStack>
        }
        action={
          <Button
            size="sm"
            disabled={
              !date ||
              changes.length === 0 ||
              hasInvalid ||
              isValidating ||
              isLoadFailed ||
              isPending
            }
            onClick={onSave}
          >
            <Save />
            {saveLabel()}
          </Button>
        }
      >
        {isUpdating && (
          <Alert
            status="info"
            marginBottom={4}
            title={t('updatingTitle', { date: formatDate(date) })}
          >
            {t('updatingDescription')}
          </Alert>
        )}
        {isLoadFailed && (
          <Alert
            status="error"
            marginBottom={4}
            title={t('loadError')}
            endElement={
              <Button size="xs" variant="outline" onClick={() => mutate()}>
                {t('retry')}
              </Button>
            }
          />
        )}
        <Skeleton loading={isValidating}>
          <TestResultTable
            configuration={selection}
            setSelection={setSelection}
            saved={saved}
            drafts={drafts}
            setDrafts={setDrafts}
          />
        </Skeleton>
      </Card>
    </SimpleGrid>
  );
}
