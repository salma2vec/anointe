import { expect, test } from '@playwright/test';

test('opens the silent studio and responds to the keyboard', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ANOINTE' })).toBeVisible();
  await page.getByRole('button', { name: /enter/i }).click();
  await expect(page.getByText(/Before matter/)).toBeVisible();
  await page.getByRole('button', { name: /Silent studio/ }).click();
  await expect(page.locator('canvas.matter-canvas')).toBeVisible();
  await expect(page.getByText(/Silent studio/)).toBeVisible();
  await page.keyboard.press('A');
  await expect(page.locator('canvas.matter-canvas')).toBeVisible();
});
test('input chooser adapts to mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto('/');
  await page.getByRole('button', { name: /enter/i }).click();
  await expect(page.getByRole('button', { name: /Connect MIDI/ })).toBeVisible();
});
