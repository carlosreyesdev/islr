import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { type StaticServerHandle, startStaticServer } from './helpers/static-server';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BCV_TODAY_URL = 'https://bcv.today/api/v1/history.json';
const DOLARAPI_URL = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial';

// 2026-03-13 is Friday (64.50 Bs/USD); 2026-03-14 is Saturday (carries forward 64.50); 2026-03-17 is Tuesday (66.00)
const MOCK_BCV_TODAY_PAYLOAD = [
  { date: '2026-03-13', effective_date: '2026-03-13', USD: 64.5 },
  { date: '2026-03-17', effective_date: '2026-03-17', USD: 66.0 },
];

const MOCK_DOLARAPI_PAYLOAD = [
  { fecha: '2026-03-13', promedio: 64.5 },
  { fecha: '2026-03-17', promedio: 66.0 },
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

test.describe('US-005: Itemized deductions (Desgravamen Detallado) and Single vs. Itemized comparison', () => {
  test('AC1, AC2 & AC3: enforces housing mutual exclusion and applies 1,000 UT mortgage & 800 UT rent legal caps', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    const housingBlock = page.getByTestId('housing-deduction-block');

    // Initially neither housing amount input is rendered
    await expect(page.locator('input[name="mortgage-amount"]')).toHaveCount(0);
    await expect(page.locator('input[name="rent-amount"]')).toHaveCount(0);

    // AC1 & AC2: Select Mortgage -> Rent stays absent; enter 1,300 UT (Bs. 55.900,00) -> capped at 1,000 UT (Bs. 43.000,00)
    await housingBlock.locator('cr-radio[value="mortgage"]').click();
    await expect(page.locator('input[name="mortgage-amount"]')).toBeVisible();
    await expect(page.locator('input[name="rent-amount"]')).toHaveCount(0);

    await page.locator('input[name="mortgage-amount"]').fill('55.900,00');

    const mortgageField = page.locator('[data-deduction-field="mortgage"]');
    await expect(mortgageField).toContainText('Tope legal aplicado (1.000 UT)');
    await expect(mortgageField).toContainText('1.300 UT');
    await expect(mortgageField).toContainText('Bs. 43.000,00');
    await expect(mortgageField).toContainText('300 UT');
    await expect(page.getByTestId('itemized-summary-strip')).toContainText('Bs. 43.000,00');
    await expect(page.getByTestId('itemized-summary-strip')).toContainText('1.000 UT');

    // AC1 & AC3: Switch to Rent -> Mortgage unmounts and stops contributing; enter 950 UT (Bs. 40.850,00) -> capped at 800 UT (Bs. 34.400,00)
    await housingBlock.locator('cr-radio[value="rent"]').click();
    await expect(page.locator('input[name="mortgage-amount"]')).toHaveCount(0);
    await expect(page.locator('input[name="rent-amount"]')).toBeVisible();

    await page.locator('input[name="rent-amount"]').fill('40.850,00');

    const rentField = page.locator('[data-deduction-field="rent"]');
    await expect(rentField).toContainText('Tope legal aplicado (800 UT)');
    await expect(rentField).toContainText('950 UT');
    await expect(rentField).toContainText('Bs. 34.400,00');
    await expect(rentField).toContainText('150 UT');
    await expect(page.getByTestId('itemized-summary-strip')).toContainText('Bs. 34.400,00');
    await expect(page.getByTestId('itemized-summary-strip')).toContainText('800 UT');

    // Custom cap reactivity via Fiscal Parameters Drawer: lower rent cap from 800 UT to 500 UT
    await page.getByRole('button', { name: 'Configurar parámetros' }).click();
    await page.locator('input[name="rentCapUt"]').fill('500');
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    await expect(rentField).toContainText('Tope legal aplicado (500 UT)');
    await expect(rentField).toContainText('Bs. 21.500,00');
    await expect(page.getByTestId('itemized-summary-strip')).toContainText('500 UT');
  });

  test('AC4 & AC5: compares Single vs. Itemized with exact Bs/UT/USD savings and updates summary card on regime switch', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    const resultCard = page.getByRole('complementary', { name: 'Resumen del cálculo de ISLR' });
    const comparison = page.getByTestId('deduction-comparison');

    // Income: 2,774 UT (Bs. 119.282,00) -> Single tax = 155 UT (Bs. 6.665,00)
    await page.locator('input[name="lumpSumAmount"]').fill('119.282,00');
    await expect(resultCard).toContainText('Bs. 6.665,00');

    // Itemized: 1,000 UT mortgage (Bs. 43.000,00) + 274 UT medical (Bs. 11.782,00) = 1,274 UT
    // Itemized tax = 95 UT (Bs. 4.085,00) -> Savings = 60 UT / Bs. 2.580,00 / USD 39,09 (at 66 Bs/USD)
    await page.getByTestId('housing-deduction-block').locator('cr-radio[value="mortgage"]').click();
    await page.locator('input[name="mortgage-amount"]').fill('43.000,00');
    await page.locator('input[name="medicalServices-amount"]').fill('11.782,00');

    await expect(comparison).toContainText('Recomendado: Desgravamen detallado');
    await expect(page.getByTestId('comparison-savings-bs')).toHaveText('Bs. 2.580,00');
    await expect(page.getByTestId('comparison-savings-ut')).toHaveText('60 UT');
    await expect(page.getByTestId('comparison-savings-usd')).toHaveText('USD 39,09');

    // In Automático mode, sticky summary card immediately adopts Itemized (Bs. 4.085,00)
    await expect(resultCard).toContainText('Automático');
    await expect(resultCard).toContainText('Desgravamen detallado (1.274 UT)');
    await expect(resultCard).toContainText('Bs. 4.085,00');
    await expect(page.getByTestId('summary-savings-callout')).toContainText('Bs. 2.580,00');

    // AC5: Manually switch to "Único" -> summary updates to Bs. 6.665,00 + suboptimal warning appears
    const deductionsSection = page.locator('section[aria-labelledby="deductions-section-heading"]');
    await deductionsSection
      .locator('cr-segmented-control')
      .first()
      .getByRole('radio', { name: 'Único' })
      .click();

    await expect(resultCard).toContainText('Manual');
    await expect(resultCard).toContainText('Desgravamen único (774 UT)');
    await expect(resultCard).toContainText('Bs. 6.665,00');
    await expect(page.getByTestId('summary-suboptimal-callout')).toContainText('+Bs. 2.580,00');

    const warning = page.getByTestId('suboptimal-regime-warning');
    await expect(warning).toBeVisible();
    await expect(warning).toContainText('Bs. 2.580,00');

    // Click "Usar automático" inside warning -> reverts back to Automático + Bs. 4.085,00
    await warning.getByRole('button', { name: 'Usar automático' }).click();
    await expect(warning).toHaveCount(0);
    await expect(resultCard).toContainText('Automático');
    await expect(resultCard).toContainText('Bs. 4.085,00');

    // Explicitly switch to "Detallado" -> Manual + Bs. 4.085,00 (no warning since it matches optimal)
    await deductionsSection
      .locator('cr-segmented-control')
      .first()
      .getByRole('radio', { name: 'Detallado' })
      .click();
    await expect(resultCard).toContainText('Manual');
    await expect(resultCard).toContainText('Bs. 4.085,00');
    await expect(warning).toHaveCount(0);
  });

  test('Edge cases: USD weekend BCV conversion on expenses, zero-tax tie, documentation reminder, and 360px responsive layout', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    // Edge case 2: Documentation reminder visible
    const deductionsSection = page.locator('section[aria-labelledby="deductions-section-heading"]');
    await expect(deductionsSection).toContainText('Respaldo documental');
    await expect(deductionsSection).toContainText(/facturas fiscales/i);
    await expect(deductionsSection).toContainText(
      /no requiere presentar ni resguardar comprobantes/i,
    );

    // Edge case 3: USD education expense on Saturday 2026-03-14 -> Friday 2026-03-13 @ 64.50 Bs/USD
    const educationField = page.locator('[data-deduction-field="education"]');
    await educationField.getByRole('radio', { name: 'USD' }).click();
    await page.locator('input[name="education-date"]').fill('2026-03-14');
    await page.locator('input[name="education-amount"]').fill('1000');

    await expect(educationField).toContainText('BCV día hábil anterior · 13/03/2026');
    await expect(educationField).toContainText('Bs. 64.500,00');

    // Manual override to 70 -> Bs. 70.000,00, then "Revertir a BCV" -> Bs. 64.500,00
    await page.locator('input[name="education-rate"]').fill('70');
    await expect(educationField).toContainText('Tasa manual');
    await expect(educationField).toContainText('Bs. 70.000,00');

    await educationField.getByRole('button', { name: 'Revertir a BCV' }).click();
    await expect(educationField).toContainText('Bs. 64.500,00');

    // Edge case 1: Low income (700 UT = Bs. 30.100,00 <= 774 UT) with 1,500 UT itemized -> zero-tax tie (0 savings)
    await page.locator('input[name="lumpSumAmount"]').fill('30.100,00');
    const comparison = page.getByTestId('deduction-comparison');
    await expect(comparison).toContainText('Empate sin impuesto (Bs. 0,00 en ambos regímenes)');
    await expect(page.getByTestId('comparison-savings-bs')).toHaveText('Bs. 0,00');
    await expect(page.getByTestId('comparison-savings-ut')).toHaveText('0 UT');
    await expect(page.getByTestId('comparison-savings-usd')).toHaveText('USD 0,00');

    // Mobile 360px viewport: comparison cards stack cleanly with zero horizontal overflow in dark & light themes
    await page.setViewportSize({ width: 360, height: 800 });
    for (const theme of ['dark', 'light'] as const) {
      await page.evaluate((nextTheme) => {
        document.documentElement.dataset.theme = nextTheme;
      }, theme);

      const layout = await page.evaluate(() => {
        const singleCard = document.querySelector('[data-regime-card="single"]');
        const itemizedCard = document.querySelector('[data-regime-card="itemized"]');
        const singleRect = singleCard?.getBoundingClientRect();
        const itemizedRect = itemizedCard?.getBoundingClientRect();
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          stacked:
            Boolean(singleRect && itemizedRect) &&
            (itemizedRect?.top ?? 0) >= (singleRect?.bottom ?? 0) - 1,
        };
      });

      expect(
        layout.scrollWidth,
        `Horizontal overflow at 360px in ${theme} theme`,
      ).toBeLessThanOrEqual(layout.innerWidth);
      expect(layout.stacked).toBe(true);
    }
  });
});
