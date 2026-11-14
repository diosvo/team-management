import { getTranslations } from 'next-intl/server';

import ListPageSkeleton from '@/components/PageSkeleton';

export default async function SessionTemplatesLoading() {
  const t = await getTranslations('training.templates.header');
  const tc = await getTranslations('common');

  return (
    <ListPageSkeleton title={t('title')} actions={[tc('add')]} columns={7} />
  );
}
