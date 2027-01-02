import { HStack, type StackProps } from '@chakra-ui/react';
import { MapPin } from 'lucide-react';

import { LocationLink } from '@/components/common/LocationSelection';

export default function EventPlace({
  name,
  size = 'secondary',
  ...props
}: {
  name: Nullish<string>;
  size?: 'secondary' | 'caption';
} & StackProps) {
  return (
    <HStack
      textStyle={size}
      color="fg.muted"
      width="full"
      minWidth={0}
      {...props}
    >
      <MapPin size={size === 'caption' ? 12 : 14} />
      <LocationLink name={name} minWidth={0} truncate />
    </HStack>
  );
}
