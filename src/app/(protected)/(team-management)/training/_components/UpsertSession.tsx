'use client';

import { useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { useLocale, useTranslations } from 'next-intl';
import {
  Button,
  CloseButton,
  createOverlay,
  Dialog,
  Input,
  Portal,
  SimpleGrid,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';

import {
  ESTABLISHED_DATE,
  SESSION_STATUS_SELECTION,
  SESSION_TYPE_SELECTION,
} from '@/utils/constants';
import { formatDatetime, formatDay } from '@/utils/datetime';

import { getDefaults } from '@/lib/zod';

import { upsertSession } from '@/actions/training-session';
import LocationSelection from '@/components/common/LocationSelection';
import { DatePickerField } from '@/components/date-picker/DatePicker';
import RadioGroupField from '@/components/RadioGroupField';
import { Field } from '@/components/ui/field';
import { toaster } from '@/components/ui/toaster';
import { useSelection } from '@/i18n/enums';
import {
  UpsertSessionSchema,
  type UpsertSessionSchemaValues,
} from '@/schemas/training';

import MinPlayersField from './MinPlayersField';

export const UpsertSession = createOverlay(({ action, item, ...rest }) => {
  const t = useTranslations('training.upsertSession');
  const tc = useTranslations('common');
  const locale = useLocale();
  const typeOptions = useSelection(SESSION_TYPE_SELECTION, 'sessionType');
  const statusOptions = useSelection(SESSION_STATUS_SELECTION, 'sessionStatus');
  const [isPending, startTransition] = useTransition();

  const {
    control,
    watch,
    reset,
    register,
    handleSubmit,
    formState: { isValid, errors },
  } = useForm({
    resolver: zodResolver(UpsertSessionSchema),
    defaultValues: getDefaults(UpsertSessionSchema, item),
  });

  const onSubmit = (data: UpsertSessionSchemaValues) => {
    const id = toaster.create({
      type: 'loading',
      title: action === 'Update' ? t('updating') : t('creating'),
    });

    startTransition(async () => {
      const { success, message } = await upsertSession(item.session_id, data);

      toaster.update(id, {
        type: success ? 'success' : 'error',
        title: message,
      });

      if (!success) return;
      reset();
      if (action === 'Update') UpsertSession.close('update-session');
    });
  };

  return (
    <Dialog.Root {...rest}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner as="form" onSubmit={handleSubmit(onSubmit)}>
          <Dialog.Content>
            <Dialog.CloseTrigger asChild>
              <CloseButton />
            </Dialog.CloseTrigger>
            <Dialog.Header>
              <Dialog.Title>
                {action === 'Update' ? t('updateTitle') : t('createTitle')}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3} mb={4}>
                <Field
                  required
                  label={tc('date')}
                  invalid={!!errors.date}
                  errorText={errors.date?.message}
                >
                  <DatePickerField
                    control={control}
                    name="date"
                    min={ESTABLISHED_DATE}
                  />
                </Field>
                <Field disabled readOnly label={t('day')}>
                  <Input
                    variant="flushed"
                    value={formatDay(watch('date'), undefined, locale)}
                  />
                </Field>
                <Field
                  required
                  label={t('startTime')}
                  invalid={!!errors.start_time}
                  errorText={errors.start_time?.message}
                >
                  <Input type="time" {...register('start_time')} />
                </Field>
                <Field
                  required
                  label={t('endTime')}
                  invalid={!!errors.end_time}
                  errorText={errors.end_time?.message}
                >
                  <Input type="time" {...register('end_time')} />
                </Field>
              </SimpleGrid>
              <VStack alignItems="stretch" gap={4}>
                <LocationSelection control={control} isDisabled={isPending} />
                <RadioGroupField
                  control={control}
                  name="type"
                  legend={tc('type')}
                  options={typeOptions}
                  columns={{ base: 2, sm: 4 }}
                />
                <RadioGroupField
                  control={control}
                  name="status"
                  legend={tc('status')}
                  options={statusOptions}
                  colorPalette="red"
                  columns={{ base: 2, sm: 3 }}
                />
                <MinPlayersField
                  control={control}
                  invalid={!!errors.min_players}
                  errorText={errors.min_players?.message}
                />
                <Field
                  label={t('notes')}
                  invalid={!!errors.notes}
                  errorText={errors.notes?.message}
                >
                  <Textarea
                    autoresize
                    maxLength={256}
                    placeholder={t('notesPlaceholder')}
                    {...register('notes')}
                  />
                </Field>
                {item.override_reason && (
                  <Text textStyle="caption" color="orange.fg">
                    {t('override', { reason: item.override_reason })}
                  </Text>
                )}
              </VStack>
            </Dialog.Body>
            <Dialog.Footer
              justifyContent="space-between"
              flexWrap="wrap"
              gap={2}
            >
              <Text textStyle="caption" color="GrayText">
                {item.updated_at &&
                  t('lastUpdated', { date: formatDatetime(item.updated_at) })}
              </Text>
              <Button
                type="submit"
                loadingText={t('savingButton')}
                loading={isPending}
                disabled={!isValid}
              >
                <Save /> {action === 'Update' ? tc('update') : tc('create')}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
});
