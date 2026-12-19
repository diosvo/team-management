'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Button,
  createOverlay,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react';
import { Trash2 } from 'lucide-react';

import { Dialog } from '@/components/Dialog';
import { Field } from '@/components/ui/field';

type RemoveAccountsProps = {
  count: number;
  onConfirm: (reason: string) => void;
};

/** Asks why before deleting accounts; the audit log keeps it. */
export const RemoveAccounts = createOverlay<RemoveAccountsProps>(
  ({ count, onConfirm, ...rest }) => {
    const t = useTranslations('accounts.remove');
    const [reason, setReason] = useState('');
    const why = reason.trim();

    return (
      <Dialog.Shell {...rest} title={t('title', { count })}>
        <Dialog.Body>
          <VStack alignItems="stretch" gap={4}>
            <Text>{t('description')}</Text>
            <Field required label={t('reason')} helperText={t('reasonHelper')}>
              <Textarea
                autoresize
                maxLength={256}
                value={reason}
                placeholder={t('reasonPlaceholder')}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          </VStack>
        </Dialog.Body>
        <Dialog.Footer>
          <Button
            colorPalette="red"
            disabled={!why}
            onClick={() => {
              onConfirm(why);
              RemoveAccounts.close('remove-accounts');
            }}
          >
            <Trash2 />
            {t('confirm')}
          </Button>
        </Dialog.Footer>
      </Dialog.Shell>
    );
  },
);
