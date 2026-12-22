import { useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Badge,
  Button,
  Card,
  HStack,
  Separator,
  Span,
  Stack,
  Text,
  VStack,
} from '@chakra-ui/react';
import { sortBy } from 'es-toolkit';
import { Ban, CircleCheck, MapPin, Pencil, Send, Share2 } from 'lucide-react';

import { formatDate, formatDay } from '@/utils/datetime';
import { SessionStatus } from '@/utils/enum';
import { getColor } from '@/utils/helper';

import { hasBlocking, shortTime, worstSeverity } from '@/lib/schedule';
import { fromSession, isShareable } from '@/lib/schedule-notice';

import { updateSessionDetails } from '@/actions/training-session';
import { LocationLink } from '@/components/common/LocationSelection';
import { offerShare, openShare } from '@/components/schedule/ShareSchedule';
import { Status } from '@/components/ui/status';
import { toaster } from '@/components/ui/toaster';
import useConflictMessage from '@/hooks/use-conflict-message';
import usePermissions from '@/hooks/use-permissions';
import { enumLabel } from '@/i18n/enums';
import type { PatchSessionSchemaValues } from '@/schemas/training';
import type { TrainingSessionWithDetails } from '@/types/training-session';

import { ConflictList, SEVERITY_META } from './ConflictBadge';
import { PublishSessions } from './PublishSessions';
import { UpsertSession } from './UpsertSession';

type SchedulePanelProps = {
  sessions: Array<TrainingSessionWithDetails>;
  selected?: TrainingSessionWithDetails;
  onSelect: (session_id: string | null) => void;
};

/** Severities worth acting on; info alone (a draft) is not. */
const SEVERITIES = ['blocking', 'warning'] as const;

/** Week overview: counts per severity and the sessions that need attention. */
function WeekSummary({
  sessions,
  onSelect,
}: Omit<SchedulePanelProps, 'selected'>) {
  const t = useTranslations('training');
  const locale = useLocale();
  const message = useConflictMessage();
  const flagged = sortBy(
    sessions.filter(({ conflicts }) => {
      const severity = worstSeverity(conflicts);
      return severity === 'blocking' || severity === 'warning';
    }),
    ['date', 'start_time'],
  );
  const count = (severity: (typeof SEVERITIES)[number]) =>
    flagged.filter((s) => worstSeverity(s.conflicts) === severity).length;

  if (flagged.length === 0) {
    return (
      <HStack color="green.fg">
        <CircleCheck size={16} />
        <Text>{t('panel.noConflicts')}</Text>
      </HStack>
    );
  }

  return (
    <VStack alignItems="stretch" gap={3}>
      <HStack>
        {SEVERITIES.map((severity) => {
          const total = count(severity);
          return total > 0 ? (
            <Badge key={severity} colorPalette={SEVERITY_META[severity].color}>
              {t(`conflicts.severityCount.${severity}`, { count: total })}
            </Badge>
          ) : null;
        })}
      </HStack>
      {flagged.map((session) => {
        const severity = worstSeverity(session.conflicts)!;
        const [first] = session.conflicts;
        return (
          <Button
            key={session.session_id}
            variant="outline"
            justifyContent="flex-start"
            height="auto"
            paddingBlock={2}
            onClick={() => onSelect(session.session_id)}
          >
            <Stack gap={0} alignItems="flex-start" textAlign="start">
              <Text textStyle="sm">
                {formatDay(session.date, undefined, locale)}{' '}
                {shortTime(session.start_time)}
              </Text>
              <Text
                textStyle="xs"
                color={`${SEVERITY_META[severity].color}.fg`}
                whiteSpace="normal"
              >
                {first && message(first)}
              </Text>
            </Stack>
          </Button>
        );
      })}
    </VStack>
  );
}

/** Explains a session's checks and resolves them inline. */
export default function SchedulePanel({
  sessions,
  selected,
  onSelect,
}: SchedulePanelProps) {
  const t = useTranslations('training.panel');
  const tc = useTranslations('common');
  const te = useTranslations('enums');
  const tShare = useTranslations('components.shareSchedule');
  const tConflicts = useTranslations('training.conflicts');
  const tSession = useTranslations('training.upsertSession');
  const locale = useLocale();
  const { can } = usePermissions();
  const canEdit = can('training', 'edit');
  const [isPending, startTransition] = useTransition();

  const status = selected && enumLabel(te, 'sessionStatus', selected.status);

  const patch = (
    session: TrainingSessionWithDetails,
    changes: Pick<PatchSessionSchemaValues, 'location_id' | 'status'>,
    title: string,
    venue?: string,
  ) => {
    const id = toaster.create({ type: 'loading', title });
    startTransition(async () => {
      const { success, message } = await updateSessionDetails(
        session.session_id,
        changes,
      );
      toaster.update(id, {
        type: success ? 'success' : 'error',
        title: message,
      });

      if (!success) return;
      const before = { ...fromSession(session), status: session.status };
      offerShare(before, {
        ...before,
        venue: venue ?? before.venue,
        status: changes.status ?? before.status,
      });
    });
  };

  return (
    <Card.Root as="aside" aria-label={t('label')} size="sm">
      <Card.Header>
        <HStack justifyContent="space-between">
          <Card.Title textStyle="md">
            {!selected
              ? t('thisWeek')
              : canEdit
                ? t('sessionChecks')
                : t('sessionDetails')}
          </Card.Title>
          {selected && (
            <Button size="xs" variant="ghost" onClick={() => onSelect(null)}>
              {tc('back')}
            </Button>
          )}
        </HStack>
      </Card.Header>
      <Card.Body gap={4}>
        {!selected ? (
          canEdit && <WeekSummary sessions={sessions} onSelect={onSelect} />
        ) : (
          <>
            <Stack gap={1}>
              <HStack alignItems="flex-start">
                <Status
                  role="img"
                  height="1lh"
                  colorPalette={getColor(selected.status)}
                  aria-label={status}
                  title={status}
                />
                <Text fontWeight="medium">
                  {enumLabel(te, 'sessionType', selected.type)} &middot;{' '}
                  {formatDay(selected.date, undefined, locale)}{' '}
                  {formatDate(selected.date)}
                </Text>
              </HStack>
              <HStack
                gap={1}
                flexWrap="wrap"
                textStyle="sm"
                color="fg.muted"
                fontVariantNumeric="tabular-nums"
              >
                <Span>{shortTime(selected.start_time)}</Span>
                <Span color="gray.400">&rarr;</Span>
                <Span>{shortTime(selected.end_time)}</Span>
                <Span>&middot;</Span>
                {selected.location ? (
                  <LocationLink name={selected.location.name} />
                ) : (
                  <Span>{t('noVenue')}</Span>
                )}
              </HStack>
              {selected.notes && <Text textStyle="sm">{selected.notes}</Text>}
              {selected.override_reason && (
                <Text textStyle="xs" color="orange.fg">
                  {tSession('override', { reason: selected.override_reason })}
                </Text>
              )}
            </Stack>

            {!canEdit ? null : selected.conflicts.length > 0 ? (
              <Stack gap={2}>
                <Text textStyle="sm" fontWeight="medium">
                  {tConflicts('why')}
                </Text>
                <ConflictList conflicts={selected.conflicts} />
              </Stack>
            ) : (
              <HStack color="green.fg" textStyle="sm">
                <CircleCheck size={16} />
                <Text>{t('allClear')}</Text>
              </HStack>
            )}

            {canEdit && selected.suggested_venues.length > 0 && (
              <Stack gap={2}>
                <Text textStyle="sm" fontWeight="medium">
                  {t('freeVenues')}
                </Text>
                {selected.suggested_venues.slice(0, 3).map((venue) => (
                  <Button
                    key={venue.location_id}
                    size="sm"
                    variant="outline"
                    justifyContent="flex-start"
                    disabled={isPending}
                    onClick={() =>
                      patch(
                        selected,
                        { location_id: venue.location_id },
                        t('moving', { venue: venue.name }),
                        venue.name,
                      )
                    }
                  >
                    <MapPin /> {t('useVenue', { venue: venue.name })}
                  </Button>
                ))}
              </Stack>
            )}

            {canEdit && (
              <>
                <Separator />
                <VStack alignItems="stretch" gap={2}>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      UpsertSession.open('update-session', {
                        action: 'Update',
                        item: selected,
                      })
                    }
                  >
                    <Pencil /> {t('moveOrEdit')}
                  </Button>
                  {isShareable(selected) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        openShare({
                          kind: 'upcoming',
                          events: [fromSession(selected)],
                        })
                      }
                    >
                      <Share2 /> {tShare('action')}
                    </Button>
                  )}
                  {selected.status === SessionStatus.DRAFT && (
                    <Button
                      size="sm"
                      colorPalette={
                        hasBlocking(selected.conflicts) ? 'red' : undefined
                      }
                      onClick={() =>
                        PublishSessions.open('publish-sessions', {
                          sessions: [selected],
                        })
                      }
                    >
                      <Send />
                      {hasBlocking(selected.conflicts)
                        ? t('publishAnyway')
                        : t('publish')}
                    </Button>
                  )}
                  {(selected.status === SessionStatus.DRAFT ||
                    selected.status === SessionStatus.SCHEDULED) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      colorPalette="red"
                      disabled={isPending}
                      onClick={() =>
                        patch(
                          selected,
                          { status: SessionStatus.CANCELLED },
                          t('cancelling'),
                        )
                      }
                    >
                      <Ban /> {t('cancelSession')}
                    </Button>
                  )}
                </VStack>
              </>
            )}
          </>
        )}
        {!selected && (!canEdit || sessions.length > 0) && (
          <Text textStyle="xs" color="fg.muted">
            {t('weekCount', { count: sessions.length })}
            {canEdit && ` ${t('dragHint')}`}
          </Text>
        )}
      </Card.Body>
    </Card.Root>
  );
}
