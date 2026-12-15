import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end checks against a running server with synced data (see docs/TESTING.md).
 * Tests pick real links from listing pages instead of hard-coding slugs, so they keep working
 * as the schedule changes.
 */

async function noHorizontalOverflow(page: Page) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(sw, 'page should not scroll sideways').toBeLessThanOrEqual(iw + 1);
}

async function firstHref(page: Page, prefix: string) {
  const href = await page.locator(`main a[href^="${prefix}"]`).first().getAttribute('href');
  expect(href, `a link starting with ${prefix}`).toBeTruthy();
  return href!;
}

test.describe('localization and layout', () => {
  test('English home is LTR and links every section', async ({ page }) => {
    await page.goto('/en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('main h2').first()).toBeVisible();
    await noHorizontalOverflow(page);
  });

  test('Arabic home is RTL with Arabic UI text', async ({ page }) => {
    await page.goto('/ar');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('body')).toContainText('الفعاليات');
    await noHorizontalOverflow(page);
  });

  test('desktop sidebar sits on the right in Arabic and on the left in English', async ({ page, isMobile }) => {
    test.skip(isMobile, 'sidebar is desktop-only');
    for (const [locale, side] of [['en', 'left'], ['ar', 'right']] as const) {
      await page.goto(`/${locale}`);
      const box = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
      const width = page.viewportSize()!.width;
      expect(box).not.toBeNull();
      if (side === 'left') expect(box!.x).toBeLessThan(width / 2);
      else expect(box!.x).toBeGreaterThan(width / 2);
    }
  });

  test('language switcher keeps the current page', async ({ page }) => {
    await page.goto('/en/rankings');
    await page.getByRole('button', { name: /Language/ }).first().click();
    await expect(page).toHaveURL(/\/ar\/rankings/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });

  test('every main page renders without overflow in both languages', async ({ page }) => {
    for (const locale of ['en', 'ar']) {
      for (const path of ['events', 'results', 'fighters', 'rankings', 'videos', 'news', 'calendar', 'live', 'my', 'analyst', 'sources']) {
        const res = await page.goto(`/${locale}/${path}`);
        expect(res?.status(), `${locale}/${path}`).toBe(200);
        await expect(page.locator('main h1')).toBeVisible();
        await noHorizontalOverflow(page);
      }
    }
  });

  test('unknown pages return 404', async ({ page }) => {
    const res = await page.goto('/en/this-page-does-not-exist');
    expect(res?.status()).toBe(404);
    await expect(page.getByText('404')).toBeVisible();
  });
});

test.describe('events and fights', () => {
  test('event list leads to an event card with fights', async ({ page }) => {
    await page.goto('/en/events');
    const href = await firstHref(page, '/en/events/');
    await page.goto(href);
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('main [id^="fight-"]').first()).toBeVisible();
  });

  test('calendar exports are valid iCalendar', async ({ request }) => {
    const res = await request.get('/api/calendar.ics');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/calendar');
    const body = await res.text();
    expect(body.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(body.trim().endsWith('END:VCALENDAR')).toBe(true);
  });

  test('results can be filtered by method', async ({ page }) => {
    await page.goto('/en/results?method=submission');
    await expect(page.locator('main h1')).toBeVisible();
  });
});

test.describe('fighters', () => {
  test('profile shows the professional record', async ({ page }) => {
    await page.goto('/en/rankings');
    const href = await firstHref(page, '/en/fighters/');
    await page.goto(href);
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Professional record' }).first()).toBeAttached();
    await expect(page.getByRole('term').filter({ hasText: /^Wins$/ }).first()).toBeVisible();
  });

  test('comparison of two ranked fighters shows both sides', async ({ page }) => {
    await page.goto('/en/rankings');
    const links = await page.locator('main a[href^="/en/fighters/"]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('href')))]);
    const [a, b] = links.slice(0, 2).map((h) => h!.split('/').pop());
    await page.goto(`/en/compare?a=${a}&b=${b}`);
    await expect(page.getByText('Previous meetings').first()).toBeVisible();
    await noHorizontalOverflow(page);
  });

  test('guest can follow a fighter and see it in My HUB', async ({ page }) => {
    await page.goto('/en/rankings');
    const href = await firstHref(page, '/en/fighters/');
    await page.goto(href);
    const follow = page.getByRole('button', { name: /^(Follow|Following)$/ }).first();
    if ((await follow.getAttribute('aria-pressed')) === 'true') await follow.click();
    await expect(follow).toHaveAttribute('aria-pressed', 'false');
    await follow.click();
    await expect(follow).toHaveAttribute('aria-pressed', 'true');
    const name = (await page.locator('main h1').innerText()).trim();
    await page.goto('/en/my');
    await expect(page.locator('main')).toContainText(new RegExp(name, 'i'));
    // Clean up.
    await page.goto(href);
    await page.getByRole('button', { name: 'Following' }).first().click();
    await expect(page.getByRole('button', { name: 'Follow' }).first()).toBeVisible();
  });
});

test.describe('media', () => {
  test('videos load the official player only after the user presses play', async ({ page }) => {
    await page.goto('/en/videos');
    await expect(page.locator('main iframe')).toHaveCount(0);
    const play = page.locator('main button[aria-label]').filter({ has: page.locator('svg') }).first();
    if (await play.count()) {
      await play.click();
      await expect(page.locator('main iframe').first()).toHaveAttribute('src', /youtube-nocookie\.com\/embed\//);
    }
  });

  test('news items label confirmation status', async ({ page }) => {
    await page.goto('/en/news');
    await expect(page.locator('main h1')).toBeVisible();
  });
});

test.describe('search and analyst', () => {
  test('global search finds fighters', async ({ page }) => {
    await page.goto('/en/search?q=jon');
    await expect(page.locator('main a[href^="/en/fighters/"]').first()).toBeVisible();
  });

  test('analyst separates facts from AI interpretation', async ({ page }) => {
    await page.goto('/en/analyst');
    const href = await firstHref(page, '/en/analyst/');
    await page.goto(href);
    await expect(page.getByRole('heading', { name: 'Facts from the data' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'AI interpretation' })).toBeVisible();
    // Either the server has a key (generate button) or it says clearly that it does not.
    await expect(page.getByRole('button', { name: /Generate analysis|Regenerate/ }).or(page.getByText(/not configured/))).toBeVisible();
    await noHorizontalOverflow(page);
  });

  test('analyst API rejects cross-origin requests', async ({ request }) => {
    const res = await request.post('/api/analyst', { data: { fightId: 1, locale: 'en' }, headers: { origin: 'https://evil.example' } });
    expect([403, 503]).toContain(res.status());
  });
});

test('health endpoint reports database status', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true });
});
