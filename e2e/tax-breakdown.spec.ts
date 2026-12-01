import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { type StaticServerHandle, startStaticServer } from './helpers/static-server';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BCV_TODAY_URL = 'https://bcv.today/api/v1/history.json';
const DOLARAPI_URL = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial';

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

test.describe('US-006: Step-by-step calculation breakdown, Tarifa N° 1 brackets, and contextual help', () => {
  test('AC3 & Edge Case: displays 0,00% effective rate with no NaN and zero highlighted brackets when taxable enrichment is 0 UT', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    const breakdownSection = page.getByTestId('tax-breakdown-section');
    const bracketsTable = page.getByTestId('tarifa1-brackets-table');

    // Initial 0 income state
    await expect(breakdownSection).not.toContainText('NaN');
    await expect(page.getByTestId('kpi-effective-rate')).toContainText('0,00%');
    await expect(page.getByTestId('kpi-marginal-rate')).toContainText('0%');
    await expect(page.getByTestId('kpi-next-bracket-margin')).toContainText('Exento');
    await expect(page.getByTestId('tarifa1-exempt-alert')).toBeVisible();
    await expect(bracketsTable.locator('tbody tr')).toHaveCount(8);
    await expect(bracketsTable.locator('tbody tr[data-active="true"]')).toHaveCount(0);

    // Income <= single deduction (700 UT = Bs. 30.100,00) still yields 0 UT taxable and zero active brackets
    await page.locator('input[name="lumpSumAmount"]').fill('30.100,00');

    await expect(breakdownSection).not.toContainText('NaN');
    await expect(page.getByTestId('kpi-effective-rate')).toContainText('0,00%');
    await expect(page.getByTestId('tarifa1-exempt-alert')).toBeVisible();
    await expect(bracketsTable.locator('tbody tr[data-active="true"]')).toHaveCount(0);
    await expect(
      page.getByTestId('tax-step-breakdown-table').locator('tr[data-step-id="applied-deduction"]'),
    ).toContainText('700 UT');
  });

  test('AC1 & AC2: reconciles all 8 breakdown steps with summary card, highlights active bracket with UT margin, and handles top bracket', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    // Confirm quick-jump link exists in sticky summary card
    const resultCard = page.getByRole('complementary', { name: 'Resumen del cálculo de ISLR' });
    const quickJumpLink = resultCard.getByRole('link', {
      name: 'Ver desglose paso a paso y Tarifa N° 1',
    });
    await expect(quickJumpLink).toBeVisible();
    await expect(quickJumpLink).toHaveAttribute('href', '#desglose-calculo');

    // 2,524 UT = Bs. 108.532,00 -> 1,750 UT taxable (Bracket 3 · 12%, sub 75) -> 135 UT tariff
    // 2 dependents -> 30 UT rebates -> 105 UT fiscal tax (Bs. 4.515,00, 4,16% effective)
    // Bs. 1.000,00 withholdings -> Bs. 3.515,00 payable
    await page.locator('input[name="lumpSumAmount"]').fill('108.532,00');
    await page.locator('input[name="dependentCount"]').fill('2');
    await page.locator('input[name="withholdings-amount"]').fill('1.000,00');

    await expect(resultCard).toContainText('Bs. 3.515,00');

    const stepsTable = page.getByTestId('tax-step-breakdown-table');
    await expect(stepsTable.locator('tbody tr')).toHaveCount(8);
    await expect(stepsTable.locator('tr[data-step-id="annual-net-enrichment"]')).toContainText(
      'Bs. 108.532,00',
    );
    await expect(stepsTable.locator('tr[data-step-id="applied-deduction"]')).toContainText(
      '774 UT',
    );
    await expect(stepsTable.locator('tr[data-step-id="taxable-enrichment"]')).toContainText(
      '1.750 UT',
    );
    await expect(stepsTable.locator('tr[data-step-id="tax-per-tariff"]')).toContainText(
      '1.750 UT × 12% − 75 UT = 135 UT',
    );
    await expect(stepsTable.locator('tr[data-step-id="applied-rebates"]')).toContainText('30 UT');
    await expect(stepsTable.locator('tr[data-step-id="fiscal-year-tax"]')).toContainText(
      'Bs. 4.515,00',
    );
    await expect(stepsTable.locator('tr[data-step-id="tax-credits"]')).toContainText(
      'Bs. 1.000,00',
    );
    await expect(stepsTable.locator('tr[data-step-id="final-balance"]')).toContainText(
      'Bs. 3.515,00',
    );

    // Rate KPIs & Bracket 3 highlight with 250 UT margin to Bracket 4 (16%)
    await expect(page.getByTestId('kpi-effective-rate')).toContainText('4,16%');
    await expect(page.getByTestId('kpi-marginal-rate')).toContainText('12%');
    await expect(page.getByTestId('kpi-next-bracket-margin')).toContainText('250 UT');

    const bracketsTable = page.getByTestId('tarifa1-brackets-table');
    const activeRow = bracketsTable.locator('tbody tr[data-active="true"]');
    await expect(activeRow).toHaveCount(1);
    await expect(activeRow).toHaveAttribute('data-bracket-id', '3');
    await expect(activeRow).toHaveAttribute('aria-current', 'true');
    await expect(page.getByTestId('tarifa1-status-strip')).toContainText('Faltan 250 UT');

    // Top bracket (> 6,000 UT taxable -> 7,774 UT = Bs. 334.282,00 net) -> Bracket 8 active, Tramo máximo
    await page.locator('input[name="lumpSumAmount"]').fill('334.282,00');

    await expect(page.getByTestId('kpi-marginal-rate')).toContainText('34%');
    await expect(page.getByTestId('kpi-next-bracket-margin')).toContainText('Tramo máximo');
    await expect(bracketsTable.locator('tbody tr[data-active="true"]')).toHaveAttribute(
      'data-bracket-id',
      '8',
    );
  });

  test('AC5: updates breakdown, active bracket, margin, and effective rate reactively when switching Single vs. Itemized', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    // 2,774 UT (Bs. 119.282,00) -> Single: 2,000 UT taxable (Bracket 3 · 12%, effective 5,59%)
    await page.locator('input[name="lumpSumAmount"]').fill('119.282,00');

    const stepsTable = page.getByTestId('tax-step-breakdown-table');
    const bracketsTable = page.getByTestId('tarifa1-brackets-table');

    await expect(stepsTable.locator('tr[data-step-id="applied-deduction"]')).toContainText(
      'Desgravamen único',
    );
    await expect(bracketsTable.locator('tbody tr[data-active="true"]')).toHaveAttribute(
      'data-bracket-id',
      '3',
    );
    await expect(page.getByTestId('kpi-effective-rate')).toContainText('5,59%');

    // Enter itemized deductions: 1,000 UT mortgage (Bs. 43.000,00) + 274 UT medical (Bs. 11.782,00) = 1,274 UT
    // In Auto mode, switches immediately to Itemized -> 1,500 UT taxable (Bracket 2 · 9%, effective 3,42%)
    await page.getByTestId('housing-deduction-block').locator('cr-radio[value="mortgage"]').click();
    await page.locator('input[name="mortgage-amount"]').fill('43.000,00');
    await page.locator('input[name="medicalServices-amount"]').fill('11.782,00');

    await expect(stepsTable.locator('tr[data-step-id="applied-deduction"]')).toContainText(
      'Desgravamen detallado',
    );
    await expect(bracketsTable.locator('tbody tr[data-active="true"]')).toHaveAttribute(
      'data-bracket-id',
      '2',
    );
    await expect(page.getByTestId('kpi-marginal-rate')).toContainText('9%');
    await expect(page.getByTestId('kpi-effective-rate')).toContainText('3,42%');

    // Manually toggle back to Single via segmented control and confirm reactive revert
    const deductionsSection = page.locator('section[aria-labelledby="deductions-section-heading"]');
    await deductionsSection
      .locator('cr-segmented-control')
      .first()
      .getByRole('radio', { name: 'Único' })
      .click();

    await expect(stepsTable.locator('tr[data-step-id="applied-deduction"]')).toContainText(
      'Desgravamen único',
    );
    await expect(bracketsTable.locator('tbody tr[data-active="true"]')).toHaveAttribute(
      'data-bracket-id',
      '3',
    );
    await expect(page.getByTestId('kpi-marginal-rate')).toContainText('12%');
    await expect(page.getByTestId('kpi-effective-rate')).toContainText('5,59%');
  });

  test('AC4 & Mobile Edge Case: opens contextual help via mouse, keyboard, and 360px mobile tap without horizontal overflow', async ({
    page,
  }) => {
    await mockBcvSuccess(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });

    // Confirm no "Calcular" button exists anywhere
    await expect(page.getByRole('button', { name: /calcular/i })).toHaveCount(0);

    // 1. Mouse click activation on Sustraendo help trigger inside Tarifa N° 1 table
    const bracketsTable = page.getByTestId('tarifa1-brackets-table');
    const sustraendoTrigger = bracketsTable.locator('button[data-help-term="sustraendo"]');
    await sustraendoTrigger.click();

    const sustraendoPanel = bracketsTable.locator('[data-help-panel="sustraendo"]');
    await expect(sustraendoPanel).toBeVisible();
    await expect(sustraendoPanel).toContainText('Art. 50 · Ley de ISLR');

    // Close via Escape and verify focus returns to trigger
    await page.keyboard.press('Escape');
    await expect(sustraendoPanel).toBeHidden();
    await expect(sustraendoTrigger).toBeFocused();

    // 2. Keyboard activation (Enter -> visible -> Escape closes) on Tasa efectiva trigger
    const effectiveTrigger = page
      .getByTestId('kpi-effective-rate')
      .locator('button[data-help-term="tasa-efectiva"]');
    await effectiveTrigger.focus();
    await page.keyboard.press('Enter');

    const effectivePanel = page
      .getByTestId('kpi-effective-rate')
      .locator('[data-help-panel="tasa-efectiva"]');
    await expect(effectivePanel).toBeVisible();
    await expect(effectivePanel).toContainText('Porcentaje real');

    await page.keyboard.press('Escape');
    await expect(effectivePanel).toBeHidden();

    // 3. Light/dark theme toggle parity check
    const initialTheme = await page.locator('html').getAttribute('data-theme');
    const expectedToggledTheme = initialTheme === 'dark' ? 'light' : 'dark';
    await page.getByRole('button', { name: /Cambiar a modo (claro|oscuro)/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', expectedToggledTheme);
    await expect(page.getByTestId('tax-breakdown-section')).toBeVisible();

    // 4. Mobile 360x800 layout safety & tap interaction
    await page.setViewportSize({ width: 360, height: 800 });
    await page.locator('input[name="lumpSumAmount"]').fill('108.532,00');

    const overflowCheck = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflowCheck.scrollWidth).toBeLessThanOrEqual(overflowCheck.innerWidth);

    // Open contextual help on mobile viewport and verify still no horizontal overflow
    const utTrigger = page.locator('button[data-help-term="ut"]').first();
    await utTrigger.click();
    await expect(page.locator('[data-help-panel="ut"]').first()).toBeVisible();

    const overflowAfterPopover = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflowAfterPopover.scrollWidth).toBeLessThanOrEqual(overflowAfterPopover.innerWidth);
  });
});
