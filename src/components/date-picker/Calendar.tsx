'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Button,
  DatePicker as ChakraDatePicker,
  type DateValue,
  parseDate,
  Portal,
  Span,
  Stack,
  useDatePickerContext,
} from '@chakra-ui/react';

import {
  type DateSelection,
  formatDayHint,
  getPresets,
  isWithinBounds,
  parseLocaleDate,
} from '@/utils/datetime';

import type { DateBounds, DateRange } from '@/types/common';

/* --------------------------------- Helpers -------------------------------- */

/** ISO day (`yyyy-MM-dd`) to the machine's calendar day; `undefined` if malformed. */
export const parseIsoDay = (value?: string): DateValue | undefined => {
  try {
    return value ? (parseDate(value) as DateValue) : undefined;
  } catch {
    return undefined;
  }
};

/** Typed `30/08/2026` back into the machine's calendar day. */
export const parseDisplayString = (value: string): DateValue | undefined => {
  const parsed = parseLocaleDate(value);
  return parsed ? (parseDate(parsed) as DateValue) : undefined;
};

/** The machine's value: both ends for `range`, the day for `single`; drops malformed ends. */
export const toSelection = (
  { from, to }: DateRange,
  selection: DateSelection,
): Array<DateValue> => {
  const days = selection === 'range' ? [from, to] : [from];
  const parsed = days.map(parseIsoDay);
  return parsed.every(Boolean) ? (parsed as Array<DateValue>) : [];
};

export const isSameSelection = (a: Array<DateValue>, b: Array<DateValue>) =>
  a.length === b.length &&
  a.every((day, index) => {
    const other = b[index];
    return other !== undefined && day.compare(other) === 0;
  });

/* -------------------------------- Calendar -------------------------------- */

/** Slides over the trigger when neither side has room (phones). */
export const CALENDAR_POSITIONING = { overlap: true } as const;

type PresetButtonProps = {
  id: string;
  label: string;
  range: DateRange;
  selection: DateSelection;
};

/** One shortcut in the sidebar, highlighted while it is the selection. */
const PresetButton = ({
  id,
  range,
  selection,
  ...props
}: PresetButtonProps) => {
  const t = useTranslations('components.datePicker.presets');
  const locale = useLocale();
  const ctx = useDatePickerContext();
  const value = toSelection(range, selection);
  const active = isSameSelection(ctx.value, value);
  const label = t.has(id as never) ? t(id as never) : props.label;
  const hint =
    selection === 'range'
      ? `${formatDayHint(range.from, locale)} – ${formatDayHint(range.to, locale)}`
      : formatDayHint(range.from, locale);

  return (
    <ChakraDatePicker.PresetTrigger value={value} asChild>
      <Button
        size="xs"
        variant="ghost"
        width="full"
        justifyContent="space-between"
        fontWeight="normal"
        gap={3}
        // The machine's own "<date> to <date>" label would hide this one.
        aria-label={label}
        aria-pressed={active}
        data-selected={active ? '' : undefined}
        _selected={{ layerStyle: 'fill.subtle' }}
      >
        <Span>{label}</Span>
        <Span color="fg.muted" fontVariantNumeric="tabular-nums">
          {hint}
        </Span>
      </Button>
    </ChakraDatePicker.PresetTrigger>
  );
};

type CalendarProps = DateBounds & {
  selection: DateSelection;
  /** Hide the shortcut sidebar (e.g. a birth date has no useful shortcut). */
  presets?: boolean;
};

/** Shared popover: preset sidebar beside the three drill-down views. */
export const Calendar = ({
  selection,
  presets = true,
  min,
  max,
}: CalendarProps) => {
  const shortcuts = useMemo(
    () =>
      getPresets(selection).filter(({ range }) =>
        isWithinBounds(range, { min, max }),
      ),
    [selection, min, max],
  );

  return (
    <Portal>
      <ChakraDatePicker.Positioner>
        <ChakraDatePicker.Content
          width="fit-content"
          maxWidth="calc(100dvw - {spacing.4})"
          // Only scrolls on a screen shorter than the calendar.
          maxHeight="var(--available-height)"
          overflowY="auto"
        >
          {/* Presets stack above the calendar on phones. */}
          <Stack
            direction={{ base: 'column', md: 'row' }}
            alignItems={{ base: 'stretch', md: 'start' }}
            gap={3}
          >
            {presets && shortcuts.length > 0 && (
              <Stack
                gap={0}
                minWidth={{
                  base: 'auto',
                  md: selection === 'range' ? '56' : '44',
                }}
                paddingEnd={{ base: 0, md: 3 }}
                paddingBottom={{ base: 2, md: 0 }}
                borderEndWidth={{ base: 0, md: '1px' }}
                borderBottomWidth={{ base: '1px', md: 0 }}
              >
                {shortcuts.map((preset) => (
                  <PresetButton
                    key={preset.id}
                    selection={selection}
                    {...preset}
                  />
                ))}
              </Stack>
            )}
            <Stack gap={0} flex="1" minWidth={0}>
              <ChakraDatePicker.View view="day">
                <ChakraDatePicker.Header />
                <ChakraDatePicker.DayTable />
              </ChakraDatePicker.View>
              <ChakraDatePicker.View view="month">
                <ChakraDatePicker.Header />
                <ChakraDatePicker.MonthTable />
              </ChakraDatePicker.View>
              <ChakraDatePicker.View view="year">
                <ChakraDatePicker.Header />
                <ChakraDatePicker.YearTable />
              </ChakraDatePicker.View>
            </Stack>
          </Stack>
        </ChakraDatePicker.Content>
      </ChakraDatePicker.Positioner>
    </Portal>
  );
};
