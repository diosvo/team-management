import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { NextIntlClientProvider } from 'next-intl';
import {
  Container,
  HStack,
  Link,
  SimpleGrid,
  Stack,
  Text,
} from '@chakra-ui/react';
import { NuqsAdapter } from 'nuqs/adapters/react';

import PageTitle from '@/components/PageTitle';
import common from '@/i18n/messages/en/common.json';
import components from '@/i18n/messages/en/components.json';
import UiProvider from '@/providers/chakra';

import { Compare, Timeline } from './Compare';
import { formatDateTime, formatWindow } from './format';
import { IpDrawer } from './IpDrawer';
import { Analysis, Numbers } from './Overview';
import { Suspects } from './Suspects';
import type { Report } from './types';

const REFRESH_MS = 5000;

/** Has the server read the bans now; the next refresh shows them. */
const askForBans = () => void fetch('/data.json?bans').catch(() => {});

/** Latest report, read again every 5 seconds. */
const useReport = () => {
  const [report, setReport] = useState<Report | null>(null);
  const [isStale, setIsStale] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const response = await fetch('/data.json');
        if (!response.ok) throw new Error(response.statusText);
        setReport((await response.json()) as Report);
        setIsStale(false);
      } catch {
        setIsStale(true);
      }
      timer = setTimeout(load, REFRESH_MS);
    };
    void load();
    askForBans();
    // Back from Terminal, after a ban or unban.
    window.addEventListener('focus', askForBans);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', askForBans);
    };
  }, []);
  return { report, isStale };
};

const App = () => {
  const { report, isStale } = useReport();
  const [openIp, setOpenIp] = useState<string | null>(null);

  // "/" jumps to the search box.
  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      const isTyping =
        event.target instanceof HTMLElement &&
        event.target.matches('input, select, textarea');
      if (event.key !== '/' || isTyping) return;
      event.preventDefault();
      document.getElementsByName('search-input')[0]?.focus();
    };
    document.addEventListener('keydown', focusSearch);
    return () => document.removeEventListener('keydown', focusSearch);
  }, []);

  return (
    <Container maxWidth="8xl" paddingY={6}>
      <Stack gap={5}>
        <HStack justify="space-between" wrap="wrap">
          <PageTitle title="Security" />
          <HStack gap={4}>
            <Link href="http://localhost:7890">Portal traffic</Link>
            <Link href="http://localhost:7892">Intro traffic</Link>
          </HStack>
        </HStack>
        <Text textStyle="secondary" color={isStale ? 'fg.error' : 'fg.muted'}>
          {isStale && 'Connection lost, the numbers may be old. '}
          {report
            ? `Last ${formatWindow(report.window)} · Updated ${formatDateTime(report.updated)} (VN)`
            : 'Loading…'}
        </Text>
        {report && (
          <>
            <Analysis report={report} onOpen={setOpenIp} />
            <Numbers report={report} />
            <SimpleGrid columns={{ base: 1, lg: 2 }} gap={4}>
              <Timeline report={report} />
              <Compare sites={report.sites} />
            </SimpleGrid>
            <Suspects report={report} onOpen={setOpenIp} />
            <IpDrawer
              row={report.ips.find((row) => row.ip === openIp)}
              report={report}
              onClose={() => setOpenIp(null)}
            />
          </>
        )}
        <Link href="https://db-ip.com" color="fg.muted" textStyle="caption">
          IP Geolocation by DB-IP
        </Link>
      </Stack>
    </Container>
  );
};

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <NextIntlClientProvider
      locale="en"
      messages={{ common, components }}
      timeZone="Asia/Ho_Chi_Minh"
    >
      <UiProvider>
        <NuqsAdapter>
          <App />
        </NuqsAdapter>
      </UiProvider>
    </NextIntlClientProvider>,
  );
}
