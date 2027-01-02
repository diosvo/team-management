'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { HStack, SimpleGrid, Skeleton } from '@chakra-ui/react';
import {
  CalendarRange,
  ClipboardCheck,
  DoorOpen,
  FileCheck,
  TvMinimalPlay,
  Zap,
} from 'lucide-react';

import { Card } from '@/components/ui/card';

// Lazy: each dialog serves one role, so no one needs both
const tileFallback = () => <Skeleton borderRadius="md" />;

const SubmitLeaveRequest = dynamic(
  () =>
    import('@/app/(protected)/(team-management)/attendance/_components/SubmitLeaveRequest'),
  { ssr: false, loading: tileFallback },
);

const BulkAttendanceManager = dynamic(
  () =>
    import('@/app/(protected)/(team-management)/attendance/_components/BulkAttendanceManager'),
  { ssr: false, loading: tileFallback },
);

import usePermissions from '@/hooks/use-permissions';
import { useSessionContext } from '@/providers/session';

const actionItemStyles = {
  minHeight: 11,
  paddingInline: 3,
  paddingBlock: 2.5,
  backgroundColor: 'bg.panel',
  textAlign: 'start',
  textStyle: 'secondary',
  fontWeight: 'medium',
  focusVisibleRing: 'inside',
  _hover: {
    cursor: 'pointer',
    backgroundColor: 'bg.subtle',
    transition: 'background-color 0.2s',
  },
} as const;

const ICON_PROPS = { size: 18 } as const;

export default function QuickActions() {
  const t = useTranslations('dashboard.quickActions');
  const { user } = useSessionContext();
  const { isAdmin, isPlayer } = usePermissions();

  const Actions = [
    {
      enabled: true,
      title: t('viewSchedule'),
      icon: CalendarRange,
      href: '/training',
    },
    {
      enabled: true,
      title: t('matchResults'),
      icon: TvMinimalPlay,
      href: '/matches',
    },
    {
      enabled: isPlayer,
      title: t('myStats'),
      icon: FileCheck,
      href: `/profile/${user?.id}?section=performance`,
    },
  ];

  return (
    <Card
      height="full"
      title={
        <HStack>
          <Zap fill="yellow" />
          {t('title')}
        </HStack>
      }
    >
      <SimpleGrid
        columns={2}
        flex={1}
        gridAutoRows="minmax(2.75rem, 1fr)"
        // 1px dividers: the background shows through
        gap="calc({spacing.1} / 4)"
        backgroundColor="border"
        borderWidth={1}
        borderRadius="md"
        overflow="hidden"
        // An odd last tile takes the full row
        css={{ '& > :last-child:nth-child(odd)': { gridColumn: 'span 2' } }}
      >
        {Actions.filter(({ enabled }) => enabled).map(
          ({ title, icon: Icon, href }) => (
            <HStack key={title} {...actionItemStyles} asChild>
              <Link href={href}>
                <Icon {...ICON_PROPS} />
                {title}
              </Link>
            </HStack>
          ),
        )}
        {isPlayer && (
          <SubmitLeaveRequest
            trigger={
              <HStack as="button" {...actionItemStyles}>
                <DoorOpen {...ICON_PROPS} />
                {t('submitLeave')}
              </HStack>
            }
          />
        )}
        {isAdmin && (
          <BulkAttendanceManager
            trigger={
              <HStack as="button" {...actionItemStyles}>
                <ClipboardCheck {...ICON_PROPS} />
                {t('markAttendance')}
              </HStack>
            }
          />
        )}
      </SimpleGrid>
    </Card>
  );
}
