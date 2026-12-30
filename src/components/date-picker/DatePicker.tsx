'use client';

import {
  type Control,
  Controller,
  type FieldPath,
  type FieldValues,
} from 'react-hook-form';
import { useLocale } from 'next-intl';
import {
  DatePicker as ChakraDatePicker,
  type DatePickerRootProps,
  useFieldContext,
} from '@chakra-ui/react';
import { CalendarDays, X } from 'lucide-react';

import { formatCalendarDay } from '@/utils/datetime';

import { INTL_LOCALE } from '@/i18n/config';

import { Calendar, CALENDAR_POSITIONING, parseIsoDay } from './Calendar';
import DateInput from './DateInput';

export type DatePickerProps = {
  value: string;
  onChange: (value: string) => void;
} & Partial<{
  /** Days the calendar offers; a typed date is checked by the schema. */
  min: string;
  max: string;
  name: string;
  label: string;
  width: DatePickerRootProps['width'];
  disabled: boolean;
  readOnly: boolean;
  invalid: boolean;
  /** Hide the shortcut sidebar (e.g. a birth date has no useful shortcut). */
  presets: boolean;
  onBlur: () => void;
  rootProps: Partial<DatePickerRootProps>;
}>;

/** {@link DateInput} with a calendar, holding one ISO day; use {@link DatePickerField} with react-hook-form. */
export default function DatePicker({
  value,
  onChange,
  min,
  max,
  name,
  label,
  width = 'full',
  disabled,
  readOnly,
  invalid,
  presets = true,
  onBlur,
  rootProps,
}: DatePickerProps) {
  // `undefined` outside a `<Field>` - the context is registered non-strict.
  const field = useFieldContext() as
    ReturnType<typeof useFieldContext> | undefined;

  const locale = useLocale();
  const day = parseIsoDay(value);

  return (
    <ChakraDatePicker.Root
      // The calendar renders on first open, not with the page.
      lazyMount
      positioning={CALENDAR_POSITIONING}
      width={width}
      flexShrink={0}
      locale={INTL_LOCALE[locale]}
      size={{ base: 'sm', md: 'md' }}
      disabled={disabled ?? field?.disabled}
      readOnly={readOnly ?? field?.readOnly}
      invalid={invalid ?? field?.invalid}
      min={parseIsoDay(min)}
      max={parseIsoDay(max)}
      value={day ? [day] : []}
      format={formatCalendarDay}
      onValueChange={({ value }) => onChange(value[0]?.toString() ?? '')}
      onOpenChange={({ open }) => {
        if (!open) onBlur?.();
      }}
      {...rootProps}
    >
      <ChakraDatePicker.Control>
        <DateInput
          value={value}
          onChange={onChange}
          name={name}
          label={label}
          disabled={disabled}
          readOnly={readOnly}
          invalid={invalid}
          onBlur={onBlur}
          endElement={
            <ChakraDatePicker.IndicatorGroup>
              <ChakraDatePicker.ClearTrigger>
                <X size={14} />
              </ChakraDatePicker.ClearTrigger>
              <ChakraDatePicker.Trigger>
                <CalendarDays size={16} />
              </ChakraDatePicker.Trigger>
            </ChakraDatePicker.IndicatorGroup>
          }
        />
      </ChakraDatePicker.Control>
      <Calendar selection="single" presets={presets} min={min} max={max} />
    </ChakraDatePicker.Root>
  );
}

export type DatePickerFieldProps<
  TFieldValues extends FieldValues = FieldValues,
> = Omit<DatePickerProps, 'value' | 'onChange' | 'name'> & {
  control: Control<TFieldValues>;
  name: FieldPath<TFieldValues>;
};

/** {@link DatePicker} bound to a react-hook-form field. */
export function DatePickerField<TFieldValues extends FieldValues>({
  control,
  name,
  disabled,
  ...rest
}: DatePickerFieldProps<TFieldValues>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <DatePicker
          {...rest}
          name={field.name}
          value={(field.value as string) ?? ''}
          disabled={disabled ?? field.disabled}
          onChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    />
  );
}
