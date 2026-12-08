import { expect, test } from '@playwright/test';

test('public landing and guest portal render against local Firebase emulators', async ({ page }) => {
  const consoleErrors: string[] = [];
  const externalFirebaseRequests: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/firebase|googleapis/i.test(url.hostname) && !['127.0.0.1', 'localhost'].includes(url.hostname)) {
      externalFirebaseRequests.push(request.url());
    }
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Welcome to SEE2RU' })).toBeVisible();
  await page.goto('/portal', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'SEE2RU Guest Portal' })).toBeVisible();
  await expect.poll(() => externalFirebaseRequests).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
