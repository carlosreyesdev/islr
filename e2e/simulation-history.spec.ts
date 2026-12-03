import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { type StaticServerHandle, startStaticServer } from './helpers/static-server';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BCV_TODAY_URL = 'https://bcv.today/api/v1/history.json';
const DOLARAPI_URL = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial';

const MOCK_BCV_INITIAL = [
  { date: '2026-03-13', effective_date: '2026-03-13', USD: 64.5 },
  { date: '2026-03-17', effective_date: '2026-03-17', USD: 66.0 },
];

const MOCK_BCV_SHIFTED = [
  { date: '2026-03-13', effective_date: '2026-03-13', USD: 64.5 },
  { date: '2026-03-17', effective_date: '2026-03-17', USD: 66.0 },
  { date: '2026-03-25', effective_date: '2026-03-25', USD: 80.0 },
];

async function mockBcvRates(
  page: Page,
  payload: Array<{ date: string; effective_date: string; USD: number }>,
) {
  await page.unroute(BCV_TODAY_URL).catch(() => {});
  await page.unroute(DOLARAPI_URL).catch(() => {});

  await page.route(BCV_TODAY_URL, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(payload),
    });
  });

  await page.route(DOLARAPI_URL, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(payload.map((item) => ({ fecha: item.date, promedio: item.USD }))),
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

async function readResultCardMetrics(page: Page) {
  const card = page.getByRole('complementary', { name: 'Resumen del cálculo de ISLR' });
  const text = normalizeWhitespace((await card.textContent()) ?? '');
  return text;
}

let server: StaticServerHandle;

test.beforeAll(async () => {
  server = await startStaticServer(DIST_DIR, '/');
});

test.afterAll(async () => {
  await server.close();
});

test.describe('US-007: Local simulation history and browser draft persistence', () => {
  test('AC1: auto-saves full working draft (income, deductions, dependents, credits, custom UT) and restores across page.reload()', async ({
    page,
  }) => {
    await mockBcvRates(page, MOCK_BCV_INITIAL);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    // Customize UT to 50 Bs
    await page.getByRole('button', { name: 'Configurar parámetros' }).click();
    await page.locator('input[name="utValueBs"]').fill('50');
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.locator('input[name="utValueBs"]')).not.toBeVisible();

    // Enter income (150.000 Bs), itemized education deduction (45.000 Bs), 2 dependents, withholdings (1.000 Bs)
    await page.locator('input[name="lumpSumAmount"]').fill('150.000,00');
    await page.locator('input[name="education-amount"]').fill('45.000,00');
    await page.locator('input[name="dependentCount"]').fill('2');
    await page.locator('input[name="withholdings-amount"]').fill('1.000,00');

    const resultCard = page.getByRole('complementary', { name: 'Resumen del cálculo de ISLR' });
    await expect(resultCard).toContainText('Bs. 150.000,00');
    await expect(page.getByTestId('autosave-status')).toContainText(
      'Borrador guardado automáticamente',
    );

    const expectedResultText = await readResultCardMetrics(page);
    expect(expectedResultText).toContain('Bs. 150.000,00');

    // Reload browser page -> full draft restores identically
    await page.reload({ waitUntil: 'networkidle' });

    await expect(page.getByTestId('autosave-status')).toContainText(
      'Borrador guardado automáticamente',
    );
    await expect(page.locator('input[name="lumpSumAmount"]')).toHaveValue('150.000,00');
    await expect(page.locator('input[name="education-amount"]')).toHaveValue('45.000,00');
    await expect(page.locator('input[name="dependentCount"]')).toHaveValue('2');
    await expect(page.locator('input[name="withholdings-amount"]')).toHaveValue('1.000,00');
    await expect(
      page.locator('section[aria-label="Resumen de parámetros fiscales"]'),
    ).toContainText('Bs. 50,00');
    expect(await readResultCardMetrics(page)).toBe(expectedResultText);
  });

  test('AC2, AC3, AC4 & AC5: saves, loads with exact parity offline & after BCV shift, duplicates, renames, deletes, and resets draft preserving history', async ({
    page,
  }) => {
    await mockBcvRates(page, MOCK_BCV_INITIAL);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    const resultCard = page.getByRole('complementary', { name: 'Resumen del cálculo de ISLR' });

    // Build Scenario 1: custom UT 50, USD lump sum on 2026-03-13 (64.50 Bs/USD), mortgage deduction, 1 dependent
    await page.getByRole('button', { name: 'Configurar parámetros' }).click();
    await page.locator('input[name="utValueBs"]').fill('50');
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.locator('input[name="utValueBs"]')).not.toBeVisible();

    const incomeSection = page.locator('section[aria-labelledby="income-section-heading"]');
    await incomeSection.getByRole('radio', { name: 'USD' }).click();
    await page.locator('input[name="lumpSumDate"]').fill('2026-03-13');
    await page.locator('input[name="lumpSumAmount"]').fill('3000');

    await page.getByTestId('housing-deduction-block').locator('cr-radio[value="mortgage"]').click();
    await page.locator('input[name="mortgage-amount"]').fill('50000');
    await page.locator('input[name="dependentCount"]').fill('1');

    // Wait for BCV rate to be applied and capture Scenario 1 exact summary
    await expect(incomeSection).toContainText('Bs. 193.500,00');
    await expect(resultCard).toContainText('Bs. 14.950,00');
    const scenario1ResultText = await readResultCardMetrics(page);
    expect(scenario1ResultText).toContain('Bs. 14.950,00');
    expect(scenario1ResultText).toContain('USD 226,52');

    // AC2: Save with custom name
    await page.getByRole('button', { name: 'Guardar simulación' }).click();
    const saveDialog = page.getByTestId('save-simulation-dialog');
    await expect(saveDialog).toBeVisible();
    await saveDialog.locator('input[name="simulationName"]').fill('Escenario Profesional 2026');
    await saveDialog.getByRole('button', { name: 'Guardar', exact: true }).click();

    await expect(page.getByTestId('active-simulation-badge')).toHaveText(
      'Escenario Profesional 2026',
    );
    await expect(page.getByRole('button', { name: 'Historial (1)' })).toBeVisible();

    // Save a second simulation accepting the default suggested name
    await page.getByRole('button', { name: 'Guardar simulación' }).click();
    await saveDialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Historial (2)' })).toBeVisible();

    // AC5: Reset active draft ("Nueva simulación") with confirmation -> clears draft, keeps history intact
    await page.getByRole('button', { name: 'Nueva simulación' }).click();
    const resetDialog = page.getByTestId('reset-simulation-dialog');
    await expect(resetDialog).toBeVisible();
    await resetDialog.getByRole('button', { name: 'Limpiar simulación' }).click();

    await expect(page.getByTestId('active-simulation-badge')).toHaveText('Borrador local');
    await expect(resultCard).toContainText('Bs. 0,00');
    await expect(
      page.locator('section[aria-label="Resumen de parámetros fiscales"]'),
    ).toContainText('Bs. 43,00');
    await expect(page.getByRole('button', { name: 'Historial (2)' })).toBeVisible();

    // AC3: Switch BCV to offline (clearing BCV cache) and reload -> load "Escenario Profesional 2026" and verify EXACT calculation parity
    await page.evaluate(() => {
      window.localStorage.removeItem('islr:bcv-rates-v1');
    });
    await mockBcvOffline(page);
    await page.reload({ waitUntil: 'domcontentloaded' });

    await page.getByRole('button', { name: 'Historial (2)' }).click();
    const historyDrawer = page.getByTestId('simulation-history-drawer');
    await expect(historyDrawer).toBeVisible();
    await expect(page.getByTestId('history-privacy-notice')).toContainText('Privacidad local');
    await expect(page.getByTestId('history-privacy-notice')).toContainText('localStorage');

    const scenarioCard = historyDrawer
      .locator('[data-testid="history-item-card"]')
      .filter({ hasText: 'Escenario Profesional 2026' });
    await expect(scenarioCard).toContainText('Ejercicio 2026');
    await expect(scenarioCard).toContainText('Bs. 193.500,00');

    await scenarioCard.getByRole('button', { name: 'Cargar' }).click();
    await expect(page.getByTestId('active-simulation-badge')).toHaveText(
      'Escenario Profesional 2026',
    );
    await expect(resultCard).toContainText('Bs. 14.950,00');
    expect(await readResultCardMetrics(page)).toBe(scenario1ResultText);

    // AC3 (continued): Also verify parity when live BCV shifts upward (80.00 Bs/USD)
    await mockBcvRates(page, MOCK_BCV_SHIFTED);
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Historial (2)' }).click();
    await historyDrawer
      .locator('[data-testid="history-item-card"]')
      .filter({ hasText: 'Escenario Profesional 2026' })
      .getByRole('button', { name: 'Cargar' })
      .click();
    await expect(resultCard).toContainText('Bs. 14.950,00');
    await expect(resultCard).toContainText('Referencia USD: Bs. 66,00');
    expect(await readResultCardMetrics(page)).toBe(scenario1ResultText);

    // AC4: Duplicate, inline Rename, and two-step inline Delete -> persists after page.reload()
    await page.getByRole('button', { name: 'Historial (2)' }).click();

    await historyDrawer
      .locator('[data-testid="history-item-card"]')
      .filter({ hasText: 'Escenario Profesional 2026' })
      .first()
      .getByRole('button', { name: 'Duplicar' })
      .click();

    const copyCard = historyDrawer
      .locator('[data-testid="history-item-card"]')
      .filter({ hasText: 'Escenario Profesional 2026 (copia)' });
    await expect(copyCard).toBeVisible();

    // Inline Rename
    await copyCard.getByRole('button', { name: 'Renombrar' }).click();
    await historyDrawer.locator('input[name="renameSimulation"]').fill('Escenario Optimizado');
    await historyDrawer.getByRole('button', { name: 'Guardar nombre' }).click();
    await expect(
      historyDrawer
        .locator('[data-testid="history-item-card"]')
        .filter({ hasText: 'Escenario Optimizado' }),
    ).toBeVisible();

    // Two-step inline Delete on original
    const originalCard = historyDrawer
      .locator('[data-testid="history-item-card"]')
      .filter({ hasText: 'Escenario Profesional 2026' });
    await originalCard.getByRole('button', { name: 'Eliminar' }).click();
    await expect(originalCard).toContainText('¿Eliminar esta simulación del historial?');
    await originalCard.getByRole('button', { name: 'Confirmar eliminación' }).click();
    await expect(
      historyDrawer
        .locator('[data-testid="history-item-card"]')
        .filter({ hasText: 'Escenario Profesional 2026' }),
    ).toHaveCount(0);

    await historyDrawer.getByRole('button', { name: 'Cerrar', exact: true }).click();

    // Reload and confirm Rename + Duplicate + Delete persisted
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: 'Historial (2)' })).toBeVisible();
    await page.getByRole('button', { name: 'Historial (2)' }).click();
    await expect(
      historyDrawer
        .locator('[data-testid="history-item-card"]')
        .filter({ hasText: 'Escenario Optimizado' }),
    ).toBeVisible();
    await expect(
      historyDrawer
        .locator('[data-testid="history-item-card"]')
        .filter({ hasText: 'Escenario Profesional 2026' }),
    ).toHaveCount(0);
  });

  test('Edge cases: recovers from corrupted localStorage, preserves 360px mobile layout without overflow, and has zero "calcular" button labels', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mockBcvRates(page, MOCK_BCV_INITIAL);

    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('injected-corrupt')) {
        window.sessionStorage.setItem('injected-corrupt', '1');
        window.localStorage.setItem('islr:draft-v1', '{corrupted-draft');
        window.localStorage.setItem('islr:history-v1', '{corrupted-history');
      }
    });

    await page.goto(server.url, { waitUntil: 'networkidle' });

    const recoveryAlert = page.getByTestId('storage-recovery-notice');
    await expect(recoveryAlert).toBeVisible();
    await expect(recoveryAlert).toContainText(/borrador local dañado/i);
    await expect(recoveryAlert).toContainText(/historial local/i);

    // Zero "calcular" buttons contract
    await expect(page.getByRole('button', { name: /calcular/i })).toHaveCount(0);

    // Zero horizontal overflow on 360px mobile viewport
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Open history drawer on 360px mobile -> empty state & privacy notice visible without horizontal overflow
    await page.getByRole('button', { name: 'Historial' }).click();
    await expect(page.getByTestId('history-privacy-notice')).toBeVisible();
    await expect(page.getByTestId('history-empty-state')).toBeVisible();

    const drawerOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(drawerOverflow).toBeLessThanOrEqual(1);
  });
});
