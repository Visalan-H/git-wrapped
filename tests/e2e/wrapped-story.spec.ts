import { expect, test } from '@playwright/test';

import { noActivityUserFixture, publicApiErrorFixtures, typicalActiveUserFixture } from '../fixtures';

async function mockWrappedApi(page: import('@playwright/test').Page, body: unknown, status = 200) {
  await page.route('**/api/wrapped/**', (route) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }),
  );
}

test('a visitor can go from the landing page through all eight slides to the finale', async ({ page }) => {
  await mockWrappedApi(page, typicalActiveUserFixture);
  await page.goto('/');

  await page.getByLabel(/github username/i).fill('atlas-coder');
  await page.getByRole('button', { name: /generate my wrapped/i }).click();

  await expect(page.getByText('Slide 1 of 8')).toBeVisible();

  for (let step = 1; step < 8; step += 1) {
    await page.getByRole('button', { name: 'Next slide' }).click();
    await expect(page.getByText(`Slide ${step + 1} of 8`)).toBeVisible();
  }

  await expect(page.getByRole('button', { name: 'Next slide' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Download card' })).toBeVisible();
});

test('direct navigation to a wrapped URL renders the story without visiting the landing page first', async ({ page }) => {
  await mockWrappedApi(page, typicalActiveUserFixture);
  await page.goto('/wrapped/atlas-coder');

  await expect(page.getByText('Slide 1 of 8')).toBeVisible();
});

test('keyboard-only navigation advances and retreats through the story', async ({ page }) => {
  await mockWrappedApi(page, typicalActiveUserFixture);
  await page.goto('/wrapped/atlas-coder');
  await expect(page.getByText('Slide 1 of 8')).toBeVisible();

  await page.getByRole('group').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Slide 2 of 8')).toBeVisible();

  await page.keyboard.press('ArrowLeft');
  await expect(page.getByText('Slide 1 of 8')).toBeVisible();
});

test('the accessible summary lists every stat outside the animated flow', async ({ page }) => {
  await mockWrappedApi(page, typicalActiveUserFixture);
  await page.goto('/wrapped/atlas-coder');
  await expect(page.getByText('Slide 1 of 8')).toBeVisible();

  await page.getByRole('button', { name: 'Review all stats' }).click();

  await expect(page.getByRole('heading', { level: 2, name: 'Totals' })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();

  await page.getByRole('button', { name: /back to the story/i }).click();
  await expect(page.getByText('Slide 1 of 8')).toBeVisible();
});

test('a zero-activity account shows the kind no-activity state', async ({ page }) => {
  await mockWrappedApi(page, noActivityUserFixture);
  await page.goto('/wrapped/quiet-coder');

  await expect(page.getByRole('heading', { name: /next commit starts the story/i })).toBeVisible();
});

test('an unknown account shows a correctable not-found state', async ({ page }) => {
  await mockWrappedApi(page, publicApiErrorFixtures.notFound, 404);
  await page.goto('/wrapped/nobody-here');

  await expect(page.getByRole('alert')).toContainText(publicApiErrorFixtures.notFound.message);
  await expect(page.getByRole('button', { name: /try a different username/i })).toBeVisible();
});

test('invalid landing-page input is rejected without a network request', async ({ page }) => {
  let requested = false;
  await page.route('**/api/wrapped/**', (route) => {
    requested = true;
    return route.continue();
  });

  await page.goto('/');
  await page.getByLabel(/github username/i).fill('--nope--');
  await page.getByRole('button', { name: /generate my wrapped/i }).click();

  await expect(page.getByRole('alert')).toContainText(/enter a valid github username/i);
  expect(requested).toBe(false);
});
