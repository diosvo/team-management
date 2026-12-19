import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

import { toLabel } from '@/utils/formatter';

import { navLabel } from '@/app/(protected)/_helpers/utils';

import type { ActionLabels } from './actions';

/** Page, subject and verb names for audit actions, in the current locale */
export default function useActionLabels(): ActionLabels {
  const t = useTranslations('auditLogs');
  const tNav = useTranslations('shell.nav');

  return useMemo(
    () => ({
      page: (key) => navLabel(tNav, key),
      subject: (prefix) => t(`subjects.${prefix}` as never),
      // An unlisted verb reads as its own words
      verb: (verb) => {
        const key = `verbs.${verb}` as never;
        return t.has(key) ? t(key) : toLabel(verb);
      },
    }),
    [t, tNav],
  );
}
