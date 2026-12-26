import {
  Drawer,
  Heading,
  List,
  Portal,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react';

import { CloseButton } from '@/components/ui/close-button';

import { isBanned } from './analysis';
import { Flag, LevelBadge, Reason, SiteBadge, StatusBadge } from './badges';
import { BanButton, BanStatus } from './ban';
import { formatBanEnd, formatDateTime, toCountryName } from './format';
import type { Report, SuspectIp } from './types';

/** Everything known about one IP; closed without a `row`. */
export const IpDrawer = ({
  row,
  report,
  onClose,
}: {
  row: SuspectIp | undefined;
  report: Report;
  onClose: () => void;
}) => (
  <Drawer.Root
    open={Boolean(row)}
    size="md"
    onOpenChange={({ open }) => !open && onClose()}
  >
    <Portal>
      <Drawer.Backdrop />
      <Drawer.Positioner>
        {row && (
          <Drawer.Content>
            <Drawer.Header justifyContent="flex-start">
              <Drawer.Title flex="none">{row.ip}</Drawer.Title>
              <LevelBadge row={row} />
            </Drawer.Header>
            <Drawer.Body>
              <Stack gap={5}>
                <Stack gap={1}>
                  {row.code && (
                    <Text>
                      <Flag code={row.code} /> {toCountryName(row.code)}
                    </Text>
                  )}
                  <Text>First seen: {formatDateTime(row.first)}</Text>
                  <Text>Last seen: {formatDateTime(row.last)}</Text>
                  <Text>
                    fail2ban:{' '}
                    {row.bannedUntil && isBanned(row, report.updated) ? (
                      <>
                        banned {formatBanEnd(row.bannedUntil)}{' '}
                        <BanButton
                          action="unbanip"
                          rows={[row]}
                          report={report}
                        >
                          Unban
                        </BanButton>
                      </>
                    ) : (
                      <>
                        {report.banned && 'not banned '}
                        <BanStatus row={row} report={report} />
                      </>
                    )}
                  </Text>
                </Stack>
                <section>
                  <Heading size="sm">Reasons</Heading>
                  <List.Root ps={4}>
                    {row.reasons.map((reason) => (
                      <List.Item key={reason}>
                        <Reason text={reason} />
                      </List.Item>
                    ))}
                  </List.Root>
                </section>
                <section>
                  <Heading size="sm">
                    Requested URLs ({row.paths.length}/{row.pathCount})
                  </Heading>
                  <Table.Root size="sm">
                    <Table.Body>
                      {row.paths.map(
                        ({ site, method, path, status, count }) => (
                          <Table.Row
                            key={`${site} ${method} ${path} ${status}`}
                          >
                            <Table.Cell>{count}×</Table.Cell>
                            <Table.Cell>
                              <SiteBadge site={site} />
                            </Table.Cell>
                            <Table.Cell wordBreak="break-all">
                              {method} {path}
                            </Table.Cell>
                            <Table.Cell>
                              <StatusBadge status={status} />
                            </Table.Cell>
                          </Table.Row>
                        ),
                      )}
                    </Table.Body>
                  </Table.Root>
                </section>
                <section>
                  <Heading size="sm">
                    Browser names ({row.agents.length})
                  </Heading>
                  <List.Root ps={4} wordBreak="break-word">
                    {row.agents.map((agent) => (
                      <List.Item key={agent}>{agent}</List.Item>
                    ))}
                  </List.Root>
                </section>
              </Stack>
            </Drawer.Body>
            <Drawer.CloseTrigger asChild>
              <CloseButton size="sm" />
            </Drawer.CloseTrigger>
          </Drawer.Content>
        )}
      </Drawer.Positioner>
    </Portal>
  </Drawer.Root>
);
