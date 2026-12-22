'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, createOverlay, Textarea } from '@chakra-ui/react';
import { Copy, Share2 } from 'lucide-react';

import {
  fromMatch,
  fromSession,
  type ScheduleEvent,
  type ScheduleNotice,
  toNotice,
} from '@/lib/schedule-notice';

import { Dialog } from '@/components/Dialog';
import { Field } from '@/components/ui/field';
import { toaster } from '@/components/ui/toaster';
import usePermissions from '@/hooks/use-permissions';
import useScheduleMessage from '@/hooks/use-schedule-message';

/** The ready-made group chat message: staff check it, then share or copy it. */
export const ShareSchedule = createOverlay<{ notice: ScheduleNotice }>(
  ({ notice, ...rest }) => {
    const t = useTranslations('components.shareSchedule');
    const toMessage = useScheduleMessage();
    const [text, setText] = useState(() => toMessage(notice));

    const close = () => ShareSchedule.close(OVERLAY_ID);

    const onCopy = async () => {
      try {
        await navigator.clipboard.writeText(text);
        toaster.create({ type: 'success', title: t('copied') });
        close();
      } catch {
        toaster.create({ type: 'error', title: t('copyFailed') });
      }
    };

    const onShare = async () => {
      // Messenger can open an empty chat, so the text is ready to paste too.
      // Not awaited: Safari only opens the share menu straight from the tap.
      navigator.clipboard?.writeText(text).catch(() => {});

      try {
        await navigator.share({ text });
        close();
      } catch (error) {
        // Closing the share menu is not a failure
        if ((error as Error).name === 'AbortError') return;
        toaster.create({ type: 'error', title: t('shareFailed') });
      }
    };

    return (
      <Dialog.Shell {...rest} title={t('title')}>
        <Dialog.Body>
          <Field label={t('message')} helperText={t('helper')}>
            <Textarea
              autoresize
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
        </Dialog.Body>
        <Dialog.Footer>
          <Button variant="outline" disabled={!text.trim()} onClick={onCopy}>
            <Copy /> {t('copy')}
          </Button>
          {typeof navigator.share === 'function' && (
            <Button disabled={!text.trim()} onClick={onShare}>
              <Share2 /> {t('share')}
            </Button>
          )}
        </Dialog.Footer>
      </Dialog.Shell>
    );
  },
);

const OVERLAY_ID = 'share-schedule';

export const openShare = (notice: ScheduleNotice) =>
  void ShareSchedule.open(OVERLAY_ID, { notice });

/** Offers the message after a save, unless nothing the team sees changed. */
export function offerShare(...change: Parameters<typeof toNotice>) {
  const notice = toNotice(...change);
  if (notice) openShare(notice);
}

type ShareButtonProps =
  | { session: Parameters<typeof fromSession>[0]; match?: never }
  | { match: Parameters<typeof fromMatch>[0]; session?: never };

/** Dashboard button; hidden from anyone who can't edit the schedule. */
export function ShareButton({ session, match }: ShareButtonProps) {
  const t = useTranslations('components.shareSchedule');
  const { can } = usePermissions();
  if (!can(session ? 'training' : 'matches', 'edit')) return null;

  const event: ScheduleEvent = session
    ? fromSession(session)
    : fromMatch(match);

  return (
    <Button
      size="xs"
      variant="outline"
      alignSelf="flex-end"
      onClick={() => openShare({ kind: 'upcoming', events: [event] })}
    >
      <Share2 /> {t('action')}
    </Button>
  );
}
