import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { type StaticServerHandle, startStaticServer } from './helpers/static-server';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BCV_TODAY_URL = 'https://bcv.today/api/v1/history.json';
const DOLARAPI_URL = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial';

const MOCK_BCV_RATES = [
  { date: '2026-01-15', effective_date: '2026-01-15', USD: 60.0 },
  { date: '2026-03-13', effective_date: '2026-03-13', USD: 64.5 },
  { date: '2026-03-17', effective_date: '2026-03-17', USD: 66.0 },
];

async function mockBcvRates(page: Page) {
  await page.unroute(BCV_TODAY_URL).catch(() => {});
  await page.unroute(DOLARAPI_URL).catch(() => {});

  await page.route(BCV_TODAY_URL, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_BCV_RATES),
    });
  });

  await page.route(DOLARAPI_URL, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        MOCK_BCV_RATES.map((item) => ({ fecha: item.date, promedio: item.USD })),
      ),
    });
  });
}

async function runWcagAaAudit(page: Page, contextLabel: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  const summary = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.map((n) => ({
      target: n.target,
      failureSummary: n.failureSummary,
    })),
  }));

  expect(summary, `WCAG 2.1 AA violations in ${contextLabel}`).toEqual([]);
}

let rootServer: StaticServerHandle;
let subpathServer: StaticServerHandle;

test.beforeAll(async () => {
  rootServer = await startStaticServer(DIST_DIR, '/');
  subpathServer = await startStaticServer(DIST_DIR, '/islr/');
});

test.afterAll(async () => {
  await Promise.all([rootServer.close(), subpathServer.close()]);
});

test.describe('US-009: Mobile ergonomics, WCAG AA accessibility, metadata, and offline resilience', () => {
  test('AC1: compact sticky mobile summary updates live, verifies inputmode & touch targets, and jumps to breakdown at 375x667 & 360x800', async ({
    page,
  }) => {
    await mockBcvRates(page);

    for (const viewport of [
      { width: 375, height: 667 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto(rootServer.url, { waitUntil: 'networkidle' });

      const mobileBar = page.getByTestId('mobile-sticky-summary-bar');
      await expect(mobileBar).toBeVisible();
      await expect(mobileBar).toContainText('Sin impuesto a pagar');

      // Enter income and verify immediate reactive update in mobile sticky bar
      const lumpSumInput = page.locator('input[name="lumpSumAmount"]');
      await lumpSumInput.fill('119.282,00');
      await expect(mobileBar).toContainText('Impuesto a pagar');
      await expect(mobileBar).toContainText('Bs. 6.665,00');
      await expect(page.getByTestId('mobile-summary-regime')).toContainText(/Único/i);

      // Scroll down to deductions and enter itemized deduction exceeding single deduction
      const educationInput = page.locator('input[name="education-amount"]');
      await educationInput.scrollIntoViewIfNeeded();
      await educationInput.fill('54.782,00');

      await expect(mobileBar).toBeVisible();
      await expect(mobileBar).toContainText('Bs. 4.085,00');
      await expect(page.getByTestId('mobile-summary-regime')).toContainText(/Detallado/i);

      // Zero horizontal overflow
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);

      // Verify inner Shadow DOM <input inputmode> on all numeric <cr-input> elements
      const inputModeCheck = await page.evaluate(() => {
        const expectedDecimalNames = [
          'globalReferenceRate',
          'lumpSumAmount',
          'education-amount',
          'hcmInsurance-amount',
          'medicalServices-amount',
          'withholdings-amount',
          'advances-amount',
          'priorCredits-amount',
        ];
        const allInputs = Array.from(
          document.querySelectorAll<HTMLElement & { name?: string }>('cr-input'),
        );
        const results: Array<{ name: string; inputMode: string | null }> = [];
        for (const name of expectedDecimalNames) {
          const host = allInputs.find((el) => el.name === name);
          const inner = host?.shadowRoot?.querySelector('input');
          results.push({ name, inputMode: inner?.getAttribute('inputmode') ?? null });
        }
        const depHost = allInputs.find((el) => el.name === 'dependentCount');
        const depInner = depHost?.shadowRoot?.querySelector('input');
        results.push({
          name: 'dependentCount',
          inputMode: depInner?.getAttribute('inputmode') ?? null,
        });
        return results;
      });

      for (const item of inputModeCheck) {
        if (item.name === 'dependentCount') {
          expect(item.inputMode, `${item.name} inputmode`).toBe('numeric');
        } else {
          expect(item.inputMode, `${item.name} inputmode`).toBe('decimal');
        }
      }

      // Verify comfortable mobile touch targets (>= 44px on mobile controls and TaxTermHelp hit area)
      const touchMetrics = await page.evaluate(() => {
        const btnBase = document
          .querySelector('[data-testid="mobile-summary-breakdown-btn"]')
          ?.shadowRoot?.querySelector('[part="base"]');
        const iconBase = document
          .querySelector('header cr-icon-button')
          ?.shadowRoot?.querySelector('[part="base"]');
        const helpTrigger = document.querySelector('button[data-help-term]');
        const helpAfter = helpTrigger ? getComputedStyle(helpTrigger, '::after') : null;
        return {
          btnHeight: btnBase ? btnBase.getBoundingClientRect().height : 0,
          iconWidth: iconBase ? iconBase.getBoundingClientRect().width : 0,
          iconHeight: iconBase ? iconBase.getBoundingClientRect().height : 0,
          helpVisualWidth: helpTrigger ? helpTrigger.getBoundingClientRect().width : 0,
          helpAfterInset: helpAfter?.inset ?? '',
        };
      });

      expect(touchMetrics.btnHeight).toBeGreaterThanOrEqual(44);
      expect(touchMetrics.iconWidth).toBeGreaterThanOrEqual(44);
      expect(touchMetrics.iconHeight).toBeGreaterThanOrEqual(44);
      expect(touchMetrics.helpVisualWidth).toBeGreaterThanOrEqual(24);
      expect(touchMetrics.helpAfterInset).toContain('-10px');

      // Click "Ver desglose" -> navigates cleanly to #desglose-calculo and focuses it
      await page.getByTestId('mobile-summary-breakdown-btn').click();
      await expect(page.locator('#desglose-calculo')).toBeInViewport();
      await expect
        .poll(() => page.evaluate(() => document.activeElement?.id ?? ''))
        .toBe('desglose-calculo');

      // Scroll to bottom -> footer content is not obscured by sticky bar
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const footerClearance = await page.evaluate(() => {
        const footerMeta = document.querySelector('footer');
        const bar = document.querySelector('[data-testid="mobile-sticky-summary-bar"]');
        if (!footerMeta) return { ok: false };
        const footerRect = footerMeta.getBoundingClientRect();
        const barRect = bar ? bar.getBoundingClientRect() : null;
        const paddingBottom = Number.parseFloat(getComputedStyle(footerMeta).paddingBottom || '0');
        return {
          ok:
            paddingBottom >= 70 &&
            (!barRect || footerRect.bottom - paddingBottom <= barRect.top + 4),
          paddingBottom,
        };
      });
      expect(footerClearance.ok).toBe(true);

      // Clear local draft before next viewport run
      await page.evaluate(() => window.localStorage.clear());
    }
  });

  test('AC2: 100% keyboard-only navigation across skip link, controls, popovers, drawers, and dialogs with focus restoration and zero focus traps', async ({
    page,
  }) => {
    await mockBcvRates(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(rootServer.url, { waitUntil: 'networkidle' });

    // 1. First Tab hits skip link, Enter jumps focus to #main-content
    await page.keyboard.press('Tab');
    const skipFocused = await page.evaluate(() =>
      document.activeElement?.classList.contains('skip-link'),
    );
    expect(skipFocused).toBe(true);

    // Activate skip link and verify focus lands on #main-content
    await page.keyboard.press('Enter');
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.id ?? ''))
      .toBe('main-content');

    // 2. Keyboard toggle theme via Enter
    const themeToggle = page.locator('header cr-icon-button').first();
    await themeToggle.focus();
    const initialTheme = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.keyboard.press('Enter');
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .not.toBe(initialTheme);

    // 3. Keyboard open & Escape close FiscalParametersDrawer with focus restoration
    const configBtn = page.getByRole('button', { name: 'Configurar parámetros' });
    await configBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('input[name="utValueBs"]')).toBeVisible();

    // Tab inside drawer and close with Escape
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await expect(page.locator('input[name="utValueBs"]')).not.toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const active = document.activeElement;
          return active?.textContent?.trim() ?? '';
        }),
      )
      .toBe('Configurar parámetros');

    // 4. Keyboard open & Escape close SimulationHistoryDrawer with focus restoration
    const historyBtn = page.getByRole('button', { name: /Historial/ });
    await historyBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('simulation-history-drawer')).toHaveAttribute('open', '');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('simulation-history-drawer')).not.toHaveAttribute('open', '');
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.textContent?.trim() ?? ''))
      .toMatch(/Historial/);

    // 5. Keyboard open & Escape close ShareSimulationDialog with focus restoration
    const shareBtn = page.getByRole('button', { name: 'Compartir enlace' });
    await shareBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('share-simulation-dialog')).toHaveAttribute('open', '');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('share-simulation-dialog')).not.toHaveAttribute('open', '');
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.textContent?.trim() ?? ''))
      .toBe('Compartir enlace');

    // 6. Keyboard open & Escape close TaxTermHelp popover with focus restoration
    const helpBtn = page.locator('button[data-help-term="desgravamen"]').first();
    await helpBtn.focus();
    await page.keyboard.press('Space');
    await expect(helpBtn).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(helpBtn).toHaveAttribute('aria-expanded', 'false');
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-help-term') ?? ''))
      .toBe('desgravamen');

    // 7. Keyboard operate Art. 77 switch with Space
    const art77Switch = page.getByRole('switch', { name: /ingresos brutos/i });
    await art77Switch.focus();
    await page.keyboard.press('Space');
    await expect(page.locator('input[name="grossIncomeOverride-amount"]')).toBeVisible();

    // 8. Verify Tab/Shift+Tab traverse freely without getting stuck on a single element
    const visited = new Set<string>();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const sig = await page.evaluate(() => {
        const el = document.activeElement;
        return el
          ? `${el.tagName}:${el.getAttribute('name') ?? el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 20) ?? ''}`
          : 'none';
      });
      visited.add(sig);
    }
    expect(visited.size).toBeGreaterThanOrEqual(6);
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`AC3 (${theme} theme): zero WCAG 2.1 AA violations across empty, mobile, populated, error, and overlay states`, async ({
      browser,
    }) => {
      const context = await browser.newContext({ colorScheme: theme });
      try {
        const page = await context.newPage();
        await mockBcvRates(page);

        // 1. Default empty state — desktop
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto(rootServer.url, { waitUntil: 'networkidle' });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
          .toBe(theme);
        await runWcagAaAudit(page, `${theme} desktop empty`);

        // 2. Default empty state — mobile 360x800 (with sticky summary bar)
        await page.setViewportSize({ width: 360, height: 800 });
        await expect(page.getByTestId('mobile-sticky-summary-bar')).toBeVisible();
        await runWcagAaAudit(page, `${theme} mobile 360x800 empty`);

        // 3. Populated state — desktop (itemized deductions, tax payable, savings callout, Art. 77 warning, tables)
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.locator('input[name="lumpSumAmount"]').fill('200.000,00');
        await page.locator('input[name="education-amount"]').fill('60.000,00');
        await page
          .getByTestId('housing-deduction-block')
          .locator('cr-radio[value="mortgage"]')
          .click();
        await page.locator('input[name="mortgage-amount"]').fill('55.000,00');
        await page.locator('input[name="dependentCount"]').fill('2');
        await page.locator('input[name="withholdings-amount"]').fill('1.000,00');
        await expect(page.getByTestId('summary-savings-callout')).toBeVisible();
        await runWcagAaAudit(page, `${theme} desktop populated`);

        // 4. Open TaxTermHelp popover
        const helpBtn = page.locator('button[data-help-term="desgravamen"]').first();
        await helpBtn.click();
        await expect(helpBtn).toHaveAttribute('aria-expanded', 'true');
        await runWcagAaAudit(page, `${theme} popover open`);
        await page.keyboard.press('Escape');

        // 5. Validation error state (invalid input + FiscalParametersDrawer error)
        await page.locator('input[name="dependentCount"]').fill('-3');
        await page.getByRole('button', { name: 'Configurar parámetros' }).click();
        await page.locator('input[name="utValueBs"]').fill('0');
        await expect(page.getByText('Revisa los campos marcados')).toBeVisible();
        await runWcagAaAudit(page, `${theme} fiscal drawer + validation errors`);
        await page.keyboard.press('Escape');

        // 6. Open SimulationHistoryDrawer
        await page.getByRole('button', { name: /Historial/ }).click();
        await expect(page.getByTestId('simulation-history-drawer')).toHaveAttribute('open', '');
        await runWcagAaAudit(page, `${theme} history drawer open`);
        await page.keyboard.press('Escape');

        // 7. Open ShareSimulationDialog
        await page.getByRole('button', { name: 'Compartir enlace' }).click();
        await expect(page.getByTestId('share-simulation-dialog')).toHaveAttribute('open', '');
        await runWcagAaAudit(page, `${theme} share dialog open`);
        await page.keyboard.press('Escape');
      } finally {
        await context.close();
      }
    });
  }

  test('AC4: full offline workflow after initial load with zero console errors, zero page errors, and zero blocking overlays', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    try {
      const page = await context.newPage();
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (error) => {
        pageErrors.push(error.message);
      });

      await mockBcvRates(page);
      await page.goto(rootServer.url, { waitUntil: 'networkidle' });
      await expect(page.getByText(/BCV oficial/i)).toBeVisible();

      // Switch browser context offline and block external BCV hosts
      await page.unroute(BCV_TODAY_URL).catch(() => {});
      await page.unroute(DOLARAPI_URL).catch(() => {});
      await page.route('https://bcv.today/**', (route) => route.abort('internetdisconnected'));
      await page.route('https://ve.dolarapi.com/**', (route) =>
        route.abort('internetdisconnected'),
      );
      await context.setOffline(true);

      // Verify non-blocking offline status indicators appear
      await expect(page.getByTestId('offline-status-badge')).toBeVisible();
      await expect(page.getByTestId('offline-status-badge')).toContainText('Sin conexión');
      const refreshBtn = page.getByRole('button', {
        name: 'Sin conexión — actualización BCV no disponible',
      });
      await expect(refreshBtn).toBeVisible();
      await expect(refreshBtn).toBeDisabled();

      // Enter Bs + USD values using cached / manual rate while offline
      const incomeSection = page.locator('section[aria-labelledby="income-section-heading"]');
      await incomeSection.getByRole('radio', { name: /Detallado/i }).click();

      const firstRow = incomeSection.locator('article').first();
      await firstRow.getByRole('radio', { name: 'USD' }).click();
      await incomeSection.locator('input[name="entry-0-date"]').fill('2026-03-17');
      await incomeSection.locator('input[name="entry-0-amount"]').fill('2000');

      await incomeSection.getByRole('button', { name: 'Agregar ingreso' }).click();
      const secondRow = incomeSection.locator('article').nth(1);
      await secondRow.getByRole('radio', { name: 'Bs' }).click();
      await incomeSection.locator('input[name="entry-1-amount"]').fill('50.000,00');

      // 2000 * 66.0 + 50,000 = 182,000.00 Bs
      await expect(incomeSection).toContainText('Bs. 182.000,00');

      // Enter itemized deduction & verify reactive comparison
      await page.locator('input[name="education-amount"]').fill('55.000,00');
      await expect(page.getByTestId('deduction-comparison')).toContainText(
        'Recomendado: Desgravamen detallado',
      );

      // Save simulation to local history and reload it while offline
      await page.getByRole('button', { name: 'Guardar simulación' }).click();
      const saveDialog = page.getByTestId('save-simulation-dialog');
      await saveDialog.locator('input[name="simulationName"]').fill('Offline 2026');
      await saveDialog.getByRole('button', { name: 'Guardar', exact: true }).click();
      await expect(page.getByTestId('active-simulation-badge')).toHaveText('Offline 2026');

      await page.getByRole('button', { name: /Historial \(1\)/ }).click();
      await expect(page.getByTestId('simulation-history-drawer')).toContainText('Offline 2026');
      await page.keyboard.press('Escape');

      // Copy formatted summary while offline
      await page.getByRole('button', { name: 'Copiar resumen' }).click();
      await expect(page.getByTestId('simulation-feedback-notice')).toContainText(
        'Resumen copiado al portapapeles.',
      );

      // Print media emulation renders clean report while offline
      await page.emulateMedia({ media: 'print' });
      await expect(page.getByTestId('printable-tax-report')).toBeVisible();
      await page.emulateMedia({ media: 'screen' });

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('AC5: document metadata, favicon, and valid Open Graph tags & 1200x630 og-image.png resolve on / and /islr/', async ({
    page,
  }) => {
    for (const scenario of [
      { name: 'root (/)', url: rootServer.url },
      { name: 'subpath (/islr/)', url: subpathServer.url },
    ]) {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (error) => {
        pageErrors.push(error.message);
      });

      await mockBcvRates(page);
      await page.goto(scenario.url, { waitUntil: 'networkidle' });

      const meta = await page.evaluate(() => {
        const getMeta = (selector: string) =>
          document.querySelector(selector)?.getAttribute('content') ?? null;
        return {
          lang: document.documentElement.getAttribute('lang'),
          title: document.title,
          description: getMeta('meta[name="description"]'),
          faviconHref: document.querySelector('link[rel="icon"]')?.getAttribute('href') ?? null,
          ogType: getMeta('meta[property="og:type"]'),
          ogLocale: getMeta('meta[property="og:locale"]'),
          ogTitle: getMeta('meta[property="og:title"]'),
          ogDescription: getMeta('meta[property="og:description"]'),
          ogImage: getMeta('meta[property="og:image"]'),
          ogImageAlt: getMeta('meta[property="og:image:alt"]'),
          twitterCard: getMeta('meta[name="twitter:card"]'),
        };
      });

      expect(meta.lang, scenario.name).toBe('es-VE');
      expect(meta.title, scenario.name).toContain('Calculadora ISLR Venezuela');
      expect(meta.description, scenario.name).toBeTruthy();
      expect(meta.faviconHref, scenario.name).toBe('./favicon.svg');
      expect(meta.ogType, scenario.name).toBe('website');
      expect(meta.ogLocale, scenario.name).toBe('es_VE');
      expect(meta.ogTitle, scenario.name).toBeTruthy();
      expect(meta.ogDescription, scenario.name).toBeTruthy();
      expect(meta.ogImage, scenario.name).toBe('./og-image.png');
      expect(meta.ogImageAlt, scenario.name).toBeTruthy();
      expect(meta.twitterCard, scenario.name).toBe('summary_large_image');

      // Verify favicon.svg & og-image.png resolve with HTTP 200 and og-image.png is 1200x630 PNG
      const faviconResp = await page.request.get(new URL('./favicon.svg', scenario.url).toString());
      expect(faviconResp.status(), `${scenario.name} favicon.svg`).toBe(200);

      const ogResp = await page.request.get(new URL('./og-image.png', scenario.url).toString());
      expect(ogResp.status(), `${scenario.name} og-image.png`).toBe(200);
      const pngBytes = await ogResp.body();
      // PNG signature + IHDR width/height at offsets 16..23
      expect(pngBytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(
        true,
      );
      expect(pngBytes.readUInt32BE(16)).toBe(1200);
      expect(pngBytes.readUInt32BE(20)).toBe(630);

      expect(consoleErrors, `${scenario.name} console errors`).toEqual([]);
      expect(pageErrors, `${scenario.name} page errors`).toEqual([]);
    }
  });
});
