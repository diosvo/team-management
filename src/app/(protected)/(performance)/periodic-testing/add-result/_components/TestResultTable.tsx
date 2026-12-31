'use client';

import { memo, useCallback, useId } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Input, Table, Text } from '@chakra-ui/react';
import { BookUser } from 'lucide-react';

import { paginateData } from '@/utils/filters';
import {
  compareScore,
  scoreKey,
  type ScoreStatus,
  toScore,
} from '@/utils/score';

import { useCommonParams } from '@/lib/nuqs';

import Pagination from '@/components/Pagination';
import { EmptyState } from '@/components/ui/empty-state';
import { Tooltip } from '@/components/ui/tooltip';
import { enumLabel } from '@/i18n/enums';
import type { TestConfigurationSelection } from '@/types/periodic-testing';

const removalStyle = {
  cursor: 'pointer',
  textDecoration: 'line-through',
  textDecorationColor: 'red.500',
};

const stickyColumn = {
  position: 'sticky',
  left: 0,
  zIndex: 1,
  backgroundColor: 'bg',
} as const;

const STATUS_COLOR: Partial<Record<ScoreStatus, string>> = {
  created: 'green',
  updated: 'orange',
  invalid: 'red',
};

type ResultCellProps = {
  cellKey: string;
  label: string;
  // Score saved for the date, if any
  saved?: string;
  // What the user typed; `undefined` until the cell is edited
  draft?: string;
  // The date already has results: changes are marked against them
  isUpdating: boolean;
  onChange: (key: string, value: string) => void;
};

// Memoized so editing one cell doesn't re-render the entire grid.
const ResultCell = memo(function ResultCell({
  cellKey,
  label,
  saved,
  draft,
  isUpdating,
  onChange,
}: ResultCellProps) {
  const t = useTranslations('periodicTesting.addResult');
  const noteId = useId();
  const { status } = compareScore(saved, draft);
  const isInvalid = status === 'invalid';
  const color = isUpdating || isInvalid ? STATUS_COLOR[status] : undefined;

  const notes: Record<ScoreStatus, string> = {
    unchanged: '',
    created: isUpdating ? t('scoreNew') : '',
    updated: t('scoreWas', { score: saved ?? '' }),
    kept: t('scoreKept', { score: saved ?? '' }),
    invalid: t('numbersOnly'),
  };

  const onBlur = () => {
    const score = draft === undefined ? null : toScore(draft);
    if (score !== null && score !== draft) onChange(cellKey, score);
  };

  return (
    <Table.Cell textAlign="center">
      <Input
        size="sm"
        width={24}
        textAlign="center"
        inputMode="decimal"
        autoComplete="off"
        placeholder="-"
        // Row and column headers don't name the input on their own.
        aria-label={label}
        aria-invalid={isInvalid}
        aria-describedby={notes[status] ? noteId : undefined}
        value={draft ?? saved ?? ''}
        onChange={(event) => onChange(cellKey, event.target.value)}
        onBlur={onBlur}
        {...(color && {
          fontWeight: 'semibold',
          borderColor: `${color}.solid`,
          backgroundColor: `${color}.subtle`,
        })}
      />
      {(isUpdating || isInvalid) && (
        <Text
          id={noteId}
          fontSize="xs"
          minHeight={4}
          color={color ? `${color}.fg` : 'fg.muted'}
        >
          {notes[status]}
        </Text>
      )}
    </Table.Cell>
  );
});

export default function TestResultTable({
  configuration: { players, types },
  setSelection,
  saved,
  drafts,
  setDrafts,
}: {
  configuration: TestConfigurationSelection;
  setSelection: React.Dispatch<
    React.SetStateAction<TestConfigurationSelection>
  >;
  // Both keyed by `scoreKey`; `saved` is empty for a date without results
  saved: Record<string, string>;
  drafts: Record<string, string>;
  setDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}) {
  const t = useTranslations('periodicTesting.addResult');
  const tEnums = useTranslations('enums');
  const locale = useLocale();
  const [{ page }, setSearchParams] = useCommonParams();

  const hasData = players.length > 0 && types.length > 0;
  const currentData = paginateData(players, page);
  const isUpdating = Object.keys(saved).length > 0;

  const handleChange = useCallback(
    (key: string, value: string) =>
      setDrafts((prev) => ({ ...prev, [key]: value })),
    [setDrafts],
  );

  return (
    <>
      <Table.ScrollArea>
        <Table.Root size="sm" showColumnBorder>
          {hasData && (
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeader {...stickyColumn}>
                  {t('playerName')}
                </Table.ColumnHeader>
                {types.map(({ type_id, name, unit }) => (
                  <Tooltip
                    key={type_id}
                    showArrow
                    content={t('remove', { name })}
                    positioning={{ placement: 'top-start' }}
                  >
                    <Table.ColumnHeader
                      textAlign="center"
                      _hover={removalStyle}
                      onClick={() =>
                        setSelection((prev) => ({
                          ...prev,
                          types: prev.types.filter(
                            (type) => type.type_id !== type_id,
                          ),
                        }))
                      }
                    >
                      {name}
                      <Text
                        as="span"
                        display="block"
                        fontSize="xs"
                        color="GrayText"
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
                  </Tooltip>
                ))}
              </Table.Row>
            </Table.Header>
          )}
          <Table.Body>
            {hasData ? (
              currentData.map(({ id, name }) => (
                <Table.Row key={id}>
                  <Tooltip
                    showArrow
                    content={t('remove', { name })}
                    positioning={{ placement: 'top-start' }}
                  >
                    <Table.Cell
                      {...stickyColumn}
                      _hover={removalStyle}
                      onClick={() =>
                        setSelection((prev) => ({
                          ...prev,
                          players: prev.players.filter(
                            (player) => player.id !== id,
                          ),
                        }))
                      }
                    >
                      {name}
                    </Table.Cell>
                  </Tooltip>
                  {types.map(({ type_id, name: type }) => {
                    const key = scoreKey(id, type_id);
                    return (
                      <ResultCell
                        key={type_id}
                        cellKey={key}
                        label={t('cellLabel', { type, name })}
                        saved={saved[key]}
                        draft={drafts[key]}
                        isUpdating={isUpdating}
                        onChange={handleChange}
                      />
                    );
                  })}
                </Table.Row>
              ))
            ) : (
              <Table.Row>
                <Table.Cell colSpan={types.length + 1}>
                  <EmptyState
                    icon={<BookUser />}
                    title={t('emptyTitle')}
                    description={t('emptyDescription')}
                  />
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>
      </Table.ScrollArea>
      {hasData && (
        <Text fontSize="xs" color="fg.muted" marginTop={2}>
          {t('scoreHint')}
        </Text>
      )}

      <Pagination
        count={players.length}
        page={page}
        onPageChange={setSearchParams}
      />
    </>
  );
}
