import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import PageHeader from '@/components/PageHeader';

import EmailPreview from './_components/EmailPreview';
import ResendLink from './_components/ResendLink';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('emails.metadata');
  return { title: t('title'), description: t('description') };
}

/** Email template previews; sent emails live in the Resend dashboard. */
export default async function EmailPreviewPage() {
  const t = await getTranslations('emails');

  return (
    <>
      <PageHeader title={t('previewTitle')}>
        <ResendLink />
      </PageHeader>
      <EmailPreview />
    </>
  );
}
