import { getTranslations } from 'next-intl/server';
import { Button, HStack, Skeleton } from '@chakra-ui/react';
import { ExternalLink } from 'lucide-react';

import FiltersSkeleton from '@/components/filters/FiltersSkeleton';
import { TableSkeleton } from '@/components/PageSkeleton';

export default async function Loading() {
  const t = await getTranslations('auditLogs');

  return (
    <>
      {/* The sign-in history link, hidden, for its size */}
      <HStack justifyContent="flex-end">
        <Skeleton>
          <Button variant="outline">
            <ExternalLink />
            {t('dashboardLink')}
          </Button>
        </Skeleton>
      </HStack>
      <FiltersSkeleton filters />
      <TableSkeleton columns={7} />
    </>
  );
}
