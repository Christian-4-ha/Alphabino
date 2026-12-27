import { expect, test } from '@playwright/test';

test('the built app starts and serves its pictures', async ({ page, request }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Alphabino' })).toBeVisible();
  expect((await request.get('pictures/giraffe.svg')).ok()).toBe(true);
});
