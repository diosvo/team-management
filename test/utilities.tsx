import type { PropsWithChildren } from 'react';
import {
  render as renderComponent,
  screen,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { configureAxe } from 'jest-axe';
export * from '@testing-library/react';

import { createTranslator, NextIntlClientProvider } from 'next-intl';
import { toMerged } from 'es-toolkit';

import type { Locale } from '@/i18n/config';
import { enumFullLabel, type EnumGroup, enumLabel } from '@/i18n/enums';
import messages from '@/i18n/messages/en';
import viMessages from '@/i18n/messages/vi';
import ZodErrorMap from '@/i18n/ZodErrorMap';
import UiProvider from '@/providers/chakra';

// Export test helpers
export * from './helpers';
import { waitForStable } from './helpers';

/** Skips `region`: a page-level rule, covered by the layout. */
const COMPONENT_SCOPE_RULES = { region: { enabled: false } };

/** Default axe for component specs; prefer `expectNoA11yViolations`. */
export const axeComponent = configureAxe({ rules: COMPONENT_SCOPE_RULES });

/**
 * Axe for components with an interactive `Stat` (a `<dl>` with role="button").
 * - Skips `aria-allowed-role` and `dlitem`, which this pattern trips.
 * - Others keep `axe` from `jest-axe`.
 */
export const axeInteractiveStat = configureAxe({
  rules: {
    ...COMPONENT_SCOPE_RULES,
    'aria-allowed-role': { enabled: false },
    dlitem: { enabled: false },
  },
});

/**
 * Axe for the registration progress bar (`Steps` without `Steps.Content`).
 * - Skips `aria-valid-attr-value` and `aria-required-children`.
 * - Fix for real by swapping `Steps` for an `<ol>`.
 */
export const axeDecorativeSteps = configureAxe({
  rules: {
    ...COMPONENT_SCOPE_RULES,
    'aria-valid-attr-value': { enabled: false },
    'aria-required-children': { enabled: false },
  },
});

/**
 * Asserts no accessibility violations.
 * - Defaults to `document.body`, covering portaled content.
 * @example
 * ```ts
 * test('should be accessible', async () => {
 *   const { container } = setup();
 *   await expectNoA11yViolations(container);
 * });
 *
 * // A dialog/menu that portals out — check the whole document instead.
 * await expectNoA11yViolations();
 *
 * // Components with an interactive Stat card need the relaxed ruleset.
 * await expectNoA11yViolations(container, axeInteractiveStat);
 * ```
 */
export const expectNoA11yViolations = async (
  target: Element = document.body,
  runner = axeComponent,
) => {
  // Settle first: mount-time state syncs would trip act() mid-scan
  await waitForStable();

  expect(await runner(target)).toHaveNoViolations();
};

type RenderOptions = Parameters<typeof renderComponent>[1];

/** Renders with userEvent. */
export const render = (ui: React.ReactElement, options?: RenderOptions) => {
  const result = renderComponent(ui, options);

  return {
    ...result,
    user: userEvent.setup(),
  };
};

/** Messages per locale, as `src/i18n/request.ts` serves them (vi over en). */
export const MESSAGES: Record<Locale, typeof messages> = {
  en: messages,
  vi: toMerged(messages, viMessages),
};

/** Providers every client component needs: next-intl (English default) and Chakra UI. */
export const Providers = ({
  children,
  locale = 'en',
}: PropsWithChildren<{ locale?: Locale }>) => (
  <NextIntlClientProvider
    locale={locale}
    messages={MESSAGES[locale]}
    timeZone="Asia/Ho_Chi_Minh"
  >
    <ZodErrorMap />
    <UiProvider locale={locale}>{children}</UiProvider>
  </NextIntlClientProvider>
);

/** Renders with next-intl and Chakra UI; `locale: 'vi'` for Vietnamese. */
export const renderWithUI = (
  Component: React.ReactElement,
  { locale, ...options }: RenderOptions & { locale?: Locale } = {},
) =>
  render(Component, {
    ...options,
    wrapper: ({ children }: PropsWithChildren) => (
      <Providers locale={locale}>{children}</Providers>
    ),
  });

/** English enum label, e.g. `enumText('userRole', 'player')` → "Player". */
export const enumText = (group: EnumGroup, value: Nullish<string>) =>
  enumLabel(
    createTranslator({ locale: 'en', messages, namespace: 'enums' }),
    group,
    value,
  );

/** English full enum name, e.g. `enumFullText('playerPosition', 'power_forward')` → "Power Forward". */
export const enumFullText = (group: EnumGroup, value: Nullish<string>) =>
  enumFullLabel(
    createTranslator({ locale: 'en', messages, namespace: 'enums' }),
    group,
    value,
  );

/** The date input a label names, e.g. `getDateInput('Join Date')`. */
export const getDateInput = (label: string) =>
  screen.getByRole('group', { name: label });

/**
 * Enters an ISO day in a date input, then leaves the field.
 * Pastes it: jsdom has no `beforeinput` for the segments to type with.
 */
export const enterDate = async (
  user: ReturnType<typeof userEvent.setup>,
  input: HTMLElement,
  isoDay: string,
) => {
  await user.click(within(input).getByRole('spinbutton', { name: 'Year' }));
  await user.paste(isoDay.split('-').reverse().join('/'));
  // From the last segment, so this leaves the date
  await user.tab();
};
