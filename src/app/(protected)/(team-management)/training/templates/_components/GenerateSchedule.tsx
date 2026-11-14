'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import {
  Badge,
  Button,
  createOverlay,
  Dialog,
  HStack,
  Portal,
  Skeleton,
  Table,
  Text,
  VStack,
} from '@chakra-ui/react';
import { WandSparkles } from 'lucide-react';

import { formatDate, formatDay } from '@/utils/datetime';

import {
  DEFAULT_GENERATE_WEEKS,
  hasBlocking,
  MAX_GENERATE_WEEKS,
  shortTime,
} from '@/lib/schedule';

import {
  createSessionsFromTemplate,
  getTemplatePreview,
} from '@/actions/session-template';
import { CloseButton } from '@/components/ui/close-button';
import { Field } from '@/components/ui/field';
import {
  NumberInputField,
  NumberInputRoot,
} from '@/components/ui/number-input';
import { toaster } from '@/components/ui/toaster';
import type {
  SessionTemplateWithDetails,
  TemplateOccurrence,
} from '@/types/training-session';

import ConflictBadge from '../../_components/ConflictBadge';

/**
 * "Generate from template" wizard: pick how many weeks, preview each date
 * with its conflicts, then create the new ones as drafts in one action.
 */
export const GenerateSchedule = createOverlay<{
  template: SessionTemplateWithDetails;
}>(({ template, ...rest }) => {
  const t = useTranslations('training.templates.generate');
  const tc = useTranslations('common');
  const tTable = useTranslations('training.table');
  const locale = useLocale();
  const [weeks, setWeeks] = useState(DEFAULT_GENERATE_WEEKS);
  const [preview, setPreview] = useState<Array<TemplateOccurrence> | null>(
    null,
  );
  const [isLoading, startLoading] = useTransition();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    startLoading(async () => {
      setPreview(await getTemplatePreview(template.template_id, weeks));
    });
  }, [template.template_id, weeks]);

  const planned = preview?.filter(({ exists }) => !exists) ?? [];
  const blocked = planned.filter(({ conflicts }) => hasBlocking(conflicts));

  const onGenerate = () => {
    const id = toaster.create({ type: 'loading', title: t('generating') });

    startTransition(async () => {
      const { success, message } = await createSessionsFromTemplate(
        template.template_id,
        weeks,
      );

      toaster.update(id, {
        type: success ? 'success' : 'error',
        title: message,
      });

      if (success) GenerateSchedule.close('generate-schedule');
    });
  };

  return (
    <Dialog.Root size="lg" scrollBehavior="inside" {...rest}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.CloseTrigger asChild>
              <CloseButton />
            </Dialog.CloseTrigger>
            <Dialog.Header>
              <Dialog.Title>{t('title', { name: template.name })}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <VStack alignItems="stretch" gap={4}>
                <Field label={t('weeksAhead')} helperText={t('weeksHelper')}>
                  <NumberInputRoot
                    width={32}
                    min={1}
                    max={MAX_GENERATE_WEEKS}
                    value={String(weeks)}
                    onValueChange={({ valueAsNumber }) => {
                      if (Number.isFinite(valueAsNumber)) {
                        setWeeks(
                          Math.min(
                            Math.max(valueAsNumber, 1),
                            MAX_GENERATE_WEEKS,
                          ),
                        );
                      }
                    }}
                    showControls
                  >
                    <NumberInputField />
                  </NumberInputRoot>
                </Field>

                <HStack gap={2} flexWrap="wrap">
                  <Badge colorPalette="blue">
                    {t('newSessions', { count: planned.length })}
                  </Badge>
                  {blocked.length > 0 && (
                    <Badge colorPalette="red">
                      {t('blocked', { count: blocked.length })}
                    </Badge>
                  )}
                  {preview && preview.length > planned.length && (
                    <Badge colorPalette="gray">
                      {t('alreadyGenerated', {
                        count: preview.length - planned.length,
                      })}
                    </Badge>
                  )}
                </HStack>

                {preview === null ? (
                  <Skeleton height={40} />
                ) : preview.length === 0 ? (
                  <Text color="fg.muted">{t('noDates')}</Text>
                ) : (
                  <Table.ScrollArea borderWidth={1} borderRadius="l2">
                    <Table.Root size="sm" aria-busy={isLoading}>
                      <Table.Header>
                        <Table.Row>
                          <Table.ColumnHeader>{tc('date')}</Table.ColumnHeader>
                          <Table.ColumnHeader>{tc('time')}</Table.ColumnHeader>
                          <Table.ColumnHeader>
                            {tTable('checks')}
                          </Table.ColumnHeader>
                        </Table.Row>
                      </Table.Header>
                      <Table.Body>
                        {preview.map((occurrence) => (
                          <Table.Row
                            key={occurrence.date}
                            opacity={occurrence.exists ? 0.6 : 1}
                          >
                            <Table.Cell>
                              {formatDay(occurrence.date, undefined, locale)}{' '}
                              {formatDate(occurrence.date)}
                            </Table.Cell>
                            <Table.Cell>
                              {shortTime(occurrence.start_time)}-
                              {shortTime(occurrence.end_time)}
                            </Table.Cell>
                            <Table.Cell>
                              <ConflictBadge conflicts={occurrence.conflicts} />
                            </Table.Cell>
                          </Table.Row>
                        ))}
                      </Table.Body>
                    </Table.Root>
                  </Table.ScrollArea>
                )}
              </VStack>
            </Dialog.Body>
            <Dialog.Footer justifyContent="space-between">
              <Button variant="ghost" asChild>
                <Link href="/training?view=calendar">{t('openCalendar')}</Link>
              </Button>
              <Button
                loading={isPending}
                loadingText={t('creating')}
                disabled={isLoading || planned.length === 0}
                onClick={onGenerate}
              >
                <WandSparkles />
                {t('create', { count: planned.length })}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
});
