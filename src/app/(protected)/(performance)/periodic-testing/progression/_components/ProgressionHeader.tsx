import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@chakra-ui/react';
import { Table2 } from 'lucide-react';

import PageHeader from '@/components/PageHeader';

export default function ProgressionHeader() {
  const t = useTranslations('periodicTesting.progression');

  return (
    <PageHeader title={t('title')}>
      <Button asChild>
        <Link href="/periodic-testing">
          <Table2 size={14} />
          {t('results')}
        </Link>
      </Button>
    </PageHeader>
  );
}
