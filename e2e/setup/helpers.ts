import { expect, type Locator, type Page } from '@playwright/test';
import { addDays, format } from 'date-fns';
import { escapeRegExp } from 'es-toolkit';

type Name = string | RegExp;

const containing = (text: Name) =>
  typeof text === 'string' ? new RegExp(escapeRegExp(text)) : text;

// #region Data
export const uniqueName = (prefix: string) =>
  `${prefix} ${crypto.randomUUID().slice(0, 8)}`;

export const isoDay = (date: Date) => format(date, 'yyyy-MM-dd');
export const isoIn = (days: number) => isoDay(addDays(new Date(), days));

/** A day in a week that no other test or retry uses. */
let weeksUsed = Number(process.env.TEST_WORKER_INDEX) * 100;
export const uniqueDay = () => isoIn(100 + 7 * weeksUsed++);
// #endregion

// #region Pages
/** Server-rendered controls ignore input until React attaches to them. */
async function waitForHydration(page: Page) {
  await page.waitForFunction(() =>
    [...document.querySelectorAll('button, input')].every((control) =>
      Object.keys(control).some((key) => key.startsWith('__reactProps$')),
    ),
  );
}

export async function openPage(page: Page, path: string) {
  await page.goto(path);
  await waitForHydration(page);
}

/** Opens a list narrowed down to `term`, as its table shows ten rows a page. */
export const openList = (page: Page, path: string, term: string) =>
  openPage(page, `${path}?${new URLSearchParams({ q: term })}`);

export async function reloadPage(page: Page) {
  await page.reload();
  await waitForHydration(page);
}

export async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await passwordInput(page).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
}

// "Password" also labels the visibility toggle
export const passwordInput = (page: Page) =>
  page.getByRole('textbox', { name: 'Password' });

export const mainNav = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' });
export const main = (page: Page) => page.getByRole('main');

export async function chooseAccountMenu(page: Page, item: string) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

export async function expectToast(page: Page, message: Name) {
  await expect(
    page
      .getByRole('region', { name: /^Notifications/ })
      .getByText(message)
      .first(),
  ).toBeVisible();
}

export async function expectTexts(scope: Page | Locator, texts: Array<string>) {
  for (const text of texts) {
    await expect(scope.getByText(text, { exact: true }).first()).toBeVisible();
  }
}
// #endregion

// #region Tables
export const row = (scope: Page | Locator, name: Name) =>
  scope.getByRole('row', { name: containing(name) });

/** Selectable rows only: leaves out the header and dialog tables. */
export const dataRows = (page: Page) =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('checkbox', { name: 'Select row' }) });

export async function expectHeaders(page: Page, headers: Array<string>) {
  for (const name of headers) {
    await expect(
      page.getByRole('columnheader', { name, exact: true }),
    ).toBeVisible();
  }
}

export async function expectRows(
  page: Page,
  { shown, hidden }: { shown: Array<Name>; hidden: Array<Name> },
) {
  for (const name of shown) await expect(row(page, name)).toBeVisible();
  for (const name of hidden) await expect(row(page, name)).toHaveCount(0);
}

/** Chakra hides the input itself, so the click goes to the label around it. */
export const toggle = (control: Locator) => control.locator('..').click();

export async function selectRow(page: Page, name: Name) {
  const checkbox = row(page, name).getByRole('checkbox', {
    name: 'Select row',
  });
  await toggle(checkbox);
  await expect(checkbox).toBeChecked();
}

export async function deleteRow(page: Page, name: Name) {
  await selectRow(page, name);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
}

export async function openRow(page: Page, name: Name, cell: Name) {
  await row(page, name)
    .getByRole('cell', { name: containing(cell) })
    .click();
}
// #endregion

// #region Filters
export async function search(page: Page, term: string) {
  await main(page).getByRole('searchbox').fill(term);
}

async function openFilters(page: Page) {
  await page.getByRole('button', { name: /^Filters/ }).click();
  return page.getByRole('dialog', { name: 'Advanced Filters' });
}

export async function applyFilters(page: Page, options: Array<string>) {
  const drawer = await openFilters(page);
  for (const option of options) {
    await drawer.getByText(option, { exact: true }).click();
  }
  await drawer.getByRole('button', { name: 'Apply' }).click();
  await expect(drawer).toBeHidden();
}

export async function resetFilters(page: Page) {
  const drawer = await openFilters(page);
  await drawer.getByRole('button', { name: 'Reset all' }).click();
  await drawer.getByRole('button', { name: 'Apply' }).click();
  await expect(drawer).toBeHidden();
}

export const rangeTrigger = (page: Page, label: string) =>
  page.getByRole('button', { name: new RegExp(`^${label}:`) });

export async function pickRange(page: Page, label: string, preset: string) {
  await rangeTrigger(page, label).click();
  await page.getByRole('button', { name: preset, exact: true }).click();
}
// #endregion

// #region Dialogs and forms
export const dialog = (page: Page, name?: Name) =>
  page.getByRole('dialog', { name });

export async function openDialog(page: Page, trigger: string, title: Name) {
  await main(page).getByRole('button', { name: trigger, exact: true }).click();
  const opened = dialog(page, title);
  await expect(opened).toBeVisible();
  return opened;
}

export const submit = (form: Locator, name: Name) =>
  form.getByRole('button', { name, exact: true }).click();

export async function closeDialog(opened: Locator) {
  await opened.getByRole('button', { name: 'Close' }).click();
  await expect(opened).toBeHidden();
}

/** Date inputs are three segments (dd/MM/yyyy) that advance while typing. */
export async function fillDate(scope: Locator, label: string, iso: string) {
  const input = scope
    .locator('[data-scope="date-input"]')
    .and(scope.getByRole('group', { name: label }));
  await input.getByRole('spinbutton', { name: 'Day' }).click();
  await input.page().keyboard.type(iso.split('-').reverse().join(''));
  await input.page().keyboard.press('Tab');
}

export async function chooseRadio(
  scope: Locator,
  group: string,
  option: string,
) {
  await scope
    .getByRole('radiogroup', { name: group })
    .getByText(option, { exact: true })
    .click();
}

/** Dialogs hide the portalled list from the accessibility tree. */
export const listOptions = (page: Page) =>
  page
    .locator('[role="listbox"][data-state="open"]')
    .getByRole('option', { includeHidden: true });

/** Picks the option starting with `option`, after a jersey number if any. */
export async function pickOption(trigger: Locator, option: Name) {
  await trigger.click();
  await listOptions(trigger.page())
    .filter({
      hasText:
        typeof option === 'string'
          ? new RegExp(`^(\\d+ - )?${escapeRegExp(option)}`)
          : option,
    })
    .first()
    .click();
}

export const combobox = (scope: Page | Locator, name: Name) =>
  scope.getByRole('combobox', { name });

/** Multi-selects stay open after a pick; Escape closes only the list. */
export async function pickOptions(trigger: Locator, options: Array<Name>) {
  for (const option of options) await pickOption(trigger, option);
  await trigger.page().keyboard.press('Escape');
}
// #endregion
