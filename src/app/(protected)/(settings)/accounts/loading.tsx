import { getTranslations } from 'next-intl/server';

import ListPageSkeleton from '@/components/PageSkeleton';

export default async function Loading() {
  const t = await getTranslations('accounts');

  return (
    <ListPageSkeleton
      iconActions={[t('guide.title')]}
      actions={[t('addMembers.trigger')]}
      stats={4}
      columns={10}
    />
  );
}
