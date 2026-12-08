import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { Button, HStack, Span } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';

import { formatDateRange } from '@/utils/datetime';

import { getReportRecipients, sendReportEmail } from '@/actions/report';
import { Dialog } from '@/components/Dialog';
import { SearchableSelectField } from '@/components/SearchableSelect';
import { toaster } from '@/components/ui/toaster';
import {
  EmailReportSchema,
  type EmailReportSchemaValues,
} from '@/schemas/report';
import type { DateRange } from '@/types/common';

type EmailReportProps = {
  open: boolean;
  range: DateRange;
  onOpenChange: (open: boolean) => void;
};

export default function EmailReport({
  open,
  range,
  onOpenChange,
}: EmailReportProps) {
  const t = useTranslations('dashboard.emailReport');
  const [sending, setSending] = useState(false);
  const formattedPeriod = formatDateRange(range);

  const { control, reset, handleSubmit } = useForm<EmailReportSchemaValues>({
    resolver: zodResolver(EmailReportSchema),
    defaultValues: { recipients: [] },
  });

  const recipients = useWatch({ control, name: 'recipients' });
  const noRecipients = recipients.length === 0;

  const onSubmit = async ({ recipients }: EmailReportSchemaValues) => {
    setSending(true);

    try {
      // The server renders the PDF and only mails members of the team
      const { success, message } = await sendReportEmail({
        ...range,
        recipients,
      });

      if (!success) {
        toaster.error({ title: t('failed'), description: message });
        return;
      }

      toaster.success({
        title: t('sent'),
        description: t('sentDescription', { count: recipients.length }),
      });

      reset();
      onOpenChange(false);
    } catch (error) {
      toaster.error({
        title: t('failed'),
        duration: 10000,
        description: error instanceof Error ? error.message : t('unknownError'),
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog.Shell
      open={open}
      onOpenChange={({ open }) => onOpenChange(open)}
      onExitComplete={() => reset()}
      onSubmit={handleSubmit(onSubmit)}
      title={t('title')}
    >
      <Dialog.Body>
        <SearchableSelectField
          multiple
          name="recipients"
          label="recipients"
          control={control}
          action={getReportRecipients}
          itemToValue={({ email }) => email}
          itemToString={({ name }) => name}
          renderItem={({ name, email }) => (
            <HStack>
              {name}{' '}
              <Span fontSize="sm" color="GrayText">
                &lt;{email}&gt;
              </Span>
            </HStack>
          )}
          fieldProps={{
            helperText: noRecipients
              ? t('noRecipients')
              : t('helper', {
                  period: formattedPeriod,
                  count: recipients.length,
                }),
          }}
        />
      </Dialog.Body>
      <Dialog.Footer>
        <Button
          type="submit"
          disabled={sending || recipients.length === 0}
          loading={sending}
          loadingText={t('sending')}
        >
          {t('submit')}
        </Button>
      </Dialog.Footer>
    </Dialog.Shell>
  );
}
