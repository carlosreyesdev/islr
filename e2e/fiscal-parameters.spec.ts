import path from 'node:path';
import { expect, test } from '@playwright/test';
import { type StaticServerHandle, startStaticServer } from './helpers/static-server';

const DIST_DIR = path.resolve(process.cwd(), 'dist');

let server: StaticServerHandle;

test.beforeAll(async () => {
  server = await startStaticServer(DIST_DIR, '/');
});

test.afterAll(async () => {
  await server.close();
});

test.describe('US-002: Configurable fiscal year parameters', () => {
  test('AC1: preloads official UT, Gazette reference, scalar limits, and all 8 Tarifa N° 1 brackets', async ({
    page,
  }) => {
    await page.goto(server.url, { waitUntil: 'networkidle' });

    // Summary bar displays active UT, Bs equivalent, and official Gazette reference
    const summaryBar = page.getByRole('region', { name: 'Resumen de parámetros fiscales' });
    await expect(summaryBar).toContainText('Bs. 43,00');
    await expect(summaryBar).toContainText('774 UT · Bs. 33.282,00');
    await expect(summaryBar).toContainText('Gaceta Oficial N° 43.140');
    await expect(summaryBar).toContainText('02/06/2025');
    await expect(summaryBar).toContainText('Valores oficiales');

    // Open configuration drawer
    await page.getByRole('button', { name: 'Configurar parámetros' }).click();
    await expect(page.getByRole('heading', { name: 'Parámetros fiscales' })).toBeVisible();

    // Verify scalar defaults
    await expect(page.locator('input[name="fiscalYear"]')).toHaveValue('2026');
    await expect(page.locator('input[name="utValueBs"]')).toHaveValue('43');
    await expect(page.locator('input[name="filingThresholdNetUt"]')).toHaveValue('1000');
    await expect(page.locator('input[name="filingThresholdGrossUt"]')).toHaveValue('1500');
    await expect(page.locator('input[name="singleDeductionUt"]')).toHaveValue('774');
    await expect(page.locator('input[name="mortgageInterestCapUt"]')).toHaveValue('1000');
    await expect(page.locator('input[name="rentCapUt"]')).toHaveValue('800');
    await expect(page.locator('input[name="personalRebateUt"]')).toHaveValue('10');
    await expect(page.locator('input[name="dependentRebateUt"]')).toHaveValue('10');

    // Verify all 8 Tarifa N° 1 brackets
    const expectedBrackets = [
      { id: 1, upper: '1000', rate: '6', subtrahend: '0' },
      { id: 2, upper: '1500', rate: '9', subtrahend: '30' },
      { id: 3, upper: '2000', rate: '12', subtrahend: '75' },
      { id: 4, upper: '2500', rate: '16', subtrahend: '155' },
      { id: 5, upper: '3000', rate: '20', subtrahend: '255' },
      { id: 6, upper: '4000', rate: '24', subtrahend: '375' },
      { id: 7, upper: '6000', rate: '29', subtrahend: '575' },
      { id: 8, upper: null, rate: '34', subtrahend: '875' },
    ];

    for (const bracket of expectedBrackets) {
      if (bracket.upper !== null) {
        await expect(page.locator(`input[name="bracket-${bracket.id}-upper"]`)).toHaveValue(
          bracket.upper,
        );
      }
      await expect(page.locator(`input[name="bracket-${bracket.id}-rate"]`)).toHaveValue(
        bracket.rate,
      );
      await expect(page.locator(`input[name="bracket-${bracket.id}-subtrahend"]`)).toHaveValue(
        bracket.subtrahend,
      );
    }

    await expect(page.getByText('En adelante')).toBeVisible();
  });

  test('AC2 & AC3: reactively updates Bs equivalents, displays custom indicator, and restores defaults', async ({
    page,
  }) => {
    await page.goto(server.url, { waitUntil: 'networkidle' });

    await page.getByRole('button', { name: 'Configurar parámetros' }).click();
    const utInput = page.locator('input[name="utValueBs"]');

    // Update UT to 50
    await utInput.fill('50');

    const header = page.getByRole('banner');
    const summaryBar = page.getByRole('region', { name: 'Resumen de parámetros fiscales' });

    await expect(summaryBar).toContainText('Bs. 50,00');
    await expect(summaryBar).toContainText('774 UT · Bs. 38.700,00');
    await expect(summaryBar).toContainText('Parámetros personalizados');
    await expect(header).toContainText('Parámetros personalizados');

    // Update UT to decimal 43,5
    await utInput.fill('43,5');
    await expect(summaryBar).toContainText('Bs. 43,50');
    await expect(summaryBar).toContainText('774 UT · Bs. 33.669,00');

    // Restore defaults from drawer footer
    await page.getByRole('button', { name: 'Restaurar valores oficiales' }).click();

    await expect(utInput).toHaveValue('43');
    await expect(summaryBar).toContainText('Bs. 43,00');
    await expect(summaryBar).toContainText('774 UT · Bs. 33.282,00');
    await expect(summaryBar).toContainText('Valores oficiales');
    await expect(summaryBar).not.toContainText('Parámetros personalizados');
    await expect(header).not.toContainText('Parámetros personalizados');
  });

  test('AC4: displays clear inline validation errors without emitting NaN or Infinity', async ({
    page,
  }) => {
    await page.goto(server.url, { waitUntil: 'networkidle' });

    await page.getByRole('button', { name: 'Configurar parámetros' }).click();

    // Invalid UT = 0
    await page.locator('input[name="utValueBs"]').fill('0');
    await expect(page.getByText('El valor de la UT debe ser mayor a 0.')).toBeVisible();

    // Invalid rate > 100%
    await page.locator('input[name="bracket-1-rate"]').fill('120');
    await expect(page.getByText('La tasa debe estar entre 0% y 100%.')).toBeVisible();

    // Disordered upper bound (800 <= 1000) on bracket 2
    await page.locator('input[name="bracket-2-upper"]').fill('800');
    await expect(
      page.getByText('El límite superior debe ser mayor al límite inferior.'),
    ).toBeVisible();

    // Alert banner indicates invalid values are not applied
    await expect(page.getByText('Revisa los campos marcados')).toBeVisible();

    // No NaN or Infinity anywhere in the document (including open shadow roots)
    const hasInvalidNumericText = await page.evaluate(() => {
      const collectText = (root: ParentNode): string => {
        let text = '';
        for (const node of root.childNodes) {
          if (node.nodeType === Node.TEXT_NODE) {
            text += ` ${node.textContent ?? ''}`;
          } else if (node instanceof HTMLElement) {
            if (node.shadowRoot) {
              text += ` ${collectText(node.shadowRoot)}`;
            }
            text += ` ${collectText(node)}`;
          }
        }
        return text;
      };
      const allText = collectText(document.body);
      return /\b(NaN|Infinity)\b/.test(allText);
    });

    expect(hasInvalidNumericText).toBe(false);

    // Effective summary bar stays on safe valid Bs. 43,00
    const summaryBar = page.getByRole('region', { name: 'Resumen de parámetros fiscales' });
    await expect(summaryBar).toContainText('Bs. 43,00');
    await expect(summaryBar).toContainText('Valores con error');
  });

  test('renders drawer cleanly at 360x800 and 1280x800 with zero overflow and closes via Escape and Cerrar', async ({
    page,
  }) => {
    for (const viewport of [
      { width: 360, height: 800 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto(server.url, { waitUntil: 'networkidle' });

      await page.getByRole('button', { name: 'Configurar parámetros' }).click();
      await expect(page.getByRole('heading', { name: 'Parámetros fiscales' })).toBeVisible();

      const overflow = await page.evaluate(() => ({
        docOverflow: document.documentElement.scrollWidth > window.innerWidth,
      }));
      expect(
        overflow.docOverflow,
        `Unexpected horizontal overflow at ${viewport.width}x${viewport.height}`,
      ).toBe(false);

      // Close via Escape
      await page.keyboard.press('Escape');
      await expect(page.getByRole('heading', { name: 'Parámetros fiscales' })).not.toBeVisible();

      // Re-open and close via Cerrar button
      await page.getByRole('button', { name: 'Configurar parámetros' }).click();
      await expect(page.getByRole('heading', { name: 'Parámetros fiscales' })).toBeVisible();
      await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Parámetros fiscales' })).not.toBeVisible();
    }
  });
});
