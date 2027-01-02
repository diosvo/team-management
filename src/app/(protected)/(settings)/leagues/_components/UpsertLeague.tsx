'use client';

import { useEffect, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import {
  Button,
  createOverlay,
  Input,
  Stack,
  Textarea,
  VStack,
} from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';
import { useSWRConfig } from 'swr';
import useSWRImmutable from 'swr/immutable';

import { CACHE_KEY, ESTABLISHED_DATE } from '@/utils/constants';

import { getDefaults } from '@/lib/zod';

import { getPlayersInLeague, upsertLeague } from '@/actions/league';
import { DatePickerField } from '@/components/date-picker/DatePicker';
import { Dialog } from '@/components/Dialog';
import { Field } from '@/components/ui/field';
import { toaster } from '@/components/ui/toaster';
import {
  PlayerSelection,
  SelectedPlayers,
} from '@/components/user/PlayerSelection';
import type { PlayerOption } from '@/db/user';
import {
  UpsertLeagueSchema,
  type UpsertLeagueSchemaValues,
} from '@/schemas/league';

export const UpsertLeague = createOverlay(({ action, item, ...rest }) => {
  const t = useTranslations('leagues.upsert');
  const tCommon = useTranslations('common');
  const { mutate } = useSWRConfig();
  const [isPending, startTransition] = useTransition();

  const [selection, setSelection] = useState<Array<PlayerOption>>([]);

  const { data: playersInLeague } = useSWRImmutable(
    action === 'Update' && item.league_id
      ? CACHE_KEY.PLAYERS_IN_LEAGUE(item.league_id)
      : null,
    () => getPlayersInLeague(item.league_id),
  );

  useEffect(() => {
    if (playersInLeague) setSelection(playersInLeague);
  }, [playersInLeague]);

  const {
    reset,
    control,
    register,
    handleSubmit,
    formState: { isValid, errors },
  } = useForm({
    resolver: zodResolver(UpsertLeagueSchema),
    defaultValues: getDefaults(UpsertLeagueSchema, item),
  });

  const onSubmit = (data: UpsertLeagueSchemaValues) => {
    const id = toaster.create({
      type: 'loading',
      title: t('savingToast'),
    });

    startTransition(async () => {
      const { success, message } = await upsertLeague(
        item.league_id,
        data,
        // Until the saved players load, leave them as they are
        action === 'Update' && !playersInLeague
          ? undefined
          : selection.map(({ id }) => id),
      );

      toaster.update(id, {
        type: success ? 'success' : 'error',
        title: success ? (
          t('saved')
        ) : (
          <>
            {message.split('\n').map((msg, index) => (
              <p key={index}>{msg}</p>
            ))}
          </>
        ),
      });

      if (success) {
        reset();
        setSelection([]);
        mutate(CACHE_KEY.LEAGUES);

        if (item.league_id) {
          mutate(CACHE_KEY.PLAYERS_IN_LEAGUE(item.league_id));
        }
        if (action === 'Update') UpsertLeague.close('update-league');
      }
    });
  };

  return (
    <Dialog.Shell {...rest} onSubmit={handleSubmit(onSubmit)}>
      <Dialog.Header>
        <Dialog.Title>
          {action === 'Add' ? t('addTitle') : t('updateTitle')}
        </Dialog.Title>
      </Dialog.Header>
      <Dialog.Body>
        <VStack alignItems="stretch" gap={4}>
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
          <Stack
            direction={{ base: 'column', sm: 'row' }}
            alignItems={{ base: 'stretch', sm: 'start' }}
            gap={4}
          >
            <Field
              required
              label={t('startDate')}
              invalid={!!errors.start_date}
              errorText={errors.start_date?.message}
            >
              <DatePickerField
                control={control}
                name="start_date"
                min={ESTABLISHED_DATE}
                disabled={isPending}
              />
            </Field>
            <Field
              required
              label={t('endDate')}
              invalid={!!errors.end_date}
              errorText={errors.end_date?.message}
            >
              <DatePickerField
                control={control}
                name="end_date"
                min={ESTABLISHED_DATE}
                disabled={isPending}
              />
            </Field>
          </Stack>
          <Field label={t('description')}>
            <Textarea
              autoresize
              maxLength={128}
              placeholder={t('descriptionPlaceholder')}
              disabled={isPending}
              {...register('description')}
            />
          </Field>
          <PlayerSelection
            selection={selection}
            onSelectionChange={setSelection}
          />
          <SelectedPlayers
            selection={selection}
            onSelectionChange={setSelection}
            borderWidth={1}
            borderRadius="sm"
            borderStyle="dashed"
          />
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
