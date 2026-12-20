'use client';

import { useRef, useState, useTransition } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import {
  Button,
  HStack,
  Span,
  Stack,
  Table,
  Text,
  VisuallyHidden,
} from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, UserRoundPlus } from 'lucide-react';

import { UserState } from '@/utils/enum';

import { getDefaults } from '@/lib/zod';

import { createAccounts } from '@/actions/account';
import { Dialog } from '@/components/Dialog';
import { toaster } from '@/components/ui/toaster';
import type { Account } from '@/db/account';
import {
  AddUserSchema,
  type AddUsersInput,
  AddUsersSchema,
  type AddUsersValues,
  MAX_NEW_MEMBERS,
} from '@/schemas/user';

import NewMemberRow from './NewMemberRow';
import { UpdateAccount } from './UpdateAccount';

/**
 * A blank row.
 * - State starts Active: new members usually join right away.
 * - DOB and position stay unset (no column for them).
 */
const blankMember = () => ({
  ...getDefaults(AddUserSchema),
  state: UserState.ACTIVE,
  dob: null,
});

/** The asterisk a required column header shows. */
const REQUIRED = (
  <Span color="fg.error" aria-hidden="true">
    *
  </Span>
);

/**
 * Adds 1 to `MAX_NEW_MEMBERS` members in one submit.
 * - Starts with one row; "Add another" appends a blank one.
 * - Added rows clear; rows the server refused stay with its reason.
 */
export default function AddMembers({ members }: { members: Array<Account> }) {
  const t = useTranslations('accounts.addMembers');
  const tState = useTranslations('components.stateSelection');
  const tRole = useTranslations('components.rolePositionSelection');
  const contentRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    control,
    reset,
    register,
    setError,
    handleSubmit,
    formState: { isValid, errors },
  } = useForm<AddUsersInput, unknown, AddUsersValues>({
    mode: 'onChange',
    resolver: zodResolver(AddUsersSchema),
    defaultValues: { users: [blankMember()] },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'users' });
  const count = fields.length;
  const isFull = count >= MAX_NEW_MEMBERS;

  const openExisting = (account: Account) => {
    setOpen(false);
    UpdateAccount.open('update-account', { account });
  };

  const onSubmit = ({ users }: AddUsersValues) => {
    const id = toaster.create({
      type: 'loading',
      title: t('adding', { count: users.length }),
    });

    startTransition(async () => {
      const { success, message: title, data } = await createAccounts({ users });

      toaster.update(id, {
        type: success ? 'success' : 'error',
        title,
      });

      if (success) {
        reset({ users: [blankMember()] });
        return;
      }

      // Keep only the rows that weren't added; each reason marks its input
      const failed = data?.failed ?? [];
      if (failed.length === 0) return;
      reset({ users: failed.map(({ index }) => users[index]!) });
      failed.forEach(({ message, field }, row) => {
        // No single input at fault: the name stands for the row
        setError(`users.${row}.${field ?? 'name'}`, {
          type: 'server',
          message,
        });
      });
    });
  };

  return (
    <Dialog.Shell
      size="xl"
      open={open}
      title={t('title')}
      scrollBehavior="inside"
      contentProps={{ ref: contentRef }}
      trigger={
        <Dialog.Trigger asChild>
          <Button>
            <UserRoundPlus />
            {t('trigger')}
          </Button>
        </Dialog.Trigger>
      }
      onOpenChange={(details) => setOpen(details.open)}
      onSubmit={handleSubmit(onSubmit)}
    >
      <Dialog.Body>
        <Stack>
          <Table.ScrollArea>
            <Table.Root size="sm" verticalAlign="top">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeader>
                    {t('fullname')} {REQUIRED}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader>{t('email')}</Table.ColumnHeader>
                  <Table.ColumnHeader>
                    {tState('state')} {REQUIRED}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader>
                    {tRole('role')} {REQUIRED}
                  </Table.ColumnHeader>
                  {count > 1 && (
                    <Table.ColumnHeader>
                      <VisuallyHidden>{t('actions')}</VisuallyHidden>
                    </Table.ColumnHeader>
                  )}
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {fields.map((field, index) => (
                  <NewMemberRow
                    key={field.id}
                    index={index}
                    members={members}
                    control={control}
                    register={register}
                    errors={errors}
                    contentRef={contentRef}
                    disabled={isPending}
                    onRemove={count > 1 ? () => remove(index) : undefined}
                    onOpenExisting={openExisting}
                  />
                ))}
              </Table.Body>
            </Table.Root>
          </Table.ScrollArea>
          <HStack justify="space-between" flexWrap="wrap">
            <Button
              variant="outline"
              size="sm"
              disabled={isPending || isFull}
              onClick={() => append(blankMember())}
            >
              <Plus /> {t('addRow')}
            </Button>
            <Text color="fg.muted" textStyle="sm">
              {t('count', { count, max: MAX_NEW_MEMBERS })}
            </Text>
          </HStack>
          <Text color="fg.muted" textStyle="xs">
            {t('emailHelper')}
          </Text>
        </Stack>
      </Dialog.Body>
      <Dialog.Footer>
        <Button
          type="submit"
          loadingText={t('submitting')}
          loading={isPending}
          disabled={!isValid || !!errors.users || isPending}
        >
          <UserRoundPlus /> {t('submit', { count })}
        </Button>
      </Dialog.Footer>
    </Dialog.Shell>
  );
}
