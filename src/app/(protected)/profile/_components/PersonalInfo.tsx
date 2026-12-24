'use client';

import { useId, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import {
  Badge,
  HStack,
  IconButton,
  Input,
  Link,
  SimpleGrid,
  Span,
  Stack,
  Text,
} from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { differenceInYears } from 'date-fns';
import { Edit, Eye, EyeOff, Save } from 'lucide-react';

import { formatDate, formatDatetime } from '@/utils/datetime';
import { visibleEmail } from '@/utils/email';
import { maskId } from '@/utils/formatter';

import { getDefaults } from '@/lib/zod';

import { updatePersonalInfo } from '@/actions/user';
import { DatePickerField } from '@/components/date-picker/DatePicker';
import { Card } from '@/components/ui/card';
import { CloseButton } from '@/components/ui/close-button';
import { Field } from '@/components/ui/field';
import { toaster } from '@/components/ui/toaster';
import { Tooltip } from '@/components/ui/tooltip';
import type { User } from '@/drizzle/schema/user';
import usePermissions from '@/hooks/use-permissions';
import {
  EditPersonalInfoSchema,
  type EditPersonalInfoValues,
} from '@/schemas/user';

import { DetailItem, DetailList } from './DetailList';

/** Citizen ID masked to its last 4; admins and captains get an eye toggle. */
function CitizenId({ value }: { value: string }) {
  const t = useTranslations('profile.personal');
  const { isAdmin, isCaptain } = usePermissions();
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
  const label = isRevealed ? t('hideCitizenId') : t('showCitizenId');

  return (
    <HStack gap={1}>
      <Text as="span" fontVariantNumeric="tabular-nums">
        {isRevealed ? value : maskId(value)}
      </Text>
      {(isAdmin || isCaptain) && (
        <Tooltip content={label}>
          <IconButton
            // Never submit a surrounding form.
            type="button"
            size="2xs"
            variant="ghost"
            aria-label={label}
            onClick={() => setIsRevealed((revealed) => !revealed)}
          >
            {isRevealed ? <EyeOff /> : <Eye />}
          </IconButton>
        </Tooltip>
      )}
    </HStack>
  );
}

/** Edits submit through the header's Save button. */
export default function PersonalInfo({
  user,
  viewOnly,
}: {
  user: User;
  viewOnly: boolean;
}) {
  const t = useTranslations('profile');
  const tCommon = useTranslations('common');
  const formId = useId();
  // A placeholder address is shown as "No email"
  const email = visibleEmail(user.email);
  const [isPending, startTransition] = useTransition();
  const [isEditing, setIsEditing] = useState<boolean>(false);

  const {
    reset,
    control,
    register,
    handleSubmit,
    formState: { isValid, isDirty, errors },
  } = useForm({
    mode: 'onChange',
    resolver: zodResolver(EditPersonalInfoSchema),
    defaultValues: getDefaults(EditPersonalInfoSchema, user),
  });

  const onSubmit = (data: EditPersonalInfoValues) => {
    startTransition(async () => {
      const id = toaster.create({
        type: 'loading',
        title: t('personal.updating'),
      });

      const { success, message: title } = await updatePersonalInfo(
        user.id,
        data,
      );

      toaster.update(id, {
        type: success ? 'success' : 'error',
        title,
      });

      if (success) setIsEditing(false);
    });
  };

  const onCancel = () => {
    setIsEditing(false);
    reset();
  };

  const buttons = isEditing ? (
    <HStack>
      <CloseButton size="sm" variant="outline" onClick={onCancel} />
      <Tooltip content={tCommon('save')} disabled={isPending}>
        <IconButton
          size="sm"
          type="submit"
          form={formId}
          aria-label={tCommon('save')}
          disabled={!isDirty || !isValid || isPending}
        >
          <Save />
        </IconButton>
      </Tooltip>
    </HStack>
  ) : (
    <Tooltip content={tCommon('edit')}>
      <IconButton
        size="sm"
        variant="ghost"
        aria-label={tCommon('edit')}
        onClick={() => setIsEditing(true)}
      >
        <Edit />
      </IconButton>
    </Tooltip>
  );
  // Keeps the title row at the title's height.
  const action = viewOnly ? (
    <Badge variant="outline">{t('viewOnly')}</Badge>
  ) : (
    <HStack marginBlock={-1.5}>{buttons}</HStack>
  );

  return (
    <Card title={t('personal.title')} action={action}>
      <Stack gap={4}>
        {isEditing ? (
          <SimpleGrid
            as="form"
            id={formId}
            onSubmit={handleSubmit(onSubmit)}
            columns={{ base: 1, sm: 2 }}
            gap={4}
          >
            <Field
              required
              label={t('personal.fullname')}
              invalid={!!errors.name}
              errorText={errors.name?.message}
            >
              <Input
                placeholder={t('personal.namePlaceholder')}
                disabled={isPending}
                {...register('name')}
              />
            </Field>
            <Field label={tCommon('email')}>
              <Input value={email ?? tCommon('noEmail')} disabled />
            </Field>
            <Field
              label={t('personal.dob')}
              invalid={!!errors.dob}
              errorText={errors.dob?.message}
            >
              <DatePickerField
                control={control}
                name="dob"
                min="1997-01-01"
                presets={false}
                disabled={isPending}
              />
            </Field>
            <Field
              label={t('personal.phoneNumber')}
              invalid={!!errors.phone_number}
              errorText={errors.phone_number?.message}
            >
              <Input disabled={isPending} {...register('phone_number')} />
            </Field>
            <Field
              label={t('personal.citizenId')}
              invalid={!!errors.citizen_identification}
              errorText={errors.citizen_identification?.message}
            >
              <Input
                disabled={isPending}
                {...register('citizen_identification')}
              />
            </Field>
          </SimpleGrid>
        ) : (
          <DetailList>
            <DetailItem label={t('personal.fullname')}>{user.name}</DetailItem>
            <DetailItem label={tCommon('email')}>
              {email ? (
                <Link href={`mailto:${email}`} colorPalette="blue">
                  {email}
                </Link>
              ) : (
                <Text color="fg.muted">{tCommon('noEmail')}</Text>
              )}
            </DetailItem>
            <DetailItem label={t('personal.dob')}>
              {user.dob && (
                <>
                  {formatDate(user.dob)}{' '}
                  <Span textStyle="xs" color="fg.muted">
                    {t('personal.age', {
                      age: differenceInYears(new Date(), user.dob),
                    })}
                  </Span>
                </>
              )}
            </DetailItem>
            <DetailItem label={t('personal.phoneNumber')}>
              {user.phone_number && (
                <Link href={`tel:${user.phone_number}`} colorPalette="blue">
                  {user.phone_number}
                </Link>
              )}
            </DetailItem>
            <DetailItem label={t('personal.citizenId')}>
              {user.citizen_identification && (
                <CitizenId value={user.citizen_identification} />
              )}
            </DetailItem>
          </DetailList>
        )}
        <Text textStyle="xs" color="fg.muted" fontVariantNumeric="tabular-nums">
          {t('lastUpdated', { date: formatDatetime(user.updatedAt) })}
        </Text>
      </Stack>
    </Card>
  );
}
