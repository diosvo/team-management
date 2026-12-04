'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import {
  Alert,
  Button,
  createListCollection,
  createOverlay,
  Dialog,
  HStack,
  Input,
  Portal,
  Select,
  Separator,
  SimpleGrid,
  Stack,
  Text,
  VStack,
} from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';

import { SESSION_TYPE_SELECTION } from '@/utils/constants';
import { formatDate } from '@/utils/datetime';
import { RepeatUnit, SessionType } from '@/utils/enum';

import { getDefaults } from '@/lib/zod';

import { getTemplateImpact, upsertTemplate } from '@/actions/session-template';
import LocationSelection from '@/components/common/LocationSelection';
import { Checkbox } from '@/components/ui/checkbox';
import { CloseButton } from '@/components/ui/close-button';
import { Field } from '@/components/ui/field';
import {
  NumberInputField,
  NumberInputRoot,
} from '@/components/ui/number-input';
import { Switch } from '@/components/ui/switch';
import { toaster } from '@/components/ui/toaster';
import { useSelection } from '@/i18n/enums';
import {
  MAX_REPEAT_EVERY,
  UpsertTemplateSchema,
  type UpsertTemplateSchemaValues,
} from '@/schemas/training';

import WeekdayPicker from './WeekdayPicker';

type Impact = Awaited<ReturnType<typeof getTemplateImpact>>;

/** Fields that carry over to generated sessions, as "What changed?" names them. */
const CARRIED_OVER = ['type', 'start_time', 'end_time', 'location_id'] as const;
/** Fields that only shape sessions generated next; existing ones keep their dates. */
const RHYTHM = ['repeat_every', 'repeat_unit', 'days_of_week'] as const;
type CarriedOver = (typeof CARRIED_OVER)[number];
const isCarriedOver = (key: string): key is CarriedOver =>
  (CARRIED_OVER as ReadonlyArray<string>).includes(key);

export const UpsertTemplate = createOverlay(({ action, item, ...rest }) => {
  const t = useTranslations('training.templates.upsert');
  const tc = useTranslations('common');
  const tSession = useTranslations('training.upsertSession');
  const types = createListCollection({
    items: useSelection(SESSION_TYPE_SELECTION, 'sessionType'),
  });
  const [isPending, startTransition] = useTransition();
  const [impact, setImpact] = useState<Impact>([]);
  const [applyToUpcoming, setApplyToUpcoming] = useState(true);
  const nameRef = useRef<HTMLInputElement | null>(null);

  const {
    control,
    reset,
    register,
    handleSubmit,
    formState: { isValid, errors, dirtyFields },
  } = useForm({
    mode: 'onChange',
    resolver: zodResolver(UpsertTemplateSchema),
    defaultValues: getDefaults(UpsertTemplateSchema, item),
  });
  const [repeatEvery, repeatUnit] = useWatch({
    control,
    name: ['repeat_every', 'repeat_unit'],
  });
  const units = createListCollection({
    items: Object.values(RepeatUnit).map((value) => ({
      value,
      label: t(`unit.${value}`, { count: Number(repeatEvery) || 1 }),
    })),
  });

  useEffect(() => {
    if (!item.template_id) return;
    getTemplateImpact(item.template_id).then(setImpact);
  }, [item.template_id]);

  const changed = Object.keys(dirtyFields)
    .filter(isCarriedOver)
    .map((key) => t(`field.${key}`));
  const rhythmChanged = RHYTHM.some((key) => key in dirtyFields);
  const { ref: registerName, ...nameField } = register('name');

  const onSubmit = (data: UpsertTemplateSchemaValues) => {
    const id = toaster.create({ type: 'loading', title: t('saving') });

    startTransition(async () => {
      const { success, message: title } = await upsertTemplate(
        item.template_id as string,
        data,
        { applyToUpcoming: applyToUpcoming && changed.length > 0 },
      );

      toaster.update(id, { type: success ? 'success' : 'error', title });

      if (success) reset();
      if (success && action === 'Update') {
        UpsertTemplate.close('update-template');
      }
    });
  };

  return (
    <Dialog.Root
      {...rest}
      scrollBehavior="inside"
      initialFocusEl={() => nameRef.current}
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner as="form" onSubmit={handleSubmit(onSubmit)}>
          <Dialog.Content>
            <Dialog.CloseTrigger asChild>
              <CloseButton />
            </Dialog.CloseTrigger>
            <Dialog.Header>
              <Dialog.Title>
                {action === 'Update' ? t('updateTitle') : t('addTitle')}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <VStack alignItems="stretch" gap={5}>
                <Section title={t('section.details')}>
                  {/* One row on every screen: the name takes what the type leaves */}
                  <HStack alignItems="flex-start">
                    <Field
                      required
                      flex={1}
                      minWidth={0}
                      label={t('name')}
                      invalid={!!errors.name}
                      errorText={errors.name?.message}
                    >
                      <Input
                        placeholder={t('namePlaceholder')}
                        {...nameField}
                        ref={(el) => {
                          registerName(el);
                          nameRef.current = el;
                        }}
                      />
                    </Field>
                    <Controller
                      name="type"
                      control={control}
                      render={({ field }) => (
                        <Field
                          required
                          flexShrink={0}
                          width={{ base: '40%', sm: 44 }}
                          label={tc('type')}
                        >
                          <Select.Root
                            collection={types}
                            name={field.name}
                            value={[field.value ?? SessionType.TRAINING]}
                            onValueChange={({ value }) =>
                              field.onChange(value[0])
                            }
                            onInteractOutside={field.onBlur}
                          >
                            <Select.HiddenSelect />
                            <Select.Control>
                              <Select.Trigger>
                                <Select.ValueText truncate />
                              </Select.Trigger>
                              <Select.IndicatorGroup>
                                <Select.Indicator />
                              </Select.IndicatorGroup>
                            </Select.Control>
                            <Portal>
                              <Select.Positioner>
                                <Select.Content>
                                  {types.items.map((option) => (
                                    <Select.Item
                                      item={option}
                                      key={option.value}
                                    >
                                      {option.label}
                                      <Select.ItemIndicator />
                                    </Select.Item>
                                  ))}
                                </Select.Content>
                              </Select.Positioner>
                            </Portal>
                          </Select.Root>
                        </Field>
                      )}
                    />
                  </HStack>
                </Section>
                <Separator />
                <Section title={t('section.schedule')}>
                  {/* Field ids name one control, so the unit select sits beside it */}
                  <HStack alignItems="flex-end">
                    <Field
                      required
                      width="auto"
                      label={t('repeatEvery')}
                      invalid={!!errors.repeat_every}
                      errorText={errors.repeat_every?.message}
                    >
                      <Controller
                        name="repeat_every"
                        control={control}
                        render={({ field }) => (
                          <NumberInputRoot
                            width={24}
                            min={1}
                            max={MAX_REPEAT_EVERY}
                            name={field.name}
                            disabled={field.disabled}
                            value={String(field.value ?? '')}
                            onValueChange={({ value }) => field.onChange(value)}
                          >
                            <NumberInputField onBlur={field.onBlur} />
                          </NumberInputRoot>
                        )}
                      />
                    </Field>
                    <Controller
                      name="repeat_unit"
                      control={control}
                      render={({ field }) => (
                        <Select.Root
                          flex={1}
                          collection={units}
                          name={field.name}
                          value={[field.value ?? RepeatUnit.WEEK]}
                          onValueChange={({ value }) =>
                            field.onChange(value[0])
                          }
                          onInteractOutside={field.onBlur}
                        >
                          <Select.HiddenSelect />
                          <Select.Control>
                            <Select.Trigger aria-label={t('repeatUnit')}>
                              <Select.ValueText />
                            </Select.Trigger>
                            <Select.IndicatorGroup>
                              <Select.Indicator />
                            </Select.IndicatorGroup>
                          </Select.Control>
                          <Portal>
                            <Select.Positioner>
                              <Select.Content>
                                {units.items.map((option) => (
                                  <Select.Item item={option} key={option.value}>
                                    {option.label}
                                    <Select.ItemIndicator />
                                  </Select.Item>
                                ))}
                              </Select.Content>
                            </Select.Positioner>
                          </Portal>
                        </Select.Root>
                      )}
                    />
                  </HStack>
                  {repeatUnit === RepeatUnit.WEEK && (
                    <Controller
                      name="days_of_week"
                      control={control}
                      render={({ field }) => (
                        <WeekdayPicker
                          legend={t('repeatOn')}
                          value={field.value ?? []}
                          onChange={field.onChange}
                          disabled={field.disabled}
                          invalid={!!errors.days_of_week}
                          errorText={errors.days_of_week?.message}
                        />
                      )}
                    />
                  )}
                  <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3}>
                    <Field
                      required
                      label={tSession('startTime')}
                      invalid={!!errors.start_time}
                      errorText={errors.start_time?.message}
                    >
                      <Input type="time" {...register('start_time')} />
                    </Field>
                    <Field
                      required
                      label={tSession('endTime')}
                      invalid={!!errors.end_time}
                      errorText={errors.end_time?.message}
                    >
                      <Input type="time" {...register('end_time')} />
                    </Field>
                  </SimpleGrid>
                  <LocationSelection control={control} isDisabled={isPending} />
                </Section>
                <Separator />
                <Controller
                  name="is_active"
                  control={control}
                  render={({ field }) => (
                    <Switch
                      name={field.name}
                      checked={field.value}
                      onCheckedChange={({ checked }) => field.onChange(checked)}
                    >
                      {t('active')}
                    </Switch>
                  )}
                />
                {impact.length > 0 && (changed.length > 0 || rhythmChanged) && (
                  <Alert.Root status="info">
                    <Alert.Indicator />
                    <Alert.Content gap={2}>
                      <Alert.Title>{t('whatChanged')}</Alert.Title>
                      <Alert.Description>
                        {t('impact', {
                          count: impact.length,
                          dates:
                            impact
                              .slice(0, 6)
                              .map(({ date }) => formatDate(date))
                              .join(', ') + (impact.length > 6 ? ', ...' : ''),
                        })}{' '}
                        {changed.length > 0 &&
                          t('changed', { fields: changed.join(', ') })}{' '}
                        {rhythmChanged && t('rhythmKept')} {t('pastKept')}
                      </Alert.Description>
                      {changed.length > 0 && (
                        <Checkbox
                          checked={applyToUpcoming}
                          onCheckedChange={({ checked }) =>
                            setApplyToUpcoming(checked === true)
                          }
                        >
                          {t('apply')}
                        </Checkbox>
                      )}
                    </Alert.Content>
                  </Alert.Root>
                )}
              </VStack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button
                type="submit"
                loadingText={t('saving')}
                loading={isPending}
                disabled={!isValid || isPending}
              >
                <Save /> {action === 'Update' ? tc('update') : tc('add')}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
});

/** A titled group of fields, so the long form scans in steps. */
function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Stack gap={4}>
      <Text textStyle="sm" fontWeight="semibold" color="fg.muted">
        {title}
      </Text>
      {children}
    </Stack>
  );
}
