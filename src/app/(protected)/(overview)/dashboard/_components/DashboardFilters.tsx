'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { Button, HStack } from '@chakra-ui/react';
import { Send } from 'lucide-react';

import { ESTABLISHED_DATE } from '@/utils/constants';

import { useDashboardFilters } from '@/lib/nuqs';

import { DateRangePicker } from '@/components/date-picker/DateRangePicker';

const EmailReport = dynamic(() => import('./EmailReport'), { ssr: false });

export default function DashboardFilters() {
  const t = useTranslations('dashboard.filters');
  const tCommon = useTranslations('common');
  const [{ from, to }, setSearchParams] = useDashboardFilters();
  const [open, setOpen] = useState(false);

  return (
    <>
      <HStack>
        <Button
          variant="outline"
          colorPalette="blue"
          onClick={() => setOpen(true)}
        >
          <Send /> {t('emailReport')}
        </Button>

        <DateRangePicker
          label={tCommon('time')}
          min={ESTABLISHED_DATE}
          value={{ from, to }}
          onChange={(range) =>
            setSearchParams({ ...range, page: 1 }, { shallow: false })
          }
        />
      </HStack>

      {open && (
        <EmailReport open={open} range={{ from, to }} onOpenChange={setOpen} />
      )}
    </>
  );
}
