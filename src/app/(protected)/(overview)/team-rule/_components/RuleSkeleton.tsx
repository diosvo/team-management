import { useTranslations } from 'next-intl';
import { Button, HStack, Skeleton, SkeletonText } from '@chakra-ui/react';
import { Copy } from 'lucide-react';

import PageTitle from '@/components/PageTitle';

/** Mirrors `TextEditor` in preview mode: title + copy action, then the content. */
export default function RuleSkeleton() {
  const t = useTranslations('teamRule');
  const tEditor = useTranslations('components.textEditor');

  return (
    <>
      <HStack justifyContent="space-between" flexWrap="wrap">
        <PageTitle title={t('title')} />
        <Skeleton>
          <Button size="sm">
            <Copy />
            {tEditor('copy')}
          </Button>
        </Skeleton>
      </HStack>
      <SkeletonText noOfLines={24} height={5} gap={4} />
    </>
  );
}
