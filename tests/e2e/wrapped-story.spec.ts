import { expect, test } from '@playwright/test';

import { sampleReport } from '../../src/features/landing/sampleReport';
import { noActivityUserFixture, publicApiErrorFixtures, typicalActiveUserFixture } from '../fixtures';

async function mockWrappedApi(page: import('@playwright/test').Page, body: unknown, status = 200) {
  await page.route('**/api/wrapped/**', (route) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }),
  );
}

/** The story opens on a start screen that covers it until tapped. */
async function startStory(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: /tap to start/i }).click();
  await expect(page.getByRole('button', { name: /tap to start/i })).toHaveCount(0);
  await expect(page.getByText('Slide 1 of 11')).toBeAttached();
}

/** Drags the slide with the mouse, the way a finger swipes it. */
async function swipe(page: import('@playwright/test').Page, fromY: number, toY: number) {
  await page.mouse.move(195, fromY);
  await page.mouse.down();
  await page.mouse.move(195, (fromY + toY) / 2, { steps: 4 });
  await page.mouse.move(195, toY, { steps: 4 });
  await page.mouse.up();
}

test('a visitor can go from the landing page through all eleven slides to the finale', async ({ page }) => {
  await mockWrappedApi(page, typicalActiveUserFixture);
  await page.goto('/');

  await page.getByLabel(/github username/i).fill('atlas-coder');
  await page.getByRole('button', { name: /generate my wrapped/i }).click();
  await startStory(page);

  for (let step = 1; step < 11; step += 1) {
    await page.getByRole('button', { name: 'Next slide' }).click();
    await expect(page.getByText(`Slide ${step + 1} of 11`)).toBeAttached();
  }

  await expect(page.getByRole('button', { name: 'Next slide' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Restart story' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download card' })).toBeVisible();
});

test('direct navigation to a wrapped URL renders the story without visiting the landing page first', async ({ page }) => {
  await mockWrappedApi(page, typicalActiveUserFixture);
  await page.goto('/wrapped/atlas-coder');

  await expect(page.getByRole('button', { name: /tap to start/i })).toBeVisible();
  await expect(page.getByText('Slide 1 of 11')).toBeAttached();
});

test('keyboard-only navigation advances and retreats through the story', async ({ page }) => {
  await mockWrappedApi(page, typicalActiveUserFixture);
  await page.goto('/wrapped/atlas-coder');
  await expect(page.getByRole('button', { name: /tap to start/i })).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /tap to start/i })).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByText('Slide 2 of 11')).toBeAttached();

  await page.keyboard.press('ArrowUp');
  await expect(page.getByText('Slide 1 of 11')).toBeAttached();
});

test('the accessible summary lists every stat outside the animated flow', async ({ page }) => {
  await mockWrappedApi(page, typicalActiveUserFixture);
  await page.goto('/wrapped/atlas-coder');
  await startStory(page);

  await page.getByRole('button', { name: 'Review all stats' }).click();

  await expect(page.getByRole('heading', { level: 2, name: 'Totals' })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();

  await page.getByRole('button', { name: /back to the story/i }).click();
  await expect(page.getByText('Slide 1 of 11')).toBeAttached();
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

test('swiping up turns the page and swiping down turns it back', async ({ page }) => {
  await mockWrappedApi(page, typicalActiveUserFixture);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/wrapped/atlas-coder');
  await startStory(page);

  await swipe(page, 650, 250);
  await expect(page.getByText('Slide 2 of 11')).toBeAttached();

  await swipe(page, 250, 650);
  await expect(page.getByText('Slide 1 of 11')).toBeAttached();
});

test('a short drag springs back without turning the page', async ({ page }) => {
  await mockWrappedApi(page, typicalActiveUserFixture);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/wrapped/atlas-coder');
  await startStory(page);

  await page.mouse.move(195, 500);
  await page.mouse.down();
  await page.mouse.move(195, 470, { steps: 4 });
  await page.waitForTimeout(400);
  await page.mouse.move(195, 468, { steps: 2 });
  await page.mouse.up();

  await page.waitForTimeout(800);
  await expect(page.getByText('Slide 1 of 11')).toBeAttached();
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the story jumps between slides and shows final numbers at once', async ({ page }) => {
    await mockWrappedApi(page, sampleReport);
    await page.goto('/wrapped/ada-ships');
    await startStory(page);

    await page.keyboard.press('ArrowDown');
    await expect(page.getByText('Slide 2 of 11')).toBeAttached();
    await expect(page.locator('.plate--current .slide__headline-number [aria-hidden]')).toHaveText(
      sampleReport.totals.contributions.toLocaleString('en-US'),
    );
  });
});

test('every slide fits a 320px-wide screen without sideways scrolling', async ({ page }) => {
  await mockWrappedApi(page, sampleReport);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/wrapped/ada-ships');
  await startStory(page);

  for (let step = 1; step <= 11; step += 1) {
    await expect(page.getByText(`Slide ${step} of 11`)).toBeAttached();
    await page.waitForTimeout(700);
    const overflow = await page.evaluate(() => {
      const plate = document.querySelector('.plate--current')!;
      return [...plate.querySelectorAll<HTMLElement>('p, a, dt, dd, h2, h3, .dna__name, .finale__sheet')]
        .filter((element) => !element.closest('.visually-hidden') && !element.classList.contains('visually-hidden'))
        .map((element) => element.getBoundingClientRect())
        .filter((box) => box.width > 0 && (box.right > window.innerWidth + 1 || box.left < -1)).length;
    });
    expect(overflow, `slide ${step}`).toBe(0);
    if (step < 11) await page.keyboard.press('ArrowDown');
  }
});

test('controls and links on the story are at least 44px tall and wide', async ({ page }) => {
  await mockWrappedApi(page, sampleReport);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/wrapped/ada-ships');
  await startStory(page);

  for (let step = 1; step <= 11; step += 1) {
    await expect(page.getByText(`Slide ${step} of 11`)).toBeAttached();
    await page.waitForTimeout(700);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.story__top button, .story__bottom button, .plate--current a, .plate--current button')]
        .map((element) => element.getBoundingClientRect())
        .filter((box) => box.width > 0 && (box.width < 43.5 || box.height < 43.5)).length,
    );
    expect(small, `slide ${step}`).toBe(0);
    if (step < 11) await page.keyboard.press('ArrowDown');
  }
});

test('the landing page fits one screen and previews the story', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: /your 2026 in code, wrapped/i })).toBeVisible();
  await expect(page.locator('.story-preview .plate')).toBeVisible();
  const scroll = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - window.innerWidth,
    y: document.documentElement.scrollHeight - window.innerHeight,
  }));
  expect(scroll).toEqual({ x: 0, y: 0 });
});

test('a rate-limited request shows the wait and a retry', async ({ page }) => {
  await mockWrappedApi(page, publicApiErrorFixtures.requestRateLimited, 429);
  await page.goto('/wrapped/atlas-coder');

  await expect(page.getByRole('alert')).toContainText('Try again in about 30 seconds.');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});
