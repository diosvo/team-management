import { expect, type Locator, test } from '@playwright/test';
import { Workbook } from 'exceljs';

import {
  combobox,
  listOptions,
  openDialog,
  openPage,
  submit,
} from '../setup/helpers';

async function downloadWorkbook(form: Locator) {
  const [download] = await Promise.all([
    form.page().waitForEvent('download'),
    submit(form, 'Download'),
  ]);
  const workbook = new Workbook();
  await workbook.xlsx.readFile(await download.path());
  return { filename: download.suggestedFilename(), workbook };
}

test('opens with the usual provider and price', async ({ page }) => {
  await openPage(page, '/roster');

  const form = await openDialog(page, 'Jersey form', 'Jersey order form');

  await expect(combobox(form, 'Uniform provider')).toHaveText('Hoops');
  await expect(form.getByRole('spinbutton')).toHaveValue('360,000');
});

test('offers a catch-all provider', async ({ page }) => {
  await openPage(page, '/roster');

  const form = await openDialog(page, 'Jersey form', 'Jersey order form');
  await combobox(form, 'Uniform provider').click();

  await expect(listOptions(page).filter({ hasText: 'Others' })).toBeVisible();
});

test('downloads a workbook prefilled with the active players', async ({
  page,
}) => {
  await openPage(page, '/roster');

  const form = await openDialog(page, 'Jersey form', 'Jersey order form');
  const { filename, workbook } = await downloadWorkbook(form);

  const team = workbook.getWorksheet('Đội')!;
  expect(filename).toBe(`[Rovers] Đặt đồ - ${new Date().getFullYear()}.xlsx`);
  expect(workbook.worksheets.map(({ name }) => name)).toEqual([
    'Đội',
    'Ngoài đội',
    'Bảng size',
    'Mẫu đồ',
  ]);
  expect(team.getRow(2).values).toEqual(
    expect.arrayContaining(['Tên', 'Số áo', 'Size áo', 'Đã thu tiền']),
  );
  expect(team.getCell('L2').value).toBe(360_000);
  expect(team.getCell('B3').value).toBeTruthy();
  expect(workbook.getWorksheet('Bảng size')!.getImages()).toHaveLength(3);
});

test('explains the Google callback page when opened directly', async ({
  page,
}) => {
  await page.goto('/google-callback');

  await expect(
    page.getByText(
      'Could not create the Google Sheet. You can close this tab.',
    ),
  ).toBeVisible();
});
