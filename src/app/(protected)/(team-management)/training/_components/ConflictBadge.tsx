'use client';

import { useTranslations } from 'next-intl';
import {
  Badge,
  type ColorPalette,
  HStack,
  List,
  Popover,
  Span,
  Text,
} from '@chakra-ui/react';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';

import {
  type Conflict,
  type ConflictSeverity,
  worstSeverity,
} from '@/lib/schedule';

import { PopoverArrow, PopoverContent } from '@/components/ui/popover';
import useConflictMessage from '@/hooks/use-conflict-message';

export const SEVERITY_META: Record<
  ConflictSeverity,
  { color: ColorPalette; icon: React.ElementType }
> = {
  blocking: { color: 'red', icon: CircleAlert },
  warning: { color: 'yellow', icon: TriangleAlert },
  info: { color: 'gray', icon: Info },
};

/** One conflict as a line: severity icon + the reason. */
export function ConflictItem({ conflict }: { conflict: Conflict }) {
  const message = useConflictMessage();
  const { color, icon: Icon } = SEVERITY_META[conflict.severity];
  return (
    <List.Item alignItems="flex-start">
      <List.Indicator asChild color={`${color}.fg`} marginTop={0.5}>
        <Icon size={14} />
      </List.Indicator>
      {message(conflict)}
    </List.Item>
  );
}

export function ConflictList({ conflicts }: { conflicts: Array<Conflict> }) {
  return (
    <List.Root gap={1.5} variant="plain" textStyle="sm">
      {conflicts.map((conflict, index) => (
        <ConflictItem key={`${conflict.code}-${index}`} conflict={conflict} />
      ))}
    </List.Root>
  );
}

/**
 * Red / yellow / gray badge for a session's worst conflict; click it for
 * "Why is this conflicting?".
 */
export default function ConflictBadge({
  conflicts,
}: {
  conflicts: Array<Conflict>;
}) {
  const t = useTranslations('training.conflicts');
  const severity = worstSeverity(conflicts);

  if (!severity) {
    return (
      <HStack gap={1} color="green.fg" textStyle="sm">
        <CircleCheck size={14} />
        <Span>{t('clear')}</Span>
      </HStack>
    );
  }

  const { color, icon: Icon } = SEVERITY_META[severity];
  const count = conflicts.filter((c) => c.severity === severity).length;

  return (
    <Popover.Root lazyMount unmountOnExit>
      <Popover.Trigger asChild onClick={(e) => e.stopPropagation()}>
        <Badge
          as="button"
          cursor="pointer"
          variant="surface"
          borderRadius="full"
          colorPalette={color}
          aria-label={t('showWhy', { count: conflicts.length })}
        >
          <Icon size={12} />
          {count > 1
            ? t(`severityCount.${severity}`, { count })
            : t(`severity.${severity}`)}
        </Badge>
      </Popover.Trigger>
      <PopoverContent onClick={(e) => e.stopPropagation()} maxWidth="xs">
        <PopoverArrow />
        <Popover.Body>
          <Text fontWeight="medium" marginBottom={2}>
            {t('why')}
          </Text>
          <ConflictList conflicts={conflicts} />
        </Popover.Body>
      </PopoverContent>
    </Popover.Root>
  );
}
