import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { type StaticServerHandle, startStaticServer } from './helpers/static-server';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BCV_TODAY_URL = 'https://bcv.today/api/v1/history.json';
const DOLARAPI_URL = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial';

const MOCK_BCV_TODAY_PAYLOAD = [
  { date: '2026-03-13', effective_date: '2026-03-13', USD: 64.5 },
  { date: '2026-03-17', effective_date: '2026-03-17', USD: 65.0 },
];

const MOCK_DOLARAPI_PAYLOAD = [
  { fecha: '2026-03-13', promedio: 64.5 },
  { fecha: '2026-03-17', promedio: 65.0 },
];

async function mockBcvSuccess(page: Page) {
  await page.route(BCV_TODAY_URL, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_BCV_TODAY_PAYLOAD),
    });
  });

  await page.route(DOLARAPI_URL, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_DOLARAPI_PAYLOAD),
    });
  });
}

let server: StaticServerHandle;

test.beforeAll(async () => {
  server = await startStaticServer(DIST_DIR, '/');
});

test.afterAll(async () => {
  await server.close();
});

test.describe('US-004: Reactive ISLR calculation (Tarifa N° 1)', () => {
  test('AC1 & AC5: shows 0 UT taxable enrichment, Bs. 0,00 tax, and below-threshold notice when net enrichment <= 774 UT', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    // 700 UT * Bs. 43 = Bs. 30.100,00
    await page.locator('input[name="lumpSumAmount"]').fill('30.100,00');

    const resultCard = page.getByRole('complementary', { name: 'Resumen del cálculo de ISLR' });
    await expect(resultCard).toContainText('Por debajo del umbral obligatorio de declaración');
    await expect(resultCard).toContainText('Sin impuesto a pagar');
    await expect(resultCard).toContainText('Bs. 0,00');
    await expect(resultCard).toContainText('0 UT');
    await expect(resultCard).toContainText('Sin impuesto');
  });

  test('AC2, AC3, AC4 & AC6: calculates reactively across Tarifa N° 1, validates dependents, prevents rebate refunds, and switches to Saldo a favor', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    const resultCard = page.getByRole('complementary', { name: 'Resumen del cálculo de ISLR' });

    // Confirm there is no "Calculate" button — everything updates live
    await expect(page.getByRole('button', { name: /calcular/i })).toHaveCount(0);

    // AC2 & AC6: 2,774 UT = Bs. 119.282,00 -> 2,000 UT taxable (Bracket 3 · 12%, sub 75) -> 165 UT tariff - 10 UT personal = 155 UT (Bs. 6.665,00)
    await page.locator('input[name="lumpSumAmount"]').fill('119.282,00');

    await expect(resultCard).toContainText('Obligado a declarar ISLR');
    await expect(resultCard).toContainText('Tramo 3 · 12%');
    await expect(resultCard).toContainText('Impuesto a pagar');
    await expect(resultCard).toContainText('Bs. 6.665,00');
    await expect(resultCard).toContainText('155 UT');
    await expect(resultCard).toContainText('USD 102,54');

    // AC3: Invalid decimal dependent count shows Spanish inline error without breaking live result
    const dependentInput = page.locator('input[name="dependentCount"]');
    await dependentInput.fill('1.5');
    await expect(page.getByText(/sin decimales/i)).toBeVisible();
    await expect(resultCard).toContainText('Bs. 6.665,00');

    // Valid 3 dependents -> -30 UT (-Bs. 1.290,00) -> 125 UT = Bs. 5.375,00
    await dependentInput.fill('3');
    await expect(resultCard).toContainText('Bs. 5.375,00');
    await expect(resultCard).toContainText('125 UT');

    // AC4: Enter Bs. 2.000,00 in Retenciones (AR-C) -> Tax Payable drops to Bs. 3.375,00
    await page.locator('input[name="withholdings-amount"]').fill('2.000,00');
    await expect(resultCard).toContainText('Impuesto a pagar');
    await expect(resultCard).toContainText('Bs. 3.375,00');

    // Add USD Anticipos with custom rate (100 USD * 70 Bs/USD = Bs. 7.000,00) -> total credits Bs. 9.000,00 > Bs. 5.375,00
    // Balance in favor = Bs. 3.625,00 (84,3 UT / USD 55,77 at 65 Bs/USD)
    const advancesCard = page.locator('[data-field-name="advances"]');
    await advancesCard.getByRole('radio', { name: 'USD' }).click();
    await page.locator('input[name="advances-amount"]').fill('100');
    await page.locator('input[name="advances-rate"]').fill('70');

    await expect(resultCard).toContainText('Saldo a favor');
    await expect(resultCard).toContainText('Crédito fiscal');
    await expect(resultCard).toContainText('Bs. 3.625,00');
    await expect(resultCard).toContainText('84,3 UT');
    await expect(resultCard).toContainText('USD 55,77');

    // Edge case: Clear credits and test high dependents on low taxable income (1,000 UT = Bs. 43.000,00)
    // Tax per tariff = 13.56 UT, rebates = 40 UT -> floored at Bs. 0,00 (NEVER Saldo a favor)
    await page.locator('input[name="withholdings-amount"]').fill('');
    await page.locator('input[name="advances-amount"]').fill('');
    await page.locator('input[name="lumpSumAmount"]').fill('43.000,00');

    await expect(resultCard).toContainText('Sin impuesto a pagar');
    await expect(resultCard).not.toContainText('Crédito fiscal');
    await expect(resultCard).toContainText(/no genera saldo a favor/i);
  });

  test('cross-story reactivity: updating UT in FiscalParametersDrawer recalculates Tarifa N° 1 live while preserving inputs', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    const resultCard = page.getByRole('complementary', { name: 'Resumen del cálculo de ISLR' });

    // Income Bs. 119.282,00, 2 dependents, Bs. 3.000,00 withholdings
    // At UT = 43: 2,774 UT -> 2,000 UT taxable -> 165 UT tariff - 30 UT rebates = 135 UT (Bs. 5.805,00) - 3.000 = Bs. 2.805,00
    await page.locator('input[name="lumpSumAmount"]').fill('119.282,00');
    await page.locator('input[name="dependentCount"]').fill('2');
    await page.locator('input[name="withholdings-amount"]').fill('3.000,00');

    await expect(resultCard).toContainText('Tramo 3 · 12%');
    await expect(resultCard).toContainText('Bs. 2.805,00');

    // Change UT from 43 to 50 inside FiscalParametersDrawer
    // At UT = 50: 119,282 / 50 = 2,385.64 UT -> taxable 1,611.64 UT (Bracket 3 · 12%, sub 75)
    // Tariff = 1,611.64 * 0.12 - 75 = 118.3968 UT -> - 30 UT rebates = 88.3968 UT = Bs. 4.419,84
    // Payable = 4,419.84 - 3,000.00 = Bs. 1.419,84
    await page.getByRole('button', { name: 'Configurar parámetros' }).click();
    await page.locator('input[name="utValueBs"]').fill('50');
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    await expect(resultCard).toContainText('UT activa: Bs. 50,00');
    await expect(resultCard).toContainText('Bs. 4.419,84');
    await expect(resultCard).toContainText('Bs. 1.419,84');

    // Verify all user inputs remained preserved
    await expect(page.locator('input[name="lumpSumAmount"]')).toHaveValue('119.282,00');
    await expect(page.locator('input[name="dependentCount"]')).toHaveValue('2');
    await expect(page.locator('input[name="withholdings-amount"]')).toHaveValue('3.000,00');
  });

  test('renders 2-column sticky layout at 1280x800 and clean stacked layout with zero overflow at 360x800 in dark and light modes', async ({
    page,
  }) => {
    await mockBcvSuccess(page);

    // Desktop 1280x800: 2 columns side-by-side + sticky right column
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(server.url, { waitUntil: 'networkidle' });
    await page.locator('input[name="lumpSumAmount"]').fill('119.282,00');

    const desktopLayout = await page.evaluate(() => {
      const inputsSection = document.querySelector(
        'section[aria-labelledby="income-section-heading"]',
      );
      const resultsAside = document.querySelector(
        'aside[aria-label="Resumen del cálculo de ISLR"]',
      );
      const resultsCol = resultsAside?.parentElement;
      const inputsRect = inputsSection?.getBoundingClientRect();
      const resultsRect = resultsAside?.getBoundingClientRect();
      return {
        resultsPosition: resultsCol ? getComputedStyle(resultsCol).position : null,
        sideBySide:
          Boolean(inputsRect && resultsRect) && (resultsRect?.left ?? 0) > (inputsRect?.left ?? 0),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

    expect(desktopLayout.sideBySide).toBe(true);
    expect(desktopLayout.resultsPosition).toBe('sticky');
    expect(desktopLayout.overflow).toBe(false);

    // Check dark & light overflow at 360x800 and 1280x800
    for (const viewport of [
      { width: 360, height: 800 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      for (const theme of ['dark', 'light'] as const) {
        await page.evaluate((nextTheme) => {
          document.documentElement.dataset.theme = nextTheme;
        }, theme);

        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(
          metrics.scrollWidth,
          `Horizontal overflow in ${theme} theme at ${viewport.width}x${viewport.height}`,
        ).toBeLessThanOrEqual(metrics.innerWidth);
      }
    }

    // Confirm stacked layout on mobile 360x800
    await page.setViewportSize({ width: 360, height: 800 });
    const mobileStacked = await page.evaluate(() => {
      const inputsSection = document.querySelector(
        'section[aria-labelledby="income-section-heading"]',
      );
      const resultsAside = document.querySelector(
        'aside[aria-label="Resumen del cálculo de ISLR"]',
      );
      const inputsRect = inputsSection?.getBoundingClientRect();
      const resultsRect = resultsAside?.getBoundingClientRect();
      return (
        Boolean(inputsRect && resultsRect) && (resultsRect?.top ?? 0) >= (inputsRect?.bottom ?? 0)
      );
    });
    expect(mobileStacked).toBe(true);
  });
});
