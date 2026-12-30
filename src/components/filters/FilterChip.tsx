import { Checkbox } from '@chakra-ui/react';
import { Check } from 'lucide-react';

/** Checkbox drawn as a chip that fits its text. */
export default function FilterChip({ children, ...props }: Checkbox.RootProps) {
  return (
    <Checkbox.Root
      gap={1}
      minHeight={8}
      paddingInline={3}
      borderWidth={1}
      borderRadius="full"
      cursor="pointer"
      colorPalette="cyan"
      _checked={{
        color: 'colorPalette.fg',
        bg: 'colorPalette.subtle',
        borderColor: 'colorPalette.solid',
      }}
      _focusVisible={{ focusVisibleRing: 'outside' }}
      {...props}
    >
      <Checkbox.HiddenInput />
      <Checkbox.Context>
        {({ checked }) => checked && <Check size={14} aria-hidden />}
      </Checkbox.Context>
      <Checkbox.Label textStyle="secondary">{children}</Checkbox.Label>
    </Checkbox.Root>
  );
}
