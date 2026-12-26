import { getTranslations } from 'next-intl/server';

import PageHeader from '@/components/PageHeader';

import EmailPreview from './_components/EmailPreview';
import ResendLink from './_components/ResendLink';

/** Static samples and a plain link: rendered for real. */
export default async function Loading() {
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
