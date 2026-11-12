import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@chakra-ui/react';
import { Plus } from 'lucide-react';

import Authorized from '@/components/Authorized';
import PageHeader from '@/components/PageHeader';

export default function TestingHeader() {
  const t = useTranslations('periodicTesting.header');

  return (
    <PageHeader title={t('title')}>
      {/* Progression and Test Types live in the sidebar's Performance group. */}
      <Authorized resource="periodic-testing" action="create">
        <Button asChild>
          <Link href="/periodic-testing/add-result">
            <Plus size={14} />
            {t('addResult')}
          </Link>
        </Button>
      </Authorized>
    </PageHeader>
  );
}
