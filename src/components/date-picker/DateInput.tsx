'use client';

import { type ClipboardEvent, type ReactNode, useRef, useState } from 'react';
import {
  type Control,
  Controller,
  type FieldPath,
  type FieldValues,
} from 'react-hook-form';
import { useLocale, useTranslations } from 'next-intl';
import {
  DateInput as ChakraDateInput,
  type DateInputRootProps,
  useFieldContext,
} from '@chakra-ui/react';

import { CloseButton } from '@/components/ui/close-button';
import { INTL_LOCALE } from '@/i18n/config';

import { parseDisplayString, parseIsoDay } from './Calendar';

const SEGMENTS = ['day', 'month', 'year'] as const;
type SegmentName = (typeof SEGMENTS)[number];

const isSegmentName = (type: string): type is SegmentName =>
  SEGMENTS.includes(type as SegmentName);

export type DateInputProps = {
  value: string;
  onChange: (value: string) => void;
} & Partial<{
  name: string;
  label: string;
  width: DateInputRootProps['width'];
  disabled: boolean;
  readOnly: boolean;
  invalid: boolean;
  /** For an optional date: allows no date and shows a clear button. */
  clearable: boolean;
  onBlur: () => void;
  /** Overlaid on the input's end, in place of the clear button. */
  endElement: ReactNode;
}>;

/**
 * Typed `dd/mm/yyyy` input holding one ISO day.
 * - A half-typed date returns to the saved one on blur.
 * - No `min`/`max`: the machine would rewrite the typed year, so limits
 *   belong in the schema.
 * - Use {@link DateInputField} with react-hook-form.
 */
export default function DateInput({
  value,
  onChange,
  name,
  label,
  width = 'full',
  disabled,
  readOnly,
  invalid,
  clearable = false,
  onBlur,
  endElement,
}: DateInputProps) {
  // `undefined` outside a `<Field>` - the context is registered non-strict.
  const field = useFieldContext() as
    ReturnType<typeof useFieldContext> | undefined;

  const t = useTranslations('components.datePicker');
  const locale = useLocale();
  const controlRef = useRef<HTMLDivElement>(null);
  // Remounting drops a half-typed date; the machine only resyncs on a new value.
  const [revision, setRevision] = useState(0);

  const day = parseIsoDay(value);
  const isDisabled = disabled ?? field?.disabled;
  const isReadOnly = readOnly ?? field?.readOnly;
  const canClear = clearable && Boolean(day) && !isDisabled && !isReadOnly;

  const handleChange = (next: string) => {
    if (next || clearable) onChange(next);
  };

  const handleBlur = () => {
    if (controlRef.current?.querySelector('[data-placeholder-shown]')) {
      setRevision((current) => current + 1);
    }
    onBlur?.();
  };

  // The machine only accepts a pasted ISO day.
  const handlePaste = (event: ClipboardEvent) => {
    const pasted = parseDisplayString(
      event.clipboardData.getData('text').trim(),
    );
    if (!pasted || isDisabled || isReadOnly) return;
    event.preventDefault();
    event.stopPropagation();
    onChange(pasted.toString());
  };

  return (
    <ChakraDateInput.Root
      key={revision}
      position="relative"
      width={width}
      locale={INTL_LOCALE[locale]}
      size={{ base: 'sm', md: 'md' }}
      shouldForceLeadingZeros
      name={name}
      // The input does not read the field context; point the label at us.
      ids={field ? { label: () => field.ids.label } : undefined}
      disabled={isDisabled}
      readOnly={isReadOnly}
      invalid={invalid ?? field?.invalid}
      value={day ? [day] : []}
      onValueChange={({ value }) => handleChange(value[0]?.toString() ?? '')}
      onFocusChange={({ focused }) => {
        if (!focused) handleBlur();
      }}
    >
      <ChakraDateInput.Control ref={controlRef} onPasteCapture={handlePaste}>
        <ChakraDateInput.Context>
          {(input) => (
            <ChakraDateInput.SegmentGroup
              aria-label={label}
              aria-describedby={field?.ariaDescribedby}
              // iOS Safari zooms the page when focusing text under 16px.
              textStyle={{ base: 'md', md: 'sm' }}
              fontVariantNumeric="tabular-nums"
            >
              {input.getSegments().map((segment, index) => (
                <ChakraDateInput.Segment
                  key={index}
                  segment={segment}
                  {...(isSegmentName(segment.type) && {
                    'aria-label': t(`segments.${segment.type}`),
                    'aria-errormessage':
                      field?.getInputProps()['aria-errormessage'],
                  })}
                />
              ))}
            </ChakraDateInput.SegmentGroup>
          )}
        </ChakraDateInput.Context>
      </ChakraDateInput.Control>
      {/* Outside the control: focus moving to a button must count as a blur. */}
      {endElement ??
        (canClear && (
          <CloseButton
            size="2xs"
            position="absolute"
            insetEnd="2"
            top="50%"
            transform="translateY(-50%)"
            aria-label={label ? t('clearLabel', { label }) : t('clearDate')}
            onClick={() => onChange('')}
          />
        ))}
      <ChakraDateInput.HiddenInput />
    </ChakraDateInput.Root>
  );
}

export type DateInputFieldProps<
  TFieldValues extends FieldValues = FieldValues,
> = Omit<DateInputProps, 'value' | 'onChange' | 'name' | 'endElement'> & {
  control: Control<TFieldValues>;
  name: FieldPath<TFieldValues>;
};

/** {@link DateInput} bound to a react-hook-form field; no date is `null`. */
export function DateInputField<TFieldValues extends FieldValues>({
  control,
  name,
  disabled,
  onBlur,
  ...rest
}: DateInputFieldProps<TFieldValues>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <DateInput
          {...rest}
          name={field.name}
          value={(field.value as string) ?? ''}
          disabled={disabled ?? field.disabled}
          onChange={(value) => field.onChange(value || null)}
          onBlur={() => {
            field.onBlur();
            onBlur?.();
          }}
        />
      )}
    />
  );
}
