'use client';

import { useCallback } from 'react';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import {
  Box,
  type BoxProps,
  Button,
  HStack,
  List,
  Span,
} from '@chakra-ui/react';
import { UserRoundX } from 'lucide-react';
import useSWRImmutable from 'swr/immutable';

import { CACHE_KEY } from '@/utils/constants';

import { getActivePlayers } from '@/actions/user';
import SearchableSelect, {
  SearchableSelectField,
} from '@/components/SearchableSelect';
import { EmptyState } from '@/components/ui/empty-state';
import type { PlayerOption } from '@/db/user';

type UserSelector = Selector<Array<PlayerOption>> & {
  selectedLabel?: string;
};

export function PlayerSelection({
  disabled,
  selection,
  selectedLabel,
  onSelectionChange,
}: UserSelector) {
  return (
    <SearchableSelect
      multiple={true}
      label={CACHE_KEY.PLAYERS}
      action={getActivePlayers}
      itemToString={({ name }) => name}
      itemToValue={({ id }) => id}
      renderItem={PlayerItem}
      value={selection}
      fieldProps={{ disabled }}
      selectedLabel={selectedLabel}
      onChange={onSelectionChange}
    />
  );
}

export function PlayerSelectionWithActions({
  disabled,
  selection,
  selectedLabel,
  onSelectionChange,
}: UserSelector) {
  const t = useTranslations('components.playerSelection');
  // Shares the SWR cache the player SearchableSelect already populates.
  const { data: activePlayers = [] } = useSWRImmutable(
    CACHE_KEY.PLAYERS,
    getActivePlayers,
  );

  const allSelected =
    activePlayers.length > 0 && selection.length === activePlayers.length;

  return (
    <HStack width="full" alignItems="end" flexWrap="wrap">
      {/* Buttons drop to their own row once the select would be < 14rem. */}
      <Box flex="1 1 14rem" minWidth={0}>
        <PlayerSelection
          disabled={disabled}
          selection={selection}
          selectedLabel={selectedLabel}
          onSelectionChange={onSelectionChange}
        />
      </Box>
      <Button
        variant="outline"
        disabled={disabled || activePlayers.length === 0 || allSelected}
        onClick={() => onSelectionChange(activePlayers)}
      >
        {t('selectAll')}
      </Button>
      <Button
        variant="ghost"
        colorPalette="red"
        disabled={disabled || selection.length === 0}
        onClick={() => onSelectionChange([])}
      >
        {t('clear')}
      </Button>
    </HStack>
  );
}

type OnePlayerSelectionProps<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPath<T>;
  label?: string;
};

export function OnePlayerSelection<T extends FieldValues>({
  control,
  name,
  label = 'player',
}: OnePlayerSelectionProps<T>) {
  return (
    <SearchableSelectField
      name={name}
      label={label}
      control={control}
      multiple={false}
      action={getActivePlayers}
      renderItem={PlayerItem}
      itemToValue={({ id }) => id}
      itemToString={({ name }) => name}
    />
  );
}

export function SelectedPlayers({
  disabled,
  selection,
  onSelectionChange,
  ...props
}: UserSelector & BoxProps) {
  const t = useTranslations('components.playerSelection');
  const handleRemovePlayer = useCallback(
    (id: string) => {
      if (disabled) return;

      onSelectionChange(
        selection.filter(({ id: player_id }) => id !== player_id),
      );
    },
    [disabled, selection],
  );

  return (
    <Box {...props}>
      {selection.length > 0 ? (
        <List.Root paddingInline={6} paddingBlock={4}>
          {selection.map((user: PlayerOption) => (
            <List.Item
              key={user.id}
              width="max-content"
              _hover={
                disabled
                  ? {
                      pointerEvents: 'none',
                    }
                  : {
                      cursor: 'pointer',
                      color: 'tomato',
                      textDecoration: 'line-through',
                      transition: 'all 0.2s',
                    }
              }
              onClick={() => handleRemovePlayer(user.id)}
            >
              {PlayerItem(user)}
            </List.Item>
          ))}
        </List.Root>
      ) : (
        <EmptyState
          size="sm"
          title={t('noPlayersSelected')}
          description={disabled ? '' : t('selectFromList')}
          icon={<UserRoundX />}
        />
      )}
    </Box>
  );
}

function PlayerItem(user: PlayerOption) {
  return (
    <>
      <Span color="GrayText">
        {user.player?.jersey_number && `${user.player.jersey_number} - `}
      </Span>
      {user.name}
    </>
  );
}
