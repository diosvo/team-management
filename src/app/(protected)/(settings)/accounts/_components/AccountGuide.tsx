'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { IconButton, List } from '@chakra-ui/react';
import { Info } from 'lucide-react';

import { PASSWORD_LINK_TTL } from '@/utils/constants';

import { Dialog } from '@/components/Dialog';
import { Tooltip } from '@/components/ui/tooltip';

const bold = (chunks: React.ReactNode) => <b>{chunks}</b>;

/** Info button with what an admin needs to know about invites and links. */
export default function AccountGuide() {
  const t = useTranslations('accounts');
  // The tooltip and the dialog share one trigger element
  const triggerId = useId();
  const title = t('guide.title');

  return (
    <Dialog.Shell
      ids={{ trigger: triggerId }}
      title={title}
      trigger={
        <Tooltip ids={{ trigger: triggerId }} content={title}>
          <Dialog.Trigger asChild>
            <IconButton variant="ghost" colorPalette="blue" aria-label={title}>
              <Info />
            </IconButton>
          </Dialog.Trigger>
        </Tooltip>
      }
    >
      <Dialog.Body>
        <List.Root gap={2} paddingInlineStart={4}>
          <List.Item>
            {t.rich('guide.invite', {
              add: t('addMembers.trigger'),
              b: bold,
            })}
          </List.Item>
          <List.Item>{t('guide.noEmail')}</List.Item>
          <List.Item>
            {t.rich('guide.links', {
              hours: PASSWORD_LINK_TTL / 3600,
              sendLink: t('table.sendLink'),
              b: bold,
            })}
          </List.Item>
          <List.Item>
            {t.rich('guide.signOut', {
              signOut: t('table.signOut'),
              b: bold,
            })}
          </List.Item>
          <List.Item>{t('guide.profile')}</List.Item>
        </List.Root>
      </Dialog.Body>
    </Dialog.Shell>
  );
}
