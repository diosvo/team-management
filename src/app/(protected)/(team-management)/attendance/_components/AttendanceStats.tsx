'use client';

import { useTranslations } from 'next-intl';

import { AttendanceStatus } from '@/utils/enum';
import { colorRank } from '@/utils/helper';

import { useAttendanceFilters } from '@/lib/nuqs';

import { Stat, StatGroup } from '@/components/ui/stat';
import type { AttendanceStats as StatsType } from '@/types/attendance';

export default function AttendanceStats({ stats }: { stats: StatsType }) {
  const t = useTranslations('attendance.stats');
  const [, setSearchParams] = useAttendanceFilters();

  const handleClick = (status: AttendanceStatus) =>
    setSearchParams({ page: 1, q: '', status: [status] });

  return (
    <StatGroup>
      <Stat
        label={t('absent')}
        value={stats.absent_count}
        color="red"
        onClick={() => handleClick(AttendanceStatus.ABSENT)}
      />
      <Stat
        label={t('presentRate')}
        value={stats.present_rate}
        unit="%"
        color={colorRank(stats.present_rate)}
      />
    </StatGroup>
  );
}
