import { useTranslations } from 'next-intl';
import { SimpleGrid } from '@chakra-ui/react';
import { CircleOff } from 'lucide-react';

import AppLink from '@/components/AppLink';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { UpcomingEvent } from '@/types/analytics';

import ComingUpEvent from './ComingUpEvent';

export default function ComingUp({ events }: { events: Array<UpcomingEvent> }) {
  const t = useTranslations('dashboard.comingUp');

  return (
    <Card
      title={t('title')}
      action={
        <AppLink href="/training" textStyle="secondary">
          {t('fullSchedule')}
        </AppLink>
      }
    >
      {events.length > 0 ? (
        <SimpleGrid
          as="ol"
          columns={{ base: 1, lg: 5 }}
          // Dividers between rows, or between columns on desktop
          css={{
            '& > li:not(:first-of-type)': {
              borderTopWidth: { base: 1, lg: 0 },
              borderStartWidth: { base: 0, lg: 1 },
            },
          }}
        >
          {events.map((event) => (
            <ComingUpEvent key={`${event.kind}-${event.id}`} event={event} />
          ))}
        </SimpleGrid>
      ) : (
        <EmptyState
          size="sm"
          paddingBlock={0}
          icon={<CircleOff />}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
        />
      )}
    </Card>
  );
}
