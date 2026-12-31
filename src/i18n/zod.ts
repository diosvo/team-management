import type { useTranslations } from 'next-intl';
import { isNil } from 'es-toolkit';
import type { z } from 'zod';

type ValidationTranslator = ReturnType<typeof useTranslations<'validation'>>;

/** Localized generic zod message, or `undefined` for zod's own. */
export function localizeIssue(
  issue: z.core.$ZodRawIssue,
  t: ValidationTranslator,
): string | undefined {
  const { code, origin } = issue;
  const isString = origin === 'string';
  const isArray = origin === 'array' || origin === 'set';

  if (code === 'too_small' || code === 'too_big') {
    const bound = Number(code === 'too_small' ? issue.minimum : issue.maximum);
    if (isString && issue.exact) return t('exactDigits', { length: bound });
    if (isString && code === 'too_small' && bound === 1) return t('required');
    if (isString) {
      return code === 'too_small'
        ? t('minLength', { min: bound })
        : t('maxLength', { max: bound });
    }
    if (isArray) {
      return code === 'too_small'
        ? t('minItems', { min: bound })
        : t('maxItems', { max: bound });
    }
    return code === 'too_small'
      ? t('minValue', { min: bound })
      : t('maxValue', { max: bound });
  }
  if (code === 'invalid_format' && issue.format === 'email') return t('email');
  if (isNil(issue.input)) return t('required');
  return undefined;
}
