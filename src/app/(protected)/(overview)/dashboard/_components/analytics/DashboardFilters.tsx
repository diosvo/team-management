'use client';

import { useTranslations } from 'next-intl';

import { ESTABLISHED_DATE } from '@/utils/constants';

import { useDashboardFilters } from '@/lib/nuqs';

import { DateRangePicker } from '@/components/date-picker/DateRangePicker';

export default function DashboardFilters() {
  const tCommon = useTranslations('common');
  const [{ from, to }, setSearchParams] = useDashboardFilters();

  return (
    <DateRangePicker
      label={tCommon('time')}
      width="max-content"
      min={ESTABLISHED_DATE}
      value={{ from, to }}
      onChange={(range) =>
        setSearchParams({ ...range, page: 1 }, { shallow: false })
      }
    />
  );
}
