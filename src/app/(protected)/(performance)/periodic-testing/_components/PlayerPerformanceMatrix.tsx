'use client';

import {
  memo,
  useCallback,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import NextLink from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Editable, Link, Table, Text } from '@chakra-ui/react';
import { FileUser } from 'lucide-react';

import { toScore } from '@/utils/score';

import { usePeriodicTestingFilters } from '@/lib/nuqs';

import {
  createTestResult,
  removeTestResult,
  updateTestResult,
} from '@/actions/test-result';
import HighlightText from '@/components/HighlightText';
import Pagination from '@/components/Pagination';
import { EmptyState } from '@/components/ui/empty-state';
import { toaster } from '@/components/ui/toaster';
import usePermissions from '@/hooks/use-permissions';
import useTableState from '@/hooks/use-table-state';
import { enumLabel } from '@/i18n/enums';
import type { PlayerTestResult, TestResult } from '@/types/periodic-testing';

const stickyColumn = {
  position: 'sticky',
  left: 0,
  zIndex: 1,
  backgroundColor: 'white',
} as const;

type MatrixCellProps = {
  resultId?: string;
  value: string;
  editable: boolean;
  // Identify the player/type/date so an empty cell can create a new result.
  playerId: string;
  typeId: string;
  date: string;
};

/** One editable score cell; its own draft keeps the matrix from re-rendering. */
const MatrixCell = memo(function MatrixCell({
  resultId,
  value,
  editable,
  playerId,
  typeId,
  date,
}: MatrixCellProps) {
  const t = useTranslations('periodicTesting.matrix');
  const [score, setScore] = useState(value);
  const [committed, setCommitted] = useState(value);
  const [isPending, startTransition] = useTransition();

  // Sync the draft during render when the server value changes, not in an effect
  if (value !== committed) {
    setCommitted(value);
    setScore(value);
  }

  // Editable sends one last change after a commit; ignore it.
  const committing = useRef(false);

  const onCommit = (draft: string) => {
    committing.current = true;
    const next = toScore(draft);

    if (next === null) {
      toaster.create({ type: 'error', title: t('numbersOnly') });
      setScore(value);
      return;
    }

    // No change — nothing to do.
    if (next === value) {
      setScore(value);
      return;
    }

    // Cleared: delete the saved result, or revert if the cell was empty.
    if (next === '') {
      if (!resultId) {
        setScore(value);
        return;
      }

      const id = toaster.create({
        type: 'loading',
        title: t('deletingScore'),
      });

      startTransition(async () => {
        const { success, message: title } = await removeTestResult(resultId);

        toaster.update(id, { type: success ? 'success' : 'error', title });

        // Revert the draft if the delete failed.
        if (!success) setScore(value);
      });
      return;
    }

    const id = toaster.create({ type: 'loading', title: t('savingScore') });

    startTransition(async () => {
      const { success, message: title } = resultId
        ? await updateTestResult({ result_id: resultId, result: next })
        : await createTestResult([
            { player_id: playerId, type_id: typeId, date, result: next },
          ]);

      toaster.update(id, { type: success ? 'success' : 'error', title });

      // Revert the draft if the save failed.
      if (!success) setScore(value);
    });
  };

  return (
    <Table.Cell textAlign="center" padding={0}>
      <Editable.Root
        value={score}
        placeholder="-"
        disabled={!editable || isPending}
        activationMode="click"
        textAlign="center"
        onEditChange={({ edit }) => {
          if (edit) committing.current = false;
        }}
        onValueChange={({ value: draft }) => {
          if (!committing.current) setScore(draft);
        }}
        onValueRevert={() => setScore(value)}
        onValueCommit={({ value }) => onCommit(value)}
      >
        <Editable.Preview
          width="full"
          minHeight={8}
          justifyContent="center"
          _hover={editable ? { backgroundColor: 'gray.100' } : undefined}
        />
        <Editable.Input inputMode="decimal" textAlign="center" />
      </Editable.Root>
    </Table.Cell>
  );
});

function PlayerPerformanceMatrix({
  result,
  date,
}: {
  result: TestResult;
  date: string; // The day `result` belongs to
}) {
  const t = useTranslations('periodicTesting.matrix');
  const tEnums = useTranslations('enums');
  const locale = useLocale();
  const [{ q, page, type, date: pickedDate }, setSearchParams] =
    usePeriodicTestingFilters();
  const { can } = usePermissions();
  // The table shows the previous day until the picked one arrives.
  const isLoading = !!pickedDate && pickedDate !== date;
  const editable = can('periodic-testing', 'edit') && !isLoading;

  const predicate = useCallback(
    (player: PlayerTestResult) =>
      player.player_name.toLowerCase().includes(q.toLowerCase()),
    [q],
  );
  const { currentData, totalCount } = useTableState(
    result.players,
    predicate,
    page,
  );

  // Restrict columns to the selected test types (empty = show all).
  const headers = useMemo(
    () =>
      type.length === 0
        ? result.headers
        : result.headers.filter(({ name }) => type.includes(name)),
    [result.headers, type],
  );

  return (
    <>
      <Table.ScrollArea>
        <Table.Root
          size={{ base: 'sm', md: 'md' }}
          showColumnBorder
          aria-busy={isLoading}
          opacity={isLoading ? 0.5 : 1}
        >
          {totalCount > 0 && (
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeader {...stickyColumn}>
                  {t('player')}
                </Table.ColumnHeader>
                {headers.map(({ name, unit }) => (
                  <Table.ColumnHeader key={name} textAlign="center">
                    {name}
                    <Text
                      as="span"
                      fontSize="xs"
                      color="GrayText"
                      marginLeft={1}
                    >
                      (
                      {enumLabel(
                        tEnums,
                        'testTypeUnit',
                        unit,
                      ).toLocaleLowerCase(locale)}
                      )
                    </Text>
                  </Table.ColumnHeader>
                ))}
              </Table.Row>
            </Table.Header>
          )}
          <Table.Body>
            {currentData.length > 0 ? (
              currentData.map(({ player_id, player_name, tests }) => (
                <Table.Row key={player_id}>
                  <Table.Cell {...stickyColumn}>
                    <Link asChild>
                      <NextLink
                        href={`/periodic-testing/progression/${player_id}`}
                      >
                        <HighlightText query={q}>{player_name}</HighlightText>
                      </NextLink>
                    </Link>
                  </Table.Cell>
                  {headers.map(({ name, type_id }) => {
                    const cell = tests[name];
                    return (
                      <MatrixCell
                        key={name}
                        resultId={cell?.result_id}
                        value={cell?.result ?? ''}
                        editable={editable}
                        playerId={player_id}
                        typeId={type_id}
                        date={date}
                      />
                    );
                  })}
                </Table.Row>
              ))
            ) : (
              <Table.Row>
                <Table.Cell colSpan={headers.length + 1}>
                  <EmptyState icon={<FileUser />} title={t('empty')} />
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>
      </Table.ScrollArea>

      <Pagination
        count={totalCount}
        page={page}
        onPageChange={setSearchParams}
      />
    </>
  );
}

export default memo(PlayerPerformanceMatrix);
