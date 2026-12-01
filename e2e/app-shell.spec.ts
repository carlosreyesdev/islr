import path from 'node:path';
import { expect, test } from '@playwright/test';
import { type StaticServerHandle, startStaticServer } from './helpers/static-server';

const DIST_DIR = path.resolve(process.cwd(), 'dist');

let rootServer: StaticServerHandle;
let subpathServer: StaticServerHandle;

test.beforeAll(async () => {
  rootServer = await startStaticServer(DIST_DIR, '/');
  subpathServer = await startStaticServer(DIST_DIR, '/islr/');
});

test.afterAll(async () => {
  await Promise.all([rootServer.close(), subpathServer.close()]);
});

test.describe('App shell — production static bundle', () => {
  for (const scenario of [
    { name: 'root (/)', getUrl: () => rootServer.url },
    { name: 'repository subpath (/islr/)', getUrl: () => subpathServer.url },
  ]) {
    test(`loads all assets and self-hosted fonts with zero 404s at ${scenario.name}`, async ({
      page,
    }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      const failedResponses: string[] = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (error) => {
        pageErrors.push(error.message);
      });
      page.on('response', (response) => {
        if (response.status() >= 400) {
          failedResponses.push(`${response.status()} ${response.url()}`);
        }
      });

      await page.goto(scenario.getUrl(), { waitUntil: 'networkidle' });

      await expect(page.getByText('Calculadora ISLR Venezuela')).toBeVisible();

      const loadedFontFamilies = await page.evaluate(async () => {
        await document.fonts.ready;
        return Array.from(document.fonts)
          .filter((font) => font.status === 'loaded')
          .map((font) => font.family.replace(/^["']|["']$/g, ''));
      });

      expect(loadedFontFamilies).toContain('Roboto');
      expect(loadedFontFamilies).toContain('Roboto Mono');
      expect(failedResponses).toEqual([]);
      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  }

  test('renders upgraded @carlosreyesdev/ui Shadow DOM components with zero horizontal overflow across viewports', async ({
    page,
  }) => {
    await page.goto(rootServer.url, { waitUntil: 'networkidle' });

    const shadowCheck = await page.evaluate(() => {
      const tags = ['cr-heading', 'cr-badge', 'cr-icon-button', 'cr-card', 'cr-alert'];
      return tags.map((tag) => {
        const el = document.querySelector(tag);
        return { tag, hasShadowRoot: Boolean(el?.shadowRoot) };
      });
    });

    for (const entry of shadowCheck) {
      expect(entry.hasShadowRoot, `Expected ${entry.tag} to have an attached ShadowRoot`).toBe(
        true,
      );
    }

    const viewports = [
      { width: 360, height: 800 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ];

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));

      expect(
        metrics.scrollWidth,
        `Horizontal overflow detected at ${viewport.width}x${viewport.height}`,
      ).toBeLessThanOrEqual(metrics.innerWidth);
    }
  });

  test('matches OS prefers-color-scheme on first visit (light and dark)', async ({ browser }) => {
    const lightContext = await browser.newContext({ colorScheme: 'light' });
    try {
      const page = await lightContext.newPage();
      await page.goto(rootServer.url, { waitUntil: 'networkidle' });

      const result = await page.evaluate(() => ({
        theme: document.documentElement.dataset.theme,
        backgroundColor: getComputedStyle(document.body).backgroundColor,
      }));

      expect(result.theme).toBe('light');
      expect(result.backgroundColor).toBe('rgb(255, 255, 255)');
    } finally {
      await lightContext.close();
    }

    const darkContext = await browser.newContext({ colorScheme: 'dark' });
    try {
      const page = await darkContext.newPage();
      await page.goto(rootServer.url, { waitUntil: 'networkidle' });

      const result = await page.evaluate(() => ({
        theme: document.documentElement.dataset.theme,
        backgroundColor: getComputedStyle(document.body).backgroundColor,
      }));

      expect(result.theme).toBe('dark');
      expect(result.backgroundColor).toBe('rgb(10, 10, 10)');
    } finally {
      await darkContext.close();
    }
  });

  test('persists user theme choice across reloads without FOUC', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'light' });
    try {
      const page = await context.newPage();
      await page.goto(rootServer.url, { waitUntil: 'networkidle' });

      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');

      // Switch to dark mode (opposite of OS preference) to strictly test anti-FOUC on reload.
      await page.getByRole('banner').locator('cr-icon-button').click();

      await expect
        .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
        .toBe('dark');
      expect(await page.evaluate(() => window.localStorage.getItem('islr:theme'))).toBe('dark');

      await page.addInitScript(() => {
        const observed: Array<string | undefined> = [];
        (window as unknown as { __themeHistory?: Array<string | undefined> }).__themeHistory =
          observed;

        const observer = new MutationObserver(() => {
          observed.push(document.documentElement.dataset.theme);
        });
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme'],
        });
      });

      await page.reload({ waitUntil: 'networkidle' });

      const reloadState = await page.evaluate(() => ({
        theme: document.documentElement.dataset.theme,
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        history:
          (window as unknown as { __themeHistory?: Array<string | undefined> }).__themeHistory ??
          [],
      }));

      expect(reloadState.theme).toBe('dark');
      expect(reloadState.backgroundColor).toBe('rgb(10, 10, 10)');
      expect(reloadState.history.every((value) => value === 'dark')).toBe(true);
    } finally {
      await context.close();
    }
  });

  test('keeps theme toggle functional when localStorage is blocked', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'dark' });
    try {
      const page = await context.newPage();
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];

      page.on('pageerror', (error) => pageErrors.push(error.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });

      await page.addInitScript(() => {
        const blocked = () => {
          throw new DOMException('Storage access denied', 'SecurityError');
        };
        Storage.prototype.getItem = blocked;
        Storage.prototype.setItem = blocked;
      });

      await page.goto(rootServer.url, { waitUntil: 'networkidle' });
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');

      await page.getByRole('banner').locator('cr-icon-button').click();

      await expect
        .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
        .toBe('light');

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('displays the Venezuelan Spanish Tarifa N° 1 and SENIAT reference disclaimer', async ({
    page,
  }) => {
    await page.goto(rootServer.url, { waitUntil: 'networkidle' });

    const footer = page.locator('footer');
    await expect(footer).toBeVisible();
    await expect(footer).toContainText('Aviso informativo y de referencia');
    await expect(footer).toContainText('Tarifa N° 1');
    await expect(footer).toContainText('SENIAT');
    await expect(footer).toContainText('referencial');
  });
});
