import { HStack, SimpleGrid, Skeleton, Stack, VStack } from '@chakra-ui/react';

export default function Loading() {
  return (
    <Stack gap={6} width="full" maxWidth="7xl" marginInline="auto">
      <HStack gap={4}>
        <Skeleton boxSize={{ base: 20, md: 28 }} borderRadius="l2" />
        <VStack flex={1} alignItems="start">
          <Skeleton height={7} width={{ base: 40, md: 56 }} />
          <Skeleton height={5} width={{ base: 44, md: 64 }} />
        </VStack>
      </HStack>
      <Skeleton height={11} width={64} />
      <SimpleGrid columns={{ base: 1, lg: 2 }} gap={6} alignItems="start">
        <Skeleton height="300px" />
        <Skeleton height="260px" />
      </SimpleGrid>
    </Stack>
  );
}
