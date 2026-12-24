'use client';

import type { PropsWithChildren, ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import {
  DataList,
  Heading,
  HStack,
  Separator,
  Stack,
  Text,
} from '@chakra-ui/react';

export function DetailList({
  columns = 2,
  children,
}: PropsWithChildren<{ columns?: 2 | 3 }>) {
  return (
    <DataList.Root
      orientation="vertical"
      display="grid"
      rowGap={4}
      columnGap={6}
      gridTemplateColumns={{
        base: 'repeat(2, minmax(0, 1fr))',
        md: `repeat(${columns}, minmax(0, 1fr))`,
      }}
    >
      {children}
    </DataList.Root>
  );
}

/** A horizontal rule with the group's title in the middle: "—— Jersey ——". */
export function SectionRule({ title }: { title: string }) {
  return (
    <HStack>
      <Separator flex={1} />
      <Heading as="h4" textStyle="xs" fontWeight="medium" color="fg.muted">
        {title}
      </Heading>
      <Separator flex={1} />
    </HStack>
  );
}

export function DetailSection({
  title,
  children,
}: PropsWithChildren<{ title: string }>) {
  return (
    <Stack as="section" gap={4}>
      <SectionRule title={title} />
      <DetailList>{children}</DetailList>
    </Stack>
  );
}

/** One row; an empty value reads "Not provided" rather than a bare dash. */
export function DetailItem({
  label,
  children,
}: {
  label: string;
  children?: ReactNode;
}) {
  const t = useTranslations('profile');
  const isEmpty =
    children === null ||
    children === undefined ||
    children === false ||
    children === '';

  return (
    <DataList.Item minWidth={0} gap={0.5}>
      <DataList.ItemLabel textStyle="xs" fontWeight="semibold">
        {label}
      </DataList.ItemLabel>
      <DataList.ItemValue minWidth={0} overflowWrap="anywhere">
        {isEmpty ? <Text color="fg.subtle">{t('notProvided')}</Text> : children}
      </DataList.ItemValue>
    </DataList.Item>
  );
}
