'use client';

import {
  type Control,
  Controller,
  type FieldValues,
  type Path,
} from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { isNil } from 'es-toolkit';

import { Field } from '@/components/ui/field';
import {
  NumberInputField,
  NumberInputRoot,
} from '@/components/ui/number-input';

type MinPlayersFieldProps<T extends FieldValues> = {
  control: Control<T>;
} & Partial<{
  invalid: boolean;
  errorText: string;
}>;

/** Squad threshold shared by the session and template forms. */
export default function MinPlayersField<T extends FieldValues>({
  control,
  invalid,
  errorText,
}: MinPlayersFieldProps<T>) {
  const t = useTranslations('training.minPlayers');
  return (
    <Field
      label={t('label')}
      helperText={t('helper')}
      invalid={invalid}
      errorText={errorText}
    >
      <Controller
        name={'min_players' as Path<T>}
        control={control}
        render={({ field }) => (
          <NumberInputRoot
            width="full"
            min={1}
            max={50}
            name={field.name}
            disabled={field.disabled}
            value={isNil(field.value) ? '' : String(field.value)}
            onValueChange={({ value }) => field.onChange(value)}
          >
            <NumberInputField onBlur={field.onBlur} />
          </NumberInputRoot>
        )}
      />
    </Field>
  );
}
