import { Button, Clipboard, HStack, Icon, Text } from '@chakra-ui/react';
import { Check, Info } from 'lucide-react';

import { Tooltip } from '@/components/ui/tooltip';

import { BAN_RULES, isBanned, needsBan } from './analysis';
import type { Report, SuspectIp } from './types';

/** Copies the command for the IPs; the page itself can't ban or unban. */
export const BanButton = ({
  action = 'banip',
  rows,
  report,
  reason,
  children,
}: {
  action?: 'banip' | 'unbanip';
  rows: Array<SuspectIp>;
  report: Report;
  /** Shown on hover. */
  reason?: string;
  children: React.ReactNode;
}) => (
  <Clipboard.Root
    display="inline-block"
    value={[report.jailCommand, action, ...rows.map(({ ip }) => ip)].join(' ')}
    // A click on the row opens the details.
    onClick={(event) => event.stopPropagation()}
  >
    <Tooltip content={reason} disabled={!reason}>
      <Clipboard.Trigger asChild>
        <Button size="2xs" colorPalette={action === 'banip' ? 'red' : 'gray'}>
          <Clipboard.Indicator copied="Copied">{children}</Clipboard.Indicator>
        </Button>
      </Clipboard.Trigger>
    </Tooltip>
  </Clipboard.Root>
);

/** Column header; the tooltip tells when the Ban button shows. */
export const BanHeader = () => (
  <Tooltip
    content={BAN_RULES.map((rule) => (
      <Text key={rule}>{rule}</Text>
    ))}
  >
    <HStack as="span" display="inline-flex" gap={1} tabIndex={0} cursor="help">
      fail2ban <Info size={12} />
    </HStack>
  </Tooltip>
);

/** Tick if banned, button if worth banning, empty if no action, dash until fail2ban is read. */
export const BanStatus = ({
  row,
  report,
}: {
  row: SuspectIp;
  report: Report;
}) => {
  if (!report.banned) return '–';
  if (needsBan(row, report)) {
    return (
      <BanButton rows={[row]} report={report} reason={row.reasons.join(', ')}>
        Ban
      </BanButton>
    );
  }
  if (!isBanned(row, report.updated)) return null;
  return (
    <Icon
      as={Check}
      role="img"
      aria-label="Banned"
      color="green.fg"
      boxSize={4}
    />
  );
};
