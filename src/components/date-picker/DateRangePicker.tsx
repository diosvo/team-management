'use client';

import { type ReactNode, useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Button,
  DatePicker as ChakraDatePicker,
  type DatePickerRootProps,
  type DateValue,
  Span,
} from '@chakra-ui/react';
import { CalendarSearch } from 'lucide-react';

import {
  type DateSelection,
  describeRange,
  findPreset,
  formatCalendarDay,
} from '@/utils/datetime';

import { CloseButton } from '@/components/ui/close-button';
import useSyncedState from '@/hooks/use-synced-state';
import { INTL_LOCALE } from '@/i18n/config';
import type { DateRange } from '@/types/common';

import {
  Calendar,
  CALENDAR_POSITIONING,
  isSameSelection,
  parseIsoDay,
  toSelection,
} from './Calendar';

export type DateRangePickerProps = {
  value: DateRange;
  onChange: (value: DateRange) => void;
} & Partial<{
  /** `single` commits a one-day window (`from === to`). Defaults to `range`. */
  selection: DateSelection;
  min: string;
  max: string;
  label: string;
  placeholder: string;
  disabled: boolean;
  width: DatePickerRootProps['width'];
  /** Leads the trigger text; defaults to a calendar icon. */
  icon: ReactNode;
  /** For an optional window: shows a clear button while one is set. */
  onClear: () => void;
}>;

/**
 * Button-triggered filter for the `?from=&to=` window.
 * - The trigger shows the committed window.
 * - Commits once via `onChange`: a day, both range ends, or a preset.
 * - A half-picked range is dropped on close.
 */
export function DateRangePicker({
  value,
  onChange,
  selection = 'range',
  min,
  max,
  label,
  placeholder,
  disabled,
  width = { base: 'full', sm: 'max-content' },
  icon = <CalendarSearch size={16} />,
  onClear,
}: DateRangePickerProps) {
  const t = useTranslations('components.datePicker');
  const locale = useLocale();
  const committed = useMemo(
    () => toSelection(value, selection),
    [value.from, value.to, selection],
  );
  // Keep the first tap synced so a range isn't swallowed.
  const [selected, setSelected] = useSyncedState(committed);
  const size = selection === 'range' ? 2 : 1;

  const handleValueChange = (next: Array<DateValue>) => {
    setSelected(next);
    const [from, to = from] = size === 2 ? next : [next[0]];
    if (
      next.length === size &&
      from &&
      to &&
      !isSameSelection(next, committed)
    ) {
      onChange({ from: from.toString(), to: to.toString() });
    }
  };

  const isSet = Boolean(value.from && value.to);
  const preset = isSet ? findPreset(value, selection) : undefined;
  const text = !isSet
    ? (placeholder ?? t('allTime'))
    : preset && t.has(`presets.${preset.id}` as never)
      ? t(`presets.${preset.id}` as never)
      : describeRange(value, selection);
  const clearable = Boolean(onClear) && isSet;

  return (
    <ChakraDatePicker.Root
      // The calendar renders on first open, not with the page.
      lazyMount
      positioning={CALENDAR_POSITIONING}
      selectionMode={selection}
      width={width}
      flexShrink={{ base: 1, sm: 0 }}
      minWidth={0}
      locale={INTL_LOCALE[locale]}
      size={{ base: 'sm', md: 'md' }}
      disabled={disabled}
      min={parseIsoDay(min)}
      max={parseIsoDay(max)}
      value={selected}
      format={formatCalendarDay}
      onValueChange={({ value }) => handleValueChange(value)}
      onOpenChange={({ open }) => {
        if (!open) setSelected(committed);
      }}
    >
      <ChakraDatePicker.Control>
        {/* `unstyled`: the trigger slot is a 24x24 icon button otherwise. */}
        <ChakraDatePicker.Trigger asChild unstyled>
          <Button
            variant="outline"
            fontWeight="normal"
            width="full"
            whiteSpace="nowrap"
            // Room for the overlaid clear button.
            paddingEnd={clearable ? '8' : undefined}
            aria-label={label ? `${label}: ${text}` : text}
          >
            {icon}
            <Span truncate>{text}</Span>
          </Button>
        </ChakraDatePicker.Trigger>
        {clearable && (
          // Overlaid on the trigger's end (a button can't nest in a button).
          <ChakraDatePicker.IndicatorGroup>
            <CloseButton
              size="2xs"
              disabled={disabled}
              aria-label={label ? t('clearLabel', { label }) : t('clearDates')}
              onClick={onClear}
            />
          </ChakraDatePicker.IndicatorGroup>
        )}
      </ChakraDatePicker.Control>
      <Calendar selection={selection} min={min} max={max} />
    </ChakraDatePicker.Root>
  );
}
