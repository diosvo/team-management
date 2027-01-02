'use client';

import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { Span, Stack } from '@chakra-ui/react';

import { CACHE_KEY } from '@/utils/constants';

import { getLocations } from '@/actions/location';

import AppLink, { type AppLinkProps } from '../AppLink';
import { SearchableSelectField } from '../SearchableSelect';

type LocationSelectionProps<TFieldValues extends FieldValues = FieldValues> = {
  control: Control<TFieldValues>;
  isDisabled?: boolean;
};

type LocationLinkProps = Omit<AppLinkProps, 'href'> & {
  name: Nullish<string>;
  /** What Google Maps searches for; defaults to the name */
  address?: string;
};

export function LocationLink({
  name,
  address,
  children,
  ...props
}: LocationLinkProps) {
  const t = useTranslations('components.locationLink');
  if (!name) return t('unknown');
  const href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || name)}`;

  return (
    <AppLink href={href} external {...props}>
      {children ?? name}
    </AppLink>
  );
}

export default function LocationSelection<TFieldValues extends FieldValues>({
  control,
  isDisabled,
}: LocationSelectionProps<TFieldValues>) {
  return (
    <SearchableSelectField
      multiple={false}
      control={control}
      name={'location_id' as FieldPath<TFieldValues>}
      label={CACHE_KEY.LOCATIONS}
      action={getLocations}
      fieldProps={{
        required: true,
        disabled: isDisabled,
      }}
      itemToString={({ name }) => name}
      itemToValue={({ location_id }) => location_id}
      renderItem={(item) => (
        <Stack gap={0}>
          {item.name}
          <Span color="fg.muted" textStyle="caption">
            {item.address}
          </Span>
        </Stack>
      )}
    />
  );
}
