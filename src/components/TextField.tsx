import type { PropsWithChildren } from 'react';
import { HStack, Text, VStack } from '@chakra-ui/react';

type InfoFieldProps = {
  label: string;
} & Partial<{
  icon: React.ElementType;
  direction: 'horizontal' | 'vertical';
}>;

export default function TextField({
  icon: IconComponent,
  label,
  children,
  direction = 'vertical',
}: PropsWithChildren<InfoFieldProps>) {
  if (direction === 'horizontal') {
    return (
      <HStack gap={1} textStyle="secondary" flexWrap="wrap" minWidth={0}>
        {IconComponent && <IconComponent size={14} color="GrayText" />}
        <Text color="GrayText">{label}:</Text>
        {children}
      </HStack>
    );
  }

  return (
    <VStack
      gap={1}
      textStyle="secondary"
      alignItems="start"
      minWidth={0}
      overflowWrap="anywhere"
    >
      <HStack gap={1}>
        {IconComponent && <IconComponent size={14} color="GrayText" />}
        <Text color="GrayText">{label}</Text>
      </HStack>
      {children}
    </VStack>
  );
}
