import { useLocale, useTranslations } from 'next-intl';
import { isToday, isTomorrow, parseISO } from 'date-fns';
import { sortBy } from 'es-toolkit';

import { formatDay } from '@/utils/datetime';

import type { ScheduleEvent, ScheduleNotice } from '@/lib/schedule-notice';

type Events = [ScheduleEvent, ...Array<ScheduleEvent>];

/** Opens the page on the dates the message is about; `events` in date order. */
function linkTo(events: Events) {
  const [first] = events;
  const page = first.opponent === null ? 'training' : 'matches';
  const query = new URLSearchParams({
    from: first.date,
    to: events.at(-1)!.date,
  });
  return `${window.location.origin}/${page}?${query}`;
}

/** The group chat text for a notice, in the viewer's language. */
export default function useScheduleMessage() {
  const t = useTranslations('components.shareSchedule.text');
  const locale = useLocale();

  const nameOf = ({ opponent }: ScheduleEvent) =>
    opponent === null ? t('session') : t('match', { opponent });

  const titleOf = (event: ScheduleEvent) => {
    const name = nameOf(event);
    const date = parseISO(event.date);
    if (isToday(date)) return t('today', { name });
    return isTomorrow(date) ? t('tomorrow', { name }) : name;
  };

  const detailsOf = ({ date, start, end, venue }: ScheduleEvent) =>
    [
      formatDay(date, 'EEEE dd/MM', locale),
      end ? `${start} - ${end}` : start,
      venue ?? t('noVenue'),
    ].join(', ');

  return (notice: ScheduleNotice): string => {
    const link = (events: Events) => t('details', { url: linkTo(events) });

    switch (notice.kind) {
      case 'changed': {
        const { before, after } = notice;
        return [
          `🔄 ${t('changed', { name: nameOf(after) })}`,
          t('before', { details: detailsOf(before) }),
          t('after', { details: detailsOf(after) }),
          link([after]),
        ].join('\n');
      }
      case 'cancelled':
        return [
          `❌ ${t('cancelled', { name: nameOf(notice.event) })}`,
          detailsOf(notice.event),
        ].join('\n');
      case 'upcoming': {
        const events = sortBy(notice.events, ['date', 'start']) as Events;
        return [
          `🏀 ${events.length === 1 ? titleOf(events[0]) : t('schedule')}`,
          ...events.map((event) =>
            events.length === 1 ? detailsOf(event) : `• ${detailsOf(event)}`,
          ),
          link(events),
        ].join('\n');
      }
    }
  };
}
