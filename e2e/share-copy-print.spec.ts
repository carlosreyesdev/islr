import path from 'node:path';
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

async function mockBcvOffline(page: Page) {
  await page.unroute(BCV_TODAY_URL).catch(() => {});
  await page.unroute(DOLARAPI_URL).catch(() => {});

  await page.route(BCV_TODAY_URL, async (route) => {
    await route.abort('internetdisconnected');
  });
  await page.route(DOLARAPI_URL, async (route) => {
    await route.abort('internetdisconnected');
  });
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

async function readResultCardMetrics(page: Page): Promise<string> {
  const card = page.getByRole('complementary', { name: 'Resumen del cálculo de ISLR' });
  return normalizeWhitespace((await card.textContent()) ?? '');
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

test.describe('US-008: Share simulation via URL, copy summary, and print/export PDF', () => {
  test('AC1: generates compact shareable link and reconstructs exact simulation offline across root (/) and subpath (/islr/)', async ({
    browser,
    page,
  }) => {
    await mockBcvRates(page);
    await page.goto(rootServer.url, { waitUntil: 'networkidle' });

    // Customize UT to 50 Bs
    await page.getByRole('button', { name: 'Configurar parámetros' }).click();
    await page.locator('input[name="utValueBs"]').fill('50');
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.locator('input[name="utValueBs"]')).not.toBeVisible();

    // Switch to itemized income mode with 2 entries (USD + Bs)
    const incomeSection = page.locator('section[aria-labelledby="income-section-heading"]');
    await incomeSection.getByRole('radio', { name: /Detallado/i }).click();

    const firstRow = incomeSection.locator('article').first();
    await firstRow.getByRole('radio', { name: 'USD' }).click();
    await incomeSection.locator('input[name="entry-0-description"]').fill('Honorarios USD');
    await incomeSection.locator('input[name="entry-0-date"]').fill('2026-03-13');
    await incomeSection.locator('input[name="entry-0-amount"]').fill('2500');

    await incomeSection.getByRole('button', { name: 'Agregar ingreso' }).click();
    await incomeSection.locator('input[name="entry-1-description"]').fill('Bono en bolívares');
    await incomeSection.locator('input[name="entry-1-date"]').fill('2026-01-15');
    const secondRow = incomeSection.locator('article').nth(1);
    await secondRow.getByRole('radio', { name: 'Bs' }).click();
    await incomeSection.locator('input[name="entry-1-amount"]').fill('45.000,00');

    // Add itemized deductions, 2 dependents, and withholdings
    await page.locator('input[name="education-amount"]').fill('35.000,00');
    await page.getByTestId('housing-deduction-block').locator('cr-radio[value="mortgage"]').click();
    await page.locator('input[name="mortgage-amount"]').fill('30.000,00');
    await page.locator('input[name="dependentCount"]').fill('2');
    await page.locator('input[name="withholdings-amount"]').fill('2.500,00');

    // Verify expected consolidated income (2500 * 64.50 + 45000 = 206.250,00 Bs)
    await expect(incomeSection).toContainText('Bs. 206.250,00');
    const expectedResultText = await readResultCardMetrics(page);
    expect(expectedResultText).toContain('Bs. 206.250,00');

    // Open Share dialog and extract generated share URL
    await page.getByRole('button', { name: 'Compartir enlace' }).click();
    const shareDialog = page.getByTestId('share-simulation-dialog');
    await expect(shareDialog).toBeVisible();

    const sharedUrl = await shareDialog
      .getByTestId('share-url-textarea')
      .evaluate((el) => (el as HTMLElement & { value?: string }).value ?? '');
    expect(sharedUrl).toContain('#s=1.');
    const hashFragment = sharedUrl.slice(sharedUrl.indexOf('#s='));

    // Open in fresh offline browser contexts at both / and /islr/
    for (const targetBase of [rootServer.url, subpathServer.url]) {
      const freshContext = await browser.newContext();
      try {
        const freshPage = await freshContext.newPage();
        await mockBcvOffline(freshPage);
        await freshPage.goto(`${targetBase}${hashFragment}`, { waitUntil: 'networkidle' });

        await expect(freshPage.getByTestId('shared-simulation-banner')).toBeVisible();
        await expect(
          freshPage.locator('section[aria-label="Resumen de parámetros fiscales"]'),
        ).toContainText('Bs. 50,00');
        await expect(freshPage.locator('input[name="dependentCount"]')).toHaveValue('2');
        await expect(freshPage.locator('input[name="withholdings-amount"]')).toHaveValue(
          '2.500,00',
        );
        expect(await readResultCardMetrics(freshPage)).toBe(expectedResultText);
      } finally {
        await freshContext.close();
      }
    }
  });

  test('protects prior local draft and history during shared preview and supports all banner actions', async ({
    browser,
    page,
  }) => {
    await mockBcvRates(page);
    await page.goto(rootServer.url, { waitUntil: 'networkidle' });

    // Create and save a personal simulation (Bs. 80.000,00)
    await page.locator('input[name="lumpSumAmount"]').fill('80.000,00');
    await expect(page.getByTestId('autosave-status')).toContainText(
      'Borrador guardado automáticamente',
    );
    await page.getByRole('button', { name: 'Guardar simulación' }).click();
    const saveDialog = page.getByTestId('save-simulation-dialog');
    await saveDialog.locator('input[name="simulationName"]').fill('Mi Declaración Local');
    await saveDialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByTestId('active-simulation-badge')).toHaveText('Mi Declaración Local');
    await expect(page.getByTestId('autosave-status')).toContainText(
      'Borrador guardado automáticamente',
    );

    const localDraftBefore = await page.evaluate(() =>
      window.localStorage.getItem('islr:draft-v1'),
    );
    expect(localDraftBefore).toContain('80.000,00');

    // Generate a share URL for a different simulation (Bs. 150.000,00) in an isolated sender browser context
    const senderContext = await browser.newContext();
    let hashFragment = '';
    try {
      const senderPage = await senderContext.newPage();
      await mockBcvRates(senderPage);
      await senderPage.goto(rootServer.url, { waitUntil: 'networkidle' });
      await senderPage.locator('input[name="lumpSumAmount"]').fill('150.000,00');
      await senderPage.getByRole('button', { name: 'Compartir enlace' }).click();
      const sharedUrl = await senderPage
        .getByTestId('share-url-textarea')
        .evaluate((el) => (el as HTMLElement & { value?: string }).value ?? '');
      hashFragment = sharedUrl.slice(sharedUrl.indexOf('#s='));
    } finally {
      await senderContext.close();
    }

    // Open shared URL in recipient tab -> banner appears, local draft untouched
    await page.goto(`${rootServer.url}${hashFragment}`, { waitUntil: 'networkidle' });
    const banner = page.getByTestId('shared-simulation-banner');
    await expect(banner).toBeVisible();
    await expect(page.locator('input[name="lumpSumAmount"]')).toHaveValue('150.000,00');
    await expect(page.getByTestId('autosave-status')).toContainText('Borrador local protegido');

    // Edit while in shared preview -> local draft still untouched
    await page.locator('input[name="lumpSumAmount"]').fill('175.000,00');
    await page.waitForTimeout(450);
    const localDraftDuringPreview = await page.evaluate(() =>
      window.localStorage.getItem('islr:draft-v1'),
    );
    expect(localDraftDuringPreview).toBe(localDraftBefore);

    // Action 1: "Volver a mi borrador" restores 80.000,00 and clears #s=
    await banner.getByRole('button', { name: 'Volver a mi borrador' }).click();
    await expect(banner).not.toBeVisible();
    await expect(page.locator('input[name="lumpSumAmount"]')).toHaveValue('80.000,00');
    expect(await page.evaluate(() => window.location.hash)).toBe('');

    // Action 2: Re-open shared URL and click "Guardar en mi historial"
    await page.goto(`${rootServer.url}${hashFragment}`, { waitUntil: 'networkidle' });
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Guardar en mi historial' }).click();
    const saveSharedDialog = page.getByTestId('save-simulation-dialog');
    await saveSharedDialog.locator('input[name="simulationName"]').fill('Compartida Guardada');
    await saveSharedDialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(banner).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Historial (2)' })).toBeVisible();
    expect(await page.evaluate(() => window.location.hash)).toBe('');

    // Action 3: Re-open shared URL and click "Usar como mi borrador"
    await page.goto(`${rootServer.url}${hashFragment}`, { waitUntil: 'networkidle' });
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Usar como mi borrador' }).click();
    await expect(banner).not.toBeVisible();
    await expect(page.getByTestId('autosave-status')).toContainText(
      'Borrador guardado automáticamente',
    );
    expect(await page.evaluate(() => window.location.hash)).toBe('');
    const adoptedDraft = await page.evaluate(() => window.localStorage.getItem('islr:draft-v1'));
    expect(adoptedDraft).toContain('150.000,00');
  });

  test('AC2: handles malformed, unsupported-version, and truncated #s= URLs without errors', async ({
    page,
  }) => {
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

    for (const badHash of ['#s=1.corrupted!!!', '#s=99.abcdef', '#s=1.eJxL']) {
      await page.goto(`${rootServer.url}${badHash}`, { waitUntil: 'networkidle' });
      await expect(page.getByTestId('share-error-notice')).toBeVisible();
      await expect(page.getByTestId('shared-simulation-banner')).not.toBeVisible();
      expect(await page.evaluate(() => window.location.hash)).toBe('');
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('AC3: copies formatted summary in one click and opens ManualCopyDialog when clipboard permission is denied', async ({
    context,
    page,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await mockBcvRates(page);
    await page.goto(rootServer.url, { waitUntil: 'networkidle' });

    await page.locator('input[name="lumpSumAmount"]').fill('119.282,00');
    await page.getByRole('button', { name: 'Copiar resumen' }).click();

    await expect(page.getByTestId('simulation-feedback-notice')).toContainText(
      'Resumen copiado al portapapeles.',
    );

    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toContain('RESUMEN DE CÁLCULO ISLR — VENEZUELA (TARIFA N° 1)');
    expect(clipboardText).toContain('Bs. 119.282,00');
    expect(clipboardText).toContain('IMPUESTO A PAGAR: Bs. 6.665,00');
    expect(clipboardText).toContain('SENIAT');

    // Simulate permission denied -> ManualCopyDialog opens with full selectable summary
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')),
        },
      });
    });

    await page.getByRole('button', { name: 'Copiar resumen' }).click();
    const manualDialog = page.getByTestId('manual-copy-dialog');
    await expect(manualDialog).toBeVisible();

    const fallbackText = await manualDialog
      .getByTestId('manual-copy-textarea')
      .evaluate((el) => (el as HTMLElement & { value?: string }).value ?? '');
    expect(fallbackText).toContain('RESUMEN DE CÁLCULO ISLR — VENEZUELA (TARIFA N° 1)');
    expect(fallbackText).toContain('Bs. 6.665,00');
  });

  test('AC4: renders high-contrast light print report from dark theme, hides interactive chrome, and invokes window.print()', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await mockBcvRates(page);
    await page.goto(rootServer.url, { waitUntil: 'networkidle' });

    // Confirm dark theme on screen
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
    await page.locator('input[name="lumpSumAmount"]').fill('119.282,00');

    // Verify clicking Imprimir / PDF invokes window.print()
    await page.evaluate(() => {
      (window as Window & { __printCount?: number }).__printCount = 0;
      window.print = () => {
        (window as Window & { __printCount?: number }).__printCount =
          ((window as Window & { __printCount?: number }).__printCount ?? 0) + 1;
      };
    });
    await page.getByRole('button', { name: 'Imprimir / PDF' }).click();
    expect(
      await page.evaluate(() => (window as Window & { __printCount?: number }).__printCount),
    ).toBe(1);

    // On screen, printable report is hidden
    await expect(page.getByTestId('printable-tax-report')).not.toBeVisible();

    // Emulate print media -> interactive chrome hidden, printable report visible on white canvas
    await page.emulateMedia({ media: 'print' });

    await expect(page.locator('header')).not.toBeVisible();
    await expect(page.locator('footer')).not.toBeVisible();
    await expect(page.getByTestId('simulation-toolbar')).not.toBeVisible();

    const report = page.getByTestId('printable-tax-report');
    await expect(report).toBeVisible();
    await expect(report).toContainText('Reporte de Cálculo ISLR — Persona Natural Residente');
    await expect(report).toContainText('Bs. 43,00');
    await expect(report).toContainText('Bs. 6.665,00');
    await expect(page.getByTestId('print-legal-disclaimer')).toContainText('SENIAT');

    const printStyles = await page.evaluate(() => {
      const reportEl = document.querySelector('[data-testid="printable-tax-report"]');
      const tables = reportEl?.querySelectorAll('table') ?? [];
      const breakdownRows = tables[0]?.querySelectorAll('tbody tr').length ?? 0;
      const bracketRows = tables[1]?.querySelectorAll('tbody tr').length ?? 0;
      return {
        bodyBg: getComputedStyle(document.body).backgroundColor,
        reportBg: reportEl ? getComputedStyle(reportEl).backgroundColor : '',
        reportColor: reportEl ? getComputedStyle(reportEl).color : '',
        breakdownRows,
        bracketRows,
      };
    });

    expect(printStyles.bodyBg).toBe('rgb(255, 255, 255)');
    expect(printStyles.reportBg).toBe('rgb(255, 255, 255)');
    expect(printStyles.reportColor).toBe('rgb(10, 10, 10)');
    expect(printStyles.breakdownRows).toBe(8);
    expect(printStyles.bracketRows).toBe(8);

    await page.emulateMedia({ media: 'screen' });
  });

  test('AC5: displays length warning alert when a high-entry simulation exceeds the safe URL threshold', async ({
    page,
  }) => {
    await mockBcvRates(page);

    // Seed a large itemized draft (> 2,000 char URL after compression) into localStorage before load
    await page.addInitScript(() => {
      const entries = Array.from({ length: 140 }, (_, index) => ({
        id: `entry-large-${index + 1}-${(index * 7919).toString(36)}`,
        description: `Factura #${index + 1} cliente-${(index * 104729).toString(36)} servicio-${((index + 3) * 65537).toString(36)} ref-${((index + 7) * 99991).toString(36)}`,
        date: `2026-${String((index % 12) + 1).padStart(2, '0')}-${String((index % 28) + 1).padStart(2, '0')}`,
        currency: index % 2 === 0 ? 'USD' : 'Bs',
        amountDraft: `${1000 + index * 37},${String((index * 13) % 99).padStart(2, '0')}`,
        rateDraft:
          index % 3 === 0
            ? `${60 + (index % 25)},${String((index * 7) % 99).padStart(2, '0')}`
            : '',
        isManualRate: index % 3 === 0,
        lastValidManualRateBs: index % 3 === 0 ? 60 + (index % 25) : null,
      }));

      const draftEnvelope = {
        schemaVersion: 1,
        updatedAt: '2026-03-17T12:00:00Z',
        activeSimulationId: null,
        activeSimulationName: null,
        snapshot: {
          schemaVersion: 1,
          fiscalParameters: {
            fiscalYear: 2026,
            utValueBs: 43,
            utReference: {
              gazetteReference: 'Gaceta Oficial N° 43.140 · Providencia SNAT/2025/000048',
              effectiveDate: '2025-06-02',
            },
            filingThresholdNetUt: 1000,
            filingThresholdGrossUt: 1500,
            singleDeductionUt: 774,
            mortgageInterestCapUt: 1000,
            rentCapUt: 800,
            personalRebateUt: 10,
            dependentRebateUt: 10,
            brackets: [
              { id: 1, lowerBoundUt: 0, upperBoundUt: 1000, ratePercent: 6, subtrahendUt: 0 },
              { id: 2, lowerBoundUt: 1000, upperBoundUt: 1500, ratePercent: 9, subtrahendUt: 30 },
              { id: 3, lowerBoundUt: 1500, upperBoundUt: 2000, ratePercent: 12, subtrahendUt: 75 },
              { id: 4, lowerBoundUt: 2000, upperBoundUt: 2500, ratePercent: 16, subtrahendUt: 155 },
              { id: 5, lowerBoundUt: 2500, upperBoundUt: 3000, ratePercent: 20, subtrahendUt: 255 },
              { id: 6, lowerBoundUt: 3000, upperBoundUt: 4000, ratePercent: 24, subtrahendUt: 375 },
              { id: 7, lowerBoundUt: 4000, upperBoundUt: 6000, ratePercent: 29, subtrahendUt: 575 },
              { id: 8, lowerBoundUt: 6000, upperBoundUt: null, ratePercent: 34, subtrahendUt: 875 },
            ],
          },
          income: {
            mode: 'itemized',
            globalReferenceRate: {
              rateDraft: '',
              isManualOverride: false,
              lastValidRateBs: null,
            },
            lumpSum: {
              currency: 'Bs',
              date: '2026-03-17',
              amountDraft: '',
              rateDraft: '',
              isManualRate: false,
              lastValidManualRateBs: null,
            },
            entries,
          },
          deductions: {
            regimeSelection: 'auto',
            education: {
              currency: 'Bs',
              date: '2026-03-17',
              amountDraft: '',
              rateDraft: '',
              isManualRate: false,
              lastValidManualRateBs: null,
            },
            hcmInsurance: {
              currency: 'Bs',
              date: '2026-03-17',
              amountDraft: '',
              rateDraft: '',
              isManualRate: false,
              lastValidManualRateBs: null,
            },
            medicalServices: {
              currency: 'Bs',
              date: '2026-03-17',
              amountDraft: '',
              rateDraft: '',
              isManualRate: false,
              lastValidManualRateBs: null,
            },
            housingType: 'none',
            mortgage: {
              currency: 'Bs',
              date: '2026-03-17',
              amountDraft: '',
              rateDraft: '',
              isManualRate: false,
              lastValidManualRateBs: null,
            },
            rent: {
              currency: 'Bs',
              date: '2026-03-17',
              amountDraft: '',
              rateDraft: '',
              isManualRate: false,
              lastValidManualRateBs: null,
            },
          },
          adjustments: {
            dependentCountDraft: '0',
            lastValidDependentCount: 0,
            withholdings: {
              currency: 'Bs',
              amountDraft: '',
              rateDraft: '',
              isManualRate: false,
              lastValidManualRateBs: null,
            },
            advances: {
              currency: 'Bs',
              amountDraft: '',
              rateDraft: '',
              isManualRate: false,
              lastValidManualRateBs: null,
            },
            priorCredits: {
              currency: 'Bs',
              amountDraft: '',
              rateDraft: '',
              isManualRate: false,
              lastValidManualRateBs: null,
            },
            grossIncomeOverride: {
              enabled: false,
              currency: 'Bs',
              amountDraft: '',
              rateDraft: '',
              isManualRate: false,
              lastValidManualRateBs: null,
            },
          },
          bcvRates: {
            referenceRateBs: 66,
            referenceRateDate: '2026-03-17',
            dateRates: [{ date: '2026-03-17', rateBs: 66 }],
          },
        },
      };

      window.localStorage.setItem('islr:draft-v1', JSON.stringify(draftEnvelope));
    });

    await page.goto(rootServer.url, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Compartir enlace' }).click();

    const shareDialog = page.getByTestId('share-simulation-dialog');
    await expect(shareDialog).toBeVisible();
    await expect(shareDialog.getByTestId('share-length-warning')).toBeVisible();
  });

  test('preserves responsive layout (zero overflow at 360/768/1280), ThemeToggle DOM order, and zero "calcular" button labels', async ({
    page,
  }) => {
    await mockBcvRates(page);
    await page.goto(rootServer.url, { waitUntil: 'networkidle' });

    const invariants = await page.evaluate(() => {
      const firstIconButton = document.querySelector('cr-icon-button') as
        | (HTMLElement & { label?: string })
        | null;
      const firstIconButtonLabel =
        firstIconButton?.getAttribute('label') ?? firstIconButton?.label ?? '';
      const buttonLabels = Array.from(document.querySelectorAll('cr-button, button')).map((el) =>
        (el.textContent ?? '').trim(),
      );
      return {
        firstIconButtonLabel,
        hasCalcularButton: buttonLabels.some((label) => /calcular/i.test(label)),
      };
    });

    expect(invariants.firstIconButtonLabel).toMatch(/Cambiar a modo (claro|oscuro)/);
    expect(invariants.hasCalcularButton).toBe(false);

    for (const viewport of [
      { width: 360, height: 800 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ]) {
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
});
