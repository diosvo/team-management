'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import {
  Alert,
  Button,
  createOverlay,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react';
import { Send } from 'lucide-react';

import { formatDate } from '@/utils/datetime';
import { SessionStatus } from '@/utils/enum';

import { hasBlocking } from '@/lib/schedule';
import { fromSession, isShareable } from '@/lib/schedule-notice';

import { publishSessions } from '@/actions/training-session';
import { Dialog } from '@/components/Dialog';
import { openShare } from '@/components/schedule/ShareSchedule';
import { Field } from '@/components/ui/field';
import { toaster } from '@/components/ui/toaster';
import type { TrainingSessionWithDetails } from '@/types/training-session';

type PublishSessionsProps = {
  sessions: Array<TrainingSessionWithDetails>;
  onPublished?: () => void;
};

/** Publishes drafts; a blocking conflict needs an override reason, kept on the session. */
export const PublishSessions = createOverlay<PublishSessionsProps>(
  ({ sessions, onPublished, ...rest }) => {
    const t = useTranslations('training.publish');
    const [reason, setReason] = useState('');
    const [isPending, startTransition] = useTransition();

    const drafts = sessions.filter(
      ({ status }) => status === SessionStatus.DRAFT,
    );
    const blocked = drafts.filter(({ conflicts }) => hasBlocking(conflicts));
    const needsReason = blocked.length > 0 && reason.trim().length === 0;

    const onPublish = () => {
      const id = toaster.create({ type: 'loading', title: t('publishing') });

      startTransition(async () => {
        const { success, message } = await publishSessions(
          drafts.map(({ session_id }) => session_id),
          reason,
        );

        toaster.update(id, {
          type: success ? 'success' : 'error',
          title: message,
        });

        if (success) {
          onPublished?.();
          PublishSessions.close('publish-sessions');

          const events = drafts
            .filter(({ date }) =>
              isShareable({ date, status: SessionStatus.SCHEDULED }),
            )
            .map(fromSession);
          if (events.length > 0) openShare({ kind: 'upcoming', events });
        }
      });
    };

    return (
      <Dialog.Shell {...rest} title={t('title')}>
        <Dialog.Body>
          <VStack alignItems="stretch" gap={4}>
            <Text>
              {drafts.length > 0
                ? t('drafts', { count: drafts.length })
                : t('noDrafts')}
              {sessions.length > drafts.length &&
                ` ${t('skipped', { count: sessions.length - drafts.length })}`}
            </Text>
            {blocked.length > 0 && (
              <>
                <Alert.Root status="error">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Title>
                      {t('blocked', { count: blocked.length })}
                    </Alert.Title>
                    <Alert.Description>
                      {blocked.map(({ date }) => formatDate(date)).join(', ')}
                    </Alert.Description>
                  </Alert.Content>
                </Alert.Root>
                <Field
                  required
                  label={t('reason')}
                  helperText={t('reasonHelper')}
                >
                  <Textarea
                    autoresize
                    maxLength={256}
                    value={reason}
                    placeholder={t('reasonPlaceholder')}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </Field>
              </>
            )}
          </VStack>
        </Dialog.Body>
        <Dialog.Footer>
          <Button
            loading={isPending}
            loadingText={t('publishing')}
            colorPalette={blocked.length > 0 ? 'red' : undefined}
            disabled={drafts.length === 0 || needsReason}
            onClick={onPublish}
          >
            <Send />
            {blocked.length > 0 ? t('publishAnyway') : t('publish')}
          </Button>
        </Dialog.Footer>
      </Dialog.Shell>
    );
  },
);
