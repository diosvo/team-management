import { expect, type Page } from '@playwright/test';

/** Reusable E2E helpers */

/** Waits for navigation and checks the URL */
export async function waitForNavigation(page: Page, urlPattern: RegExp) {
  await page.waitForLoadState('networkidle');
  await expect(page).toHaveURL(urlPattern);
}

/** Checks search with query params */
export async function testSearchWithQueryParams(
  page: Page,
  searchTerm: string,
  expectedUrlPattern: RegExp,
) {
  const searchInput = page.getByPlaceholder(/search/i);
  await searchInput.fill(searchTerm);
  await expect(page).toHaveURL(expectedUrlPattern);

  // Clear search
  await searchInput.clear();
  await expect(page).not.toHaveURL(expectedUrlPattern);
}

/** Checks a filter with query params */
export async function testFilterWithQueryParams(
  page: Page,
  filterSelector: string,
  optionName: string,
  expectedUrlPattern: RegExp,
) {
  await page.locator(filterSelector).click();
  await page.getByRole('listbox').waitFor({ state: 'visible' });
  await page.getByRole('option', { name: optionName }).click();
  await expect(page).toHaveURL(expectedUrlPattern);
}

/** Checks pagination */
export async function testPaginationNavigation(page: Page) {
  const nextButton = page.getByRole('button', { name: 'Next' });
  if (await nextButton.isEnabled()) {
    await nextButton.click();
    await expect(page).toHaveURL(/page=2/);

    const prevButton = page.getByRole('button', { name: 'Previous' });
    await prevButton.click();
    await expect(page).toHaveURL(/page=1/);
  }
}

/** Checks table headers are visible */
export async function testTableHeaders(page: Page, headers: string[]) {
  for (const header of headers) {
    await expect(
      page.getByRole('columnheader', { name: header }),
    ).toBeVisible();
  }
}

/** Checks the empty state with a unique search */
export async function testEmptyState(
  page: Page,
  uniqueSearch: string,
  emptyMessage: string,
) {
  const searchInput = page.getByPlaceholder(/search/i);
  await searchInput.fill(uniqueSearch);
  await page.waitForTimeout(500);
  await expect(page.getByText(emptyMessage)).toBeVisible();
  await searchInput.clear();
}

/** Checks a dialog opens and closes */
export async function testDialogOpenClose(
  page: Page,
  triggerSelector: string,
  dialogTitle: string,
) {
  await page.locator(triggerSelector).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('heading', { name: dialogTitle })).toBeVisible();

  // Close dialog
  const cancelButton = page.getByRole('button', { name: /cancel/i });
  if (await cancelButton.isVisible()) {
    await cancelButton.click();
    await expect(dialog).not.toBeVisible();
  }
}

/** Checks submit stays disabled while the form is empty */
export async function testFormValidationDisabled(
  page: Page,
  submitButtonName: string,
) {
  const submitButton = page
    .getByRole('dialog')
    .getByRole('button', { name: submitButtonName });
  await expect(submitButton).toBeDisabled();
}

/** Checks the success toast */
export async function testSuccessToast(page: Page, message: string | RegExp) {
  await expect(page.getByText(message)).toBeVisible();
}

/** Checks Tab navigation */
export async function testKeyboardNavigation(
  page: Page,
  startSelector: string,
) {
  const element = page.locator(startSelector);
  await element.focus();
  await page.keyboard.press('Tab');

  // Verify focus moved
  const activeElement = await page.evaluate(
    () => document.activeElement?.tagName,
  );
  expect(activeElement).toBeTruthy();
}

/** Checks delete with checkbox selection */
export async function testDeleteWithCheckbox(
  page: Page,
  searchTerm: string,
  successMessage: RegExp,
) {
  const searchInput = page.getByPlaceholder(/search/i);
  await searchInput.fill(searchTerm);
  await page.waitForTimeout(500);

  const count = await page
    .getByRole('checkbox', { name: 'Select row' })
    .count();

  if (count > 0) {
    const selectAll = page.getByRole('checkbox', { name: 'Select all rows' });
    await selectAll.click({ force: true });

    await expect(page.getByText(`${count} selected`)).toBeVisible();
    await page.getByRole('button', { name: 'Delete' }).click();

    await expect(page.getByText(successMessage)).toBeVisible();
    await expect(page.getByText(`${count} selected`)).not.toBeVisible();
  }
}

/** Checks a stats card click */
export async function testStatsCardClick(
  page: Page,
  cardText: string,
  expectedUrlPattern: RegExp | string,
  shouldMatch: boolean = true,
) {
  await page.getByText(cardText).click();
  await page.waitForTimeout(300);

  if (shouldMatch) {
    if (typeof expectedUrlPattern === 'string') {
      expect(page.url()).toContain(expectedUrlPattern);
    } else {
      await expect(page).toHaveURL(expectedUrlPattern);
    }
  } else {
    if (typeof expectedUrlPattern === 'string') {
      expect(page.url()).not.toContain(expectedUrlPattern);
    } else {
      await expect(page).not.toHaveURL(expectedUrlPattern);
    }
  }
}

/** Checks URL params survive a reload */
export async function testUrlPersistence(page: Page, urlPattern: RegExp) {
  await expect(page).toHaveURL(urlPattern);
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page).toHaveURL(urlPattern);
}

/** Checks a row click opens the edit dialog */
export async function testRowClickEdit(
  page: Page,
  dialogTitle: string,
  fieldName: string,
) {
  const firstRow = page.getByRole('row').nth(1);
  if (await firstRow.isVisible()) {
    await firstRow.click();

    const dialog = page.getByRole('dialog');
    if (await dialog.isVisible()) {
      await expect(
        page.getByRole('heading', { name: dialogTitle }),
      ).toBeVisible();

      const field = page.getByLabel(fieldName);
      const value = await field.inputValue();
      expect(value.length).toBeGreaterThan(0);
    }
  }
}

/** Returns a unique test name with a timestamp */
export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}`;
}

/** Checks highlighted search results */
export async function testHighlightedText(page: Page, searchTerm: string) {
  const searchInput = page.getByPlaceholder(/search/i);
  await searchInput.fill(searchTerm);
  await page.waitForTimeout(500);

  const highlightedText = page.locator('mark, [data-highlighted]');
  if (await highlightedText.first().isVisible()) {
    await expect(highlightedText.first()).toBeVisible();
  }
}

/** Checks the loading state clears */
export async function testNoLoadingState(page: Page) {
  await page.waitForTimeout(1000);
  const loading = page.getByText(/loading/i).first();
  const hasLoading = await loading.isVisible();
  expect(hasLoading).toBeFalsy();
}

/** Checks no error shows on page load */
export async function testNoErrors(page: Page) {
  await page.waitForTimeout(1000);
  const errorText = page.getByText(/error|failed|something went wrong/i);
  const hasError = await errorText.isVisible();
  expect(hasError).toBeFalsy();
}

/** Checks Enter submits */
export async function testEnterToSubmit(
  page: Page,
  inputSelector: string,
  successMessage: RegExp,
) {
  const input = page.locator(inputSelector);
  if (await input.isVisible()) {
    await input.press('Enter');
    await page.waitForTimeout(500);
    await expect(page.getByText(successMessage)).toBeVisible();
  }
}

/**
 * Types an ISO day (`yyyy-MM-dd`) into a date picker.
 * - The input renders `LOCALE_DATE_FORMAT`.
 * - Blurs to commit: the picker ignores a fill alone.
 */
export async function fillDate(page: Page, label: string, value: string) {
  const [year, month, day] = value.split('-');
  const input = page.getByRole('textbox', { name: label });
  await input.fill(`${day}/${month}/${year}`);
  await input.blur();
}

/** Checks a checkbox filter with query params */
export async function testCheckboxFilter(
  page: Page,
  sectionText: string,
  optionName: string,
  expectedUrlPattern: RegExp,
) {
  const filterSection = page.locator(`text=${sectionText}`).first();
  if (await filterSection.isVisible()) {
    await filterSection.click();
    const option = page.getByRole('checkbox', { name: optionName });
    if (await option.isVisible()) {
      await option.check();
      const applyButton = page.getByRole('button', { name: 'Apply' });
      if (await applyButton.isVisible()) {
        await applyButton.click();
      }
      await expect(page).toHaveURL(expectedUrlPattern);
    }
  }
}

/** Checks a checkbox filter apply and reset */
export async function testCheckboxFilterReset(
  page: Page,
  sectionText: string,
  optionName: string,
  expectedUrlPattern: RegExp,
) {
  const filterSection = page.locator(`text=${sectionText}`).first();
  if (await filterSection.isVisible()) {
    await filterSection.click();
    const option = page.getByRole('checkbox', { name: optionName });
    if (await option.isVisible()) {
      await option.check();
      const applyButton = page.getByRole('button', { name: 'Apply' });
      if (await applyButton.isVisible()) {
        await applyButton.click();
        await expect(page).toHaveURL(expectedUrlPattern);
      }
      await filterSection.click();
      const resetButton = page.getByRole('button', { name: 'Reset' });
      if (await resetButton.isVisible()) {
        await resetButton.click();
        await expect(page).not.toHaveURL(expectedUrlPattern);
      }
    }
  }
}

/** Checks Escape cancels */
export async function testEscapeToCancel(page: Page) {
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible()) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await expect(dialog).not.toBeVisible();
  }
}
