'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Fieldset, HStack, IconButton } from '@chakra-ui/react';

import { weekdayName } from '@/utils/datetime';

import { Tooltip } from '@/components/ui/tooltip';

/** ISO weekdays, Monday first. */
const WEEK = [1, 2, 3, 4, 5, 6, 7] as const;

type WeekdayPickerProps = {
  legend: React.ReactNode;
  value: Array<number>;
  onChange: (value: Array<number>) => void;
} & Partial<{
  invalid: boolean;
  errorText: string;
  disabled: boolean;
}>;

/** Google Calendar-style "Repeat on": one round toggle per weekday. */
export default function WeekdayPicker({
  legend,
  value,
  onChange,
  invalid,
  errorText,
  disabled,
}: WeekdayPickerProps) {
  const locale = useLocale();
  const t = useTranslations('validation');

  const toggle = (day: number) =>
    onChange(
      value.includes(day)
        ? value.filter((picked) => picked !== day)
        : [...value, day].sort((a, b) => a - b),
    );

  return (
    <Fieldset.Root invalid={invalid} disabled={disabled}>
      <Fieldset.Legend color="GrayText">{legend}</Fieldset.Legend>
      <HStack wrap="wrap" marginTop={2}>
        {WEEK.map((day) => {
          const pressed = value.includes(day);
          const name = weekdayName(day, 'EEEE', locale);
          return (
            <Tooltip key={day} content={name} showArrow>
              <IconButton
                size="sm"
                rounded="full"
                variant={pressed ? 'solid' : 'subtle'}
                aria-pressed={pressed}
                aria-label={name}
                onClick={() => toggle(day)}
              >
                {weekdayName(day, 'EEEEE', locale)}
              </IconButton>
            </Tooltip>
          );
        })}
      </HStack>
      {errorText && (
        <Fieldset.ErrorText>
          {/* Schema messages are `validation` keys, as in `Field` */}
          {t.has(errorText as never) ? t(errorText as never) : errorText}
        </Fieldset.ErrorText>
      )}
    </Fieldset.Root>
  );
}
