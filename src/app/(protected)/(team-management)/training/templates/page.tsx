import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { getTemplates } from '@/actions/session-template';

import TemplatesHeader from './_components/TemplatesHeader';
import TemplatesTable from './_components/TemplatesTable';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('training.templates.metadata');
  return { title: t('title'), description: t('description') };
}

export default async function SessionTemplatesPage() {
  const data = await getTemplates();

  return (
    <>
      <TemplatesHeader />
      <TemplatesTable data={data} />
    </>
  );
}
