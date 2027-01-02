'use client';

import { useTranslations } from 'next-intl';
import { Button, createOverlay, List, Text, VStack } from '@chakra-ui/react';
import { Trash2 } from 'lucide-react';

import { Dialog } from '@/components/Dialog';

type RemoveLeaguesProps = {
  count: number;
  /** The selected leagues that have players. */
  leagues: Array<{ league_id: string; name: string; player_count: number }>;
  onConfirm: () => void;
};

/** Warns that deleting these leagues also deletes their player lists. */
export const RemoveLeagues = createOverlay<RemoveLeaguesProps>(
  ({ count, leagues, onConfirm, ...rest }) => {
    const t = useTranslations('leagues.remove');
    const tCommon = useTranslations('common');

    const onClose = () => RemoveLeagues.close('remove-leagues');

    return (
      <Dialog.Shell {...rest} title={t('title', { count })}>
        <Dialog.Body>
          <VStack alignItems="stretch" gap={4}>
            <Text>{t('players', { count: leagues.length })}</Text>
            <List.Root paddingStart={4}>
              {leagues.map(({ league_id, name, player_count }) => (
                <List.Item key={league_id}>
                  {t('league', { name, count: player_count })}
                </List.Item>
              ))}
            </List.Root>
            <Text>{t('warning')}</Text>
          </VStack>
        </Dialog.Body>
        <Dialog.Footer>
          <Button variant="outline" onClick={onClose}>
            {tCommon('cancel')}
          </Button>
          <Button
            colorPalette="red"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            <Trash2 />
            {tCommon('delete')}
          </Button>
        </Dialog.Footer>
      </Dialog.Shell>
    );
  },
);
