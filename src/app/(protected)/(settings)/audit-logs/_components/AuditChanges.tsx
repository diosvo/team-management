'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Span, Table, Text, Wrap } from '@chakra-ui/react';

import { toLabel } from '@/utils/formatter';

import { Dialog } from '@/components/Dialog';
import type { AuditLogRow } from '@/types/audit';

import { describeAction, splitAction } from '../_helpers/actions';
import useActionLabels from '../_helpers/use-action-labels';
import { markWords, toText } from '../_helpers/word-diff';

/** Field names shown in the cell before the rest fold into "+n" */
const VISIBLE_FIELDS = 3;

type Changes = NonNullable<AuditLogRow['changes']>;

type WordsProps = {
  text: string;
  other: string;
  color: 'red' | 'green';
  /** Off for a create: every value is new, nothing to compare */
  highlight: boolean;
};

/**
 * `text` against `other`, empty as ∅:
 * - a whole change turns the text `color`
 * - a partial change highlights only the words `other` lacks
 */
function Words({ text, other, color, highlight }: WordsProps) {
  if (!text) return <Text color="fg.muted">∅</Text>;

  const parts = markWords(text, other);
  const words = parts.filter(({ text: part }) => part.trim());
  const whole = words.every(({ changed }) => changed);

  return (
    <Text
      whiteSpace="pre-wrap"
      wordBreak="break-word"
      color={highlight && whole ? `${color}.fg` : undefined}
    >
      {!highlight || whole
        ? text
        : parts.map(({ text: part, changed }, index) =>
            changed ? (
              <Span
                key={index}
                bg={`${color}.subtle`}
                color={`${color}.fg`}
                borderRadius="xs"
              >
                {part}
              </Span>
            ) : (
              part
            ),
          )}
    </Text>
  );
}

type ChangesDialogProps = {
  changes: Changes;
  /** Field that opened the dialog, marked in the table */
  field: Nullable<string>;
  open: boolean;
  onClose: () => void;
  highlight: boolean;
  /** Under the title: the page, and the record when there is one */
  description: string;
};

/** Every changed field: its name, the value before and after, words marked */
function ChangesDialog({
  changes,
  field,
  open,
  onClose,
  highlight,
  description,
}: ChangesDialogProps) {
  const t = useTranslations('auditLogs.table');

  return (
    <Dialog.Shell
      size="lg"
      placement="center"
      scrollBehavior="inside"
      open={open}
      onOpenChange={(event) => !event.open && onClose()}
    >
      <Dialog.Header flexDirection="column" alignItems="start" gap={1}>
        <Dialog.Title>{t('changes')}</Dialog.Title>
        <Dialog.Description color="fg.muted" textStyle="sm">
          {description}
        </Dialog.Description>
      </Dialog.Header>
      <Dialog.Body paddingBottom={6}>
        <Table.Root size="sm" tableLayout="fixed">
          <Table.ColumnGroup>
            <Table.Column width="25%" />
            <Table.Column />
            <Table.Column />
          </Table.ColumnGroup>
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader>{t('field')}</Table.ColumnHeader>
              <Table.ColumnHeader>{t('before')}</Table.ColumnHeader>
              <Table.ColumnHeader>{t('after')}</Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {Object.entries(changes).map(([name, [from, to]]) => {
              const before = toText(from);
              const after = toText(to);
              return (
                <Table.Row
                  key={name}
                  verticalAlign="top"
                  bg={name === field ? 'bg.muted' : undefined}
                >
                  <Table.Cell title={name}>{toLabel(name)}</Table.Cell>
                  <Table.Cell>
                    <Words
                      text={before}
                      other={after}
                      color="red"
                      highlight={highlight}
                    />
                  </Table.Cell>
                  <Table.Cell>
                    <Words
                      text={after}
                      other={before}
                      color="green"
                      highlight={highlight}
                    />
                  </Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </Table.Root>
      </Dialog.Body>
    </Dialog.Shell>
  );
}

/**
 * The changed fields by name; each opens a comparison of every field, with
 * the one picked marked. Long values never stretch the table.
 */
type AuditChangesProps = {
  changes: Changes;
  /** _e.g.,_ `asset.create`: a create highlights nothing */
  action: string;
  /** None for a create */
  recordId: Nullable<string>;
};

export default function AuditChanges({
  changes,
  action,
  recordId,
}: AuditChangesProps) {
  const t = useTranslations('auditLogs.table');
  const { page } = describeAction(action, useActionLabels());
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<Nullable<string>>(null);

  const names = Object.keys(changes);
  const hidden = names.length - VISIBLE_FIELDS;
  const show = (name: Nullable<string>) => {
    setField(name);
    setOpen(true);
  };

  return (
    <>
      <Wrap gap={1}>
        {names.slice(0, VISIBLE_FIELDS).map((name) => (
          <Button
            key={name}
            size="2xs"
            variant="subtle"
            title={name}
            onClick={() => show(name)}
          >
            {toLabel(name)}
          </Button>
        ))}
        {hidden > 0 && (
          <Button size="2xs" variant="outline" onClick={() => show(null)}>
            {t('moreChanges', { count: hidden })}
          </Button>
        )}
      </Wrap>
      <ChangesDialog
        highlight={splitAction(action)[1] !== 'create'}
        description={
          recordId ? t('changesFor', { page, record: recordId }) : page
        }
        changes={changes}
        field={field}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
