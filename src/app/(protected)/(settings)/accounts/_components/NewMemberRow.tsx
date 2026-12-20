'use client';

import { useMemo } from 'react';
import {
  type Control,
  Controller,
  type FieldError,
  type FieldErrors,
  type UseFormRegister,
  useWatch,
} from 'react-hook-form';
import { useTranslations } from 'next-intl';
import {
  Badge,
  Box,
  Button,
  HStack,
  IconButton,
  Input,
  InputGroup,
  List,
  Popover,
  Table,
  Text,
} from '@chakra-ui/react';
import { CircleAlert, Trash2, TriangleAlert } from 'lucide-react';

import { visibleEmail } from '@/utils/email';
import { normalizeName } from '@/utils/formatter';
import { getColor } from '@/utils/helper';

import { Field } from '@/components/ui/field';
import { PopoverArrow, PopoverContent } from '@/components/ui/popover';
import { Tooltip } from '@/components/ui/tooltip';
import { RoleSelection } from '@/components/user/RolePositionSelection';
import { StateSelection } from '@/components/user/StateSelection';
import type { Account } from '@/db/account';
import type { AddUsersInput, AddUsersValues } from '@/schemas/user';

type ContentRef = React.RefObject<Nullable<HTMLDivElement>>;

type NewMemberRowProps = {
  index: number;
  members: Array<Account>;
  control: Control<AddUsersInput, unknown, AddUsersValues>;
  register: UseFormRegister<AddUsersInput>;
  errors: FieldErrors<AddUsersInput>;
  contentRef: ContentRef;
  disabled: boolean;
  /** Omitted for the only row: no remove column then. */
  onRemove?: () => void;
  onOpenExisting: (account: Account) => void;
};

/** Red icon whose tooltip (and accessible name) is the field's error. */
function ErrorIcon({
  error,
  contentRef,
}: {
  error: FieldError;
  contentRef: ContentRef;
}) {
  const t = useTranslations('validation');
  const raw = error.message as string;
  // Schema messages are `validation` keys; server messages arrive translated
  const message = t.has(raw as never) ? t(raw as never) : raw;

  return (
    <Tooltip
      content={message}
      showArrow
      portalRef={contentRef as React.RefObject<HTMLElement>}
      positioning={{ placement: 'top' }}
    >
      <Box
        as="span"
        role="img"
        tabIndex={0}
        aria-label={message}
        display="inline-flex"
        color="fg.error"
        cursor="help"
      >
        <CircleAlert size={16} />
      </Box>
    </Tooltip>
  );
}

/** Orange icon opening the existing members who share the typed name. */
function DuplicatesPopover({
  duplicates,
  contentRef,
  onOpenExisting,
}: {
  duplicates: Array<Account>;
  contentRef: ContentRef;
  onOpenExisting: (account: Account) => void;
}) {
  const t = useTranslations('accounts.addMembers');
  const tAccounts = useTranslations('accounts');
  const tCommon = useTranslations('common');
  const title = t('duplicateTitle', { count: duplicates.length });

  return (
    <Popover.Root lazyMount unmountOnExit>
      <Popover.Trigger asChild>
        <IconButton
          size="2xs"
          variant="ghost"
          colorPalette="orange"
          aria-label={title}
        >
          <TriangleAlert />
        </IconButton>
      </Popover.Trigger>
      <PopoverContent
        portalRef={contentRef as React.RefObject<HTMLElement>}
        maxWidth="sm"
      >
        <PopoverArrow />
        <Popover.Body>
          <Text fontWeight="medium">{title}</Text>
          <Text color="fg.muted" textStyle="sm" marginTop={1}>
            {t('duplicateHint')}
          </Text>
          <List.Root variant="plain" gap={2} marginTop={3}>
            {duplicates.map((account) => (
              <List.Item key={account.id}>
                <HStack width="full" flexWrap="wrap" textStyle="sm">
                  <Text fontWeight="medium">{account.name}</Text>
                  <Text color="fg.muted">
                    {visibleEmail(account.email) ?? tCommon('noEmail')}
                  </Text>
                  <Badge
                    variant="surface"
                    borderRadius="full"
                    colorPalette={getColor(account.status)}
                  >
                    {tAccounts(`status.${account.status}`)}
                  </Badge>
                  <Button
                    size="xs"
                    variant="outline"
                    marginInlineStart="auto"
                    onClick={() => onOpenExisting(account)}
                  >
                    {t('openExisting')}
                  </Button>
                </HStack>
              </List.Item>
            ))}
          </List.Root>
        </Popover.Body>
      </PopoverContent>
    </Popover.Root>
  );
}

/**
 * One member as a one-line table row in the Add dialog.
 * - An invalid input gets a red border and an icon; hover or focus it for why.
 * - A name matching existing members gets an orange icon; click it to open one.
 */
export default function NewMemberRow({
  index,
  members,
  control,
  register,
  errors,
  contentRef,
  disabled,
  onRemove,
  onOpenExisting,
}: NewMemberRowProps) {
  const t = useTranslations('accounts.addMembers');
  const rowErrors = errors.users?.[index];

  const name = useWatch({ control, name: `users.${index}.name` });
  const duplicates = useMemo(() => {
    const wanted = normalizeName(name);
    if (!wanted) return [];
    return members.filter((member) => normalizeName(member.name) === wanted);
  }, [members, name]);

  const hasNameIcons = !!rowErrors?.name || duplicates.length > 0;

  return (
    <Table.Row>
      <Table.Cell minWidth="44">
        <Field invalid={!!rowErrors?.name}>
          <InputGroup
            endElement={
              hasNameIcons && (
                <HStack gap={1}>
                  {duplicates.length > 0 && (
                    <DuplicatesPopover
                      duplicates={duplicates}
                      contentRef={contentRef}
                      onOpenExisting={onOpenExisting}
                    />
                  )}
                  {rowErrors?.name && (
                    <ErrorIcon error={rowErrors.name} contentRef={contentRef} />
                  )}
                </HStack>
              )
            }
          >
            <Input
              aria-label={t('fullname')}
              autoComplete="off"
              disabled={disabled}
              {...register(`users.${index}.name`)}
            />
          </InputGroup>
        </Field>
      </Table.Cell>
      <Table.Cell minWidth="56">
        <Field invalid={!!rowErrors?.email}>
          <InputGroup
            endElement={
              rowErrors?.email && (
                <ErrorIcon error={rowErrors.email} contentRef={contentRef} />
              )
            }
          >
            <Input
              aria-label={t('email')}
              type="email"
              autoComplete="off"
              placeholder="abc@gmail.com"
              disabled={disabled}
              {...register(`users.${index}.email`)}
            />
          </InputGroup>
        </Field>
      </Table.Cell>
      <Table.Cell minWidth="36">
        <Controller
          control={control}
          name={`users.${index}.state`}
          render={({ field }) => (
            <StateSelection
              name={field.name}
              value={[field.value] as Array<string>}
              disabled={disabled}
              contentRef={contentRef}
              onInteractOutside={() => field.onBlur()}
              onValueChange={({ value }) => field.onChange(value[0])}
            />
          )}
        />
      </Table.Cell>
      <Table.Cell minWidth="32">
        <Controller
          control={control}
          name={`users.${index}.role`}
          render={({ field }) => (
            <RoleSelection
              name={field.name}
              value={[field.value] as Array<string>}
              disabled={disabled}
              contentRef={contentRef}
              onInteractOutside={() => field.onBlur()}
              onValueChange={({ value }) => field.onChange(value[0])}
            />
          )}
        />
      </Table.Cell>
      {onRemove && (
        <Table.Cell width="1">
          <IconButton
            size="xs"
            variant="ghost"
            colorPalette="red"
            aria-label={t('removeRow', { number: index + 1 })}
            disabled={disabled}
            onClick={onRemove}
          >
            <Trash2 />
          </IconButton>
        </Table.Cell>
      )}
    </Table.Row>
  );
}
