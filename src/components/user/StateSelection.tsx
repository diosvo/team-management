'use client';

import {
  type Control,
  Controller,
  type FieldPath,
  type FieldValues,
} from 'react-hook-form';
import { useTranslations } from 'next-intl';
import {
  createListCollection,
  Portal,
  Select,
  type SelectRootProps,
} from '@chakra-ui/react';

import { USER_STATE_SELECTION } from '@/utils/constants';
import { getColor } from '@/utils/helper';

import { Field } from '@/components/ui/field';
import { Status } from '@/components/ui/status';
import { useSelection } from '@/i18n/enums';

type StateSelectionProps = Omit<SelectRootProps, 'collection'> &
  Partial<{
    placeholder: string;
    contentRef: React.RefObject<Nullable<HTMLDivElement>>;
  }>;

export function StateSelection({
  contentRef,
  placeholder,
  ...props
}: StateSelectionProps) {
  const t = useTranslations('components.stateSelection');
  const states = createListCollection({
    items: useSelection(USER_STATE_SELECTION, 'userState'),
  });

  return (
    <Select.Root {...props} collection={states}>
      <Select.HiddenSelect />
      <Select.Control>
        <Select.Trigger>
          <Select.ValueText placeholder={placeholder ?? t('state')} />
        </Select.Trigger>
        <Select.IndicatorGroup>
          {props.multiple && <Select.ClearTrigger />}
          <Select.Indicator />
        </Select.IndicatorGroup>
      </Select.Control>
      <Portal container={contentRef}>
        <Select.Positioner>
          <Select.Content>
            {states.items.map((state) => (
              <Select.Item item={state} key={state.value}>
                <Status colorPalette={getColor(state.value)}>
                  {state.label}
                </Status>
                <Select.ItemIndicator />
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Positioner>
      </Portal>
    </Select.Root>
  );
}

type StateSelectProps<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPath<T>;
} & Partial<{
  contentRef: React.RefObject<Nullable<HTMLDivElement>>;
  disabled: boolean;
  error: string;
}>;

export function ControlledStateSelection<T extends FieldValues>({
  control,
  name,
  contentRef,
  disabled = false,
  error,
}: StateSelectProps<T>) {
  const t = useTranslations('components.stateSelection');
  return (
    <Field required label={t('state')} invalid={!!error} errorText={error}>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <StateSelection
            value={[field.value]}
            disabled={disabled}
            contentRef={contentRef}
            onInteractOutside={() => field.onBlur()}
            onValueChange={({ value }) => field.onChange(value[0])}
          />
        )}
      />
    </Field>
  );
}
