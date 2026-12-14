import { expect, test } from '@playwright/test';

test('opens the silent studio and responds to the keyboard', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ANOINTE' })).toBeVisible();
  await page.getByRole('button', { name: /enter/i }).click();
  await expect(page.getByText(/Before matter/)).toBeVisible();
  await page.getByRole('button', { name: /Silent studio/ }).click();
  await expect(page.locator('canvas.matter-canvas')).toBeVisible();
  await expect(page.getByText(/Silent studio/)).toBeVisible();
  await page.keyboard.down('a');
  await page.waitForTimeout(300);
  await page.keyboard.up('a');
  await expect(page.locator('canvas.matter-canvas')).toBeVisible();
});

test('keyboard shortcuts choose an input and return', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /enter/i })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Before matter/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'ANOINTE' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Before matter/)).toBeVisible();
  await page.keyboard.press('4');
  await expect(page.locator('canvas.matter-canvas')).toBeVisible();
});

test('temper panel opens, adjusts, and closes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /enter/i }).click();
  await page.getByRole('button', { name: /Silent studio/ }).click();
  await page.getByRole('button', { name: /Temper/ }).click();
  await expect(page.getByRole('heading', { name: 'Instrument temper' })).toBeVisible();
  const restraint = page
    .locator('.range-control', { hasText: 'Visual restraint' })
    .locator('input[type="range"]');
  await restraint.fill('0.9');
  await expect(
    page.locator('.range-control', { hasText: 'Visual restraint' }).locator('output'),
  ).toHaveText('0.90');
  const palette = page.locator('.select-control', { hasText: 'Ink palette' }).locator('select');
  await palette.selectOption('indigo');
  await expect(palette).toHaveValue('indigo');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Instrument temper' })).not.toBeVisible();
});

test('shifted commands hide the interface and hold the field', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /enter/i }).click();
  await page.getByRole('button', { name: /Silent studio/ }).click();
  await expect(page.getByRole('button', { name: /Temper/ })).toBeVisible();
  await page.keyboard.press('Shift+H');
  await expect(page.locator('main.studio')).toHaveClass(/ui-hidden/);
  await page.keyboard.press('Shift+H');
  await expect(page.locator('main.studio')).not.toHaveClass(/ui-hidden/);
  await page.keyboard.press('Shift+L');
  await expect(page.getByText(/Field held/i)).toBeVisible();
  await page.getByRole('button', { name: /Release/i }).click();
  await expect(page.getByText(/Field held/i)).not.toBeVisible();
});

test('input chooser adapts to mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto('/');
  await page.getByRole('button', { name: /enter/i }).click();
  await expect(page.getByRole('button', { name: /Connect MIDI/ })).toBeVisible();
});

test('touch strikes play the field on mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto('/');
  await page.getByRole('button', { name: /enter/i }).click();
  await page.getByRole('button', { name: /Silent studio/ }).click();
  const canvas = page.locator('canvas.matter-canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (box) await page.touchscreen.tap(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await expect(canvas).toBeVisible();
});
