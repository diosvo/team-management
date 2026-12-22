import { getTranslations } from 'next-intl/server';

import { ResponseFactory } from '@/utils/response';

/** The answer to a payload its schema refuses; the form shows the exact field. */
export async function invalidInput() {
  const t = await getTranslations('actions.common');
  return ResponseFactory.error(t('invalidValues'));
}
