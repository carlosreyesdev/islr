import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { type StaticServerHandle, startStaticServer } from './helpers/static-server';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BCV_TODAY_URL = 'https://bcv.today/api/v1/history.json';
const DOLARAPI_URL = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial';

const MOCK_BCV_TODAY_PAYLOAD = [
  { date: '2026-03-12', effective_date: '2026-03-12', USD: 64.1 },
  { date: '2026-03-13', effective_date: '2026-03-13', USD: 64.5 }, // Friday
  { date: '2026-03-14', effective_date: '2026-03-13', USD: 64.5 }, // Saturday carry-forward
  { date: '2026-03-15', effective_date: '2026-03-13', USD: 64.5 }, // Sunday carry-forward
  { date: '2026-03-17', effective_date: '2026-03-17', USD: 65.0 }, // Tuesday
];

const MOCK_DOLARAPI_PAYLOAD = [
  { fecha: '2026-03-12', promedio: 64.1 },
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

test.describe('US-003: Income entry in Bs and USD with BCV conversion', () => {
  test('AC1 & AC2: auto-applies official BCV rate by date, recalculates on date change, supports manual override and revert', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    const bcvBar = page.getByRole('region', { name: 'Tasa de referencia BCV' });
    await expect(bcvBar).toContainText('BCV oficial · 17/03/2026');

    // Switch to Itemized mode
    await page.getByRole('radio', { name: 'Ingresos detallados' }).click();

    const firstRow = page.getByRole('article', { name: 'Registro de ingreso 1' });
    await firstRow.getByRole('radio', { name: 'USD' }).click();

    // Set business-day date 2026-03-13 (rate 64.5) and amount 1000
    await firstRow.locator('input[name="entry-0-date"]').fill('2026-03-13');
    await firstRow.locator('input[name="entry-0-amount"]').fill('1000');

    await expect(firstRow).toContainText('BCV oficial · 13/03/2026');
    await expect(firstRow.locator('input[name="entry-0-rate"]')).toHaveValue('64,5');
    await expect(firstRow).toContainText('Bs. 64.500,00');

    const totals = page.getByRole('region', { name: 'Totales consolidados de ingresos' });
    await expect(totals).toContainText('Bs. 64.500,00');
    await expect(totals).toContainText('1.500 UT');

    // Change date to 2026-03-17 (rate 65.0) -> rate & Bs update immediately
    await firstRow.locator('input[name="entry-0-date"]').fill('2026-03-17');
    await expect(firstRow).toContainText('BCV oficial · 17/03/2026');
    await expect(firstRow.locator('input[name="entry-0-rate"]')).toHaveValue('65');
    await expect(firstRow).toContainText('Bs. 65.000,00');

    // AC2: Manual rate override recalculates immediately and allows reverting to BCV
    await firstRow.locator('input[name="entry-0-rate"]').fill('70,25');
    await expect(firstRow).toContainText('Tasa manual');
    await expect(firstRow).toContainText('Bs. 70.250,00');
    await expect(totals).toContainText('Bs. 70.250,00');

    await firstRow.getByRole('button', { name: 'Revertir a BCV' }).click();
    await expect(firstRow).toContainText('BCV oficial · 17/03/2026');
    await expect(firstRow.locator('input[name="entry-0-rate"]')).toHaveValue('65');
    await expect(firstRow).toContainText('Bs. 65.000,00');
  });

  test('AC3 & AC5: preserves direct Bs exactly, supports mixed duplicate/delete, and syncs live with UT edits from US-002', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    await page.getByRole('radio', { name: 'Ingresos detallados' }).click();

    // Entry 1: Direct Bs 15.432,75
    const row1 = page.getByRole('article', { name: 'Registro de ingreso 1' });
    await row1.getByRole('radio', { name: 'Bs' }).click();
    await row1.locator('input[name="entry-0-description"]').fill('Salario enero');
    await row1.locator('input[name="entry-0-amount"]').fill('15.432,75');

    await expect(row1).toContainText('Bs. 15.432,75');
    await expect(row1).toContainText('Sin conversión (monto directo en Bs)');

    // Add Entry 2: USD 100 on 2026-03-17 (65 Bs/USD -> 6.500,00 Bs)
    await page.getByRole('button', { name: 'Agregar ingreso' }).click();
    const row2 = page.getByRole('article', { name: 'Registro de ingreso 2' });
    await row2.locator('input[name="entry-1-date"]').fill('2026-03-17');
    await row2.locator('input[name="entry-1-amount"]').fill('100');

    const totals = page.getByRole('region', { name: 'Totales consolidados de ingresos' });
    // 15,432.75 + 6,500.00 = 21,932.75 Bs
    await expect(totals).toContainText('Bs. 21.932,75');
    // 21,932.75 / 43 = 510.06 UT
    await expect(totals).toContainText('510,06 UT');
    // Reference USD at 65.0: 21,932.75 / 65 = 337.43 USD
    await expect(totals).toContainText('USD 337,43');

    // Duplicate Entry 2 -> +6,500.00 = 28,432.75 Bs
    await row2.getByRole('button', { name: 'Duplicar ingreso' }).click();
    await expect(page.getByRole('article', { name: 'Registro de ingreso 3' })).toBeVisible();
    await expect(totals).toContainText('Bs. 28.432,75');

    // Delete duplicated Entry 3 -> back to 21,932.75 Bs
    const row3 = page.getByRole('article', { name: 'Registro de ingreso 3' });
    await row3.getByRole('button', { name: 'Eliminar ingreso' }).click();
    await expect(page.getByRole('article', { name: 'Registro de ingreso 3' })).toHaveCount(0);
    await expect(totals).toContainText('Bs. 21.932,75');

    // Integration with US-002: Change UT to 50 in FiscalParametersDrawer -> UT total updates live without clearing entries
    await page.getByRole('button', { name: 'Configurar parámetros' }).click();
    await page.locator('input[name="utValueBs"]').fill('50');
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    // 21,932.75 / 50 = 438.66 UT
    await expect(totals).toContainText('Bs. 21.932,75');
    await expect(totals).toContainText('438,66 UT');
    await expect(totals).toContainText('UT activa: Bs. 50,00');
  });

  test('AC4: handles weekend prior business day, primary-to-fallback failover, and offline manual entry', async ({
    page,
  }) => {
    // Part 1: Primary provider HTTP 500 -> automatic failover to ve.dolarapi.com HTTP 200
    await page.route(BCV_TODAY_URL, async (route) => {
      await route.fulfill({ status: 500, body: 'Server Error' });
    });
    await page.route(DOLARAPI_URL, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_DOLARAPI_PAYLOAD),
      });
    });

    await page.goto(server.url, { waitUntil: 'networkidle' });

    const bcvBar = page.getByRole('region', { name: 'Tasa de referencia BCV' });
    await expect(bcvBar).toContainText('BCV oficial · 17/03/2026');

    // Weekend date (Saturday 2026-03-14) resolves Friday 2026-03-13 @ 64.5
    await page.getByRole('radio', { name: 'Ingresos detallados' }).click();
    const row1 = page.getByRole('article', { name: 'Registro de ingreso 1' });
    await row1.getByRole('radio', { name: 'USD' }).click();
    await row1.locator('input[name="entry-0-date"]').fill('2026-03-14');
    await row1.locator('input[name="entry-0-amount"]').fill('200');

    await expect(row1).toContainText('BCV día hábil anterior · 13/03/2026');
    await expect(row1).toContainText('Bs. 12.900,00');

    // Part 2: Both providers fail (offline) with empty cache -> non-blocking warning + manual rate entry works
    await page.unroute(BCV_TODAY_URL);
    await page.unroute(DOLARAPI_URL);
    await page.route(BCV_TODAY_URL, async (route) => {
      await route.abort('internetdisconnected');
    });
    await page.route(DOLARAPI_URL, async (route) => {
      await route.abort('internetdisconnected');
    });

    await expect(page.getByTestId('autosave-status')).toContainText(
      'Borrador guardado automáticamente',
    );
    await page.evaluate(() => window.localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });

    await expect(bcvBar).toContainText('Sin conexión BCV');
    await expect(bcvBar).toContainText('Consulta BCV no disponible en línea');

    // Manual lump-sum USD entry still calculates cleanly without being blocked
    await page
      .getByRole('radiogroup', { name: 'Moneda del monto anual' })
      .getByRole('radio', { name: 'USD' })
      .click();
    await page.locator('input[name="lumpSumAmount"]').fill('500');
    await page.locator('input[name="lumpSumRate"]').fill('68,5');

    const totals = page.getByRole('region', { name: 'Totales consolidados de ingresos' });
    await expect(totals).toContainText('Bs. 34.250,00');
  });

  test('renders cleanly with zero horizontal overflow at 360x800 and 1280x800 in dark and light themes', async ({
    page,
  }) => {
    await mockBcvSuccess(page);

    for (const viewport of [
      { width: 360, height: 800 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto(server.url, { waitUntil: 'networkidle' });

      await page.getByRole('radio', { name: 'Ingresos detallados' }).click();
      const row1 = page.getByRole('article', { name: 'Registro de ingreso 1' });
      await row1.getByRole('radio', { name: 'USD' }).click();
      await row1.locator('input[name="entry-0-date"]').fill('2026-03-14');
      await row1.locator('input[name="entry-0-amount"]').fill('1250,50');

      for (const theme of ['dark', 'light'] as const) {
        await page.evaluate((nextTheme) => {
          document.documentElement.dataset.theme = nextTheme;
        }, theme);

        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));

        expect(
          overflow.scrollWidth,
          `Horizontal overflow in ${theme} theme at ${viewport.width}x${viewport.height}`,
        ).toBeLessThanOrEqual(overflow.innerWidth);
      }
    }
  });
});
