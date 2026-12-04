'use client';

import { useTranslations } from 'next-intl';

import PageHeader, { AddButton } from '@/components/PageHeader';

import { UpsertTemplate } from './UpsertTemplate';

export default function TemplatesHeader() {
  const t = useTranslations('training.templates.header');

  return (
    <PageHeader title={t('title')}>
      <AddButton
        resource="training"
        onClick={() =>
          UpsertTemplate.open('add-template', {
            action: 'Add',
            item: { template_id: '' },
          })
        }
      />
    </PageHeader>
  );
}
