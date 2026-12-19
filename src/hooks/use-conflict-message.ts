import { useTranslations } from 'next-intl';

import type { Conflict } from '@/lib/schedule';

import { enumLabel } from '@/i18n/enums';

/** A conflict's one-line reason in the viewer's language (`training.conflicts.code`). */
export default function useConflictMessage() {
  const t = useTranslations('training.conflicts');
  const te = useTranslations('enums');

  return ({ code, values = {} }: Conflict): string =>
    t(`code.${code}`, {
      ...values,
      kind: values.kind ?? 'session',
      team: values.team ?? t('anotherTeam'),
      type: values.type
        ? enumLabel(te, 'sessionType', values.type).toLowerCase()
        : '',
    } as never);
}
