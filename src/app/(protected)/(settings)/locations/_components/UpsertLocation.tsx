'use client';

import { useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { Button, createOverlay, Input, VStack } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';
import { useSWRConfig } from 'swr';

import { CACHE_KEY } from '@/utils/constants';

import { getDefaults } from '@/lib/zod';

import { upsertLocation } from '@/actions/location';
import { Dialog } from '@/components/Dialog';
import { Field } from '@/components/ui/field';
import { toaster } from '@/components/ui/toaster';
import {
  UpsertLocationSchema,
  type UpsertLocationSchemaValues,
} from '@/schemas/location';

export const UpsertLocation = createOverlay(({ action, item, ...rest }) => {
  const t = useTranslations('locations.upsert');
  const tCommon = useTranslations('common');
  const { mutate } = useSWRConfig();
  const [isPending, startTransition] = useTransition();

  const {
    reset,
    register,
    handleSubmit,
    formState: { isValid, errors },
  } = useForm({
    resolver: zodResolver(UpsertLocationSchema),
    defaultValues: getDefaults(UpsertLocationSchema, item),
  });

  const onSubmit = (data: UpsertLocationSchemaValues) => {
    const id = toaster.create({
      type: 'loading',
      title: t('savingToast'),
    });

    startTransition(async () => {
      const { success, message: title } = await upsertLocation(
        item.location_id,
        data,
      );

      toaster.update(id, {
        type: success ? 'success' : 'error',
        title,
      });

      if (success) {
        reset();
        mutate(CACHE_KEY.LOCATIONS);
      }
      if (action === 'Update') UpsertLocation.close('update-location');
    });
  };

  return (
    <Dialog.Shell
      {...rest}
      onSubmit={handleSubmit(onSubmit)}
      title={action === 'Add' ? t('addTitle') : t('updateTitle')}
    >
      <Dialog.Body>
        <VStack alignItems="stretch" gap={3}>
          <Field
            required
            label={t('name')}
            invalid={!!errors.name}
            errorText={errors.name?.message}
          >
            <Input
              placeholder={t('namePlaceholder')}
              disabled={isPending}
              {...register('name')}
            />
          </Field>
          <Field
            required
            label={t('address')}
            invalid={!!errors.address}
            errorText={errors.address?.message}
          >
            <Input
              placeholder={t('addressPlaceholder')}
              disabled={isPending}
              {...register('address')}
            />
          </Field>
        </VStack>
      </Dialog.Body>
      <Dialog.Footer>
        <Button
          type="submit"
          loadingText={t('saving')}
          loading={isPending}
          disabled={!isValid}
        >
          <Save /> {action === 'Add' ? tCommon('add') : tCommon('update')}
        </Button>
      </Dialog.Footer>
    </Dialog.Shell>
  );
});
