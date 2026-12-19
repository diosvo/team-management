'use client';

import { useTranslations } from 'next-intl';
import { Button, HStack } from '@chakra-ui/react';
import { ExternalLink } from 'lucide-react';

import { BETTER_AUTH_DASHBOARD_URL } from '@/utils/constants';

import usePermissions from '@/hooks/use-permissions';

/** Header right: sign-in events live in Better Auth (admins only). */
export default function AuditLogHeader() {
  const t = useTranslations('auditLogs');
  const { isAdmin } = usePermissions();

  if (!isAdmin) return null;

  return (
    <HStack justifyContent="flex-end">
      <Button variant="outline" asChild>
        <a
          href={BETTER_AUTH_DASHBOARD_URL}
          target="_blank"
          rel="noopener noreferrer"
          title={t('dashboardHint')}
        >
          <ExternalLink />
          {t('dashboardLink')}
        </a>
      </Button>
    </HStack>
  );
}
