import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { type StaticServerHandle, startStaticServer } from './helpers/static-server';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BCV_TODAY_URL = 'https://bcv.today/api/v1/history.json';
const DOLARAPI_URL = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial';

const MOCK_BCV_RATES = [
  { date: '2026-01-15', effective_date: '2026-01-15', USD: 60.0 },
  { date: '2026-02-13', effective_date: '2026-02-13', USD: 62.5 },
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

async function setTheme(page: Page, target: 'dark' | 'light') {
  const current = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  if (current !== target) {
    await page.getByRole('button', { name: /Cambiar a modo/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', target);
  }
}

let server: StaticServerHandle;

test.beforeAll(async () => {
  server = await startStaticServer(DIST_DIR, '/');
});

test.afterAll(async () => {
  await server.close();
});

test.describe('US-010: End-to-end UX/UI visual polish, information architecture, and form-heavy flows', () => {
  test('above-the-fold workspace visibility and non-clipped focal summary on 1280x800 and 1280x900', async ({
    page,
  }) => {
    await mockBcvRates(page);

    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 1280, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto(server.url, { waitUntil: 'networkidle' });

      const metrics = await page.evaluate(() => {
        const incomeHeading = document.getElementById('income-section-heading');
        const amountInput = Array.from(document.querySelectorAll('cr-input')).find(
          (el) => (el as HTMLElement & { name?: string }).name === 'lumpSumAmount',
        );
        const summaryAside = document.querySelector(
          'aside[aria-label="Resumen del cálculo de ISLR"]',
        );
        const summaryHero = summaryAside?.querySelector('[data-outcome]');
        const quickJump = summaryAside?.querySelector('cr-link');

        return {
          vh: window.innerHeight,
          vw: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          incomeHeadingTop: incomeHeading?.getBoundingClientRect().top ?? 9999,
          amountInputBottom: amountInput?.getBoundingClientRect().bottom ?? 9999,
          summaryHeroBottom: summaryHero?.getBoundingClientRect().bottom ?? 9999,
          summaryHeight: summaryAside?.getBoundingClientRect().height ?? 9999,
          quickJumpPresent: Boolean(quickJump),
        };
      });

      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.vw);
      expect(metrics.incomeHeadingTop).toBeLessThan(metrics.vh);
      expect(metrics.amountInputBottom).toBeLessThan(metrics.vh);
      expect(metrics.summaryHeroBottom).toBeLessThan(metrics.vh);
      expect(metrics.quickJumpPresent).toBe(true);
      // Sticky card fits tightly within viewport bounds (with overflow-y scroll safety on short screens)
      expect(metrics.summaryHeight).toBeLessThanOrEqual(metrics.vh + 32);
    }
  });

  test('dense real-world dataset (12 mixed Bs/USD rows, million-Bs totals, housing cap, custom UT, dependents) has zero overflow or clipping across 360px, 768px, and 1280px', async ({
    page,
  }) => {
    await mockBcvRates(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(server.url, { waitUntil: 'networkidle' });

    // 1. Customize UT so custom parameter badge + warnings are active
    await page.getByRole('button', { name: 'Configurar parámetros' }).click();
    await page.locator('input[name="utValueBs"]').fill('45');
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    // 2. Switch to Itemized mode and populate 12 mixed Bs/USD monthly rows totaling > Bs. 125.000.000,00
    await page.getByRole('radio', { name: 'Ingresos detallados' }).click();
    const addButton = page.getByRole('button', { name: 'Agregar ingreso' });
    for (let i = 1; i < 12; i++) {
      await addButton.click();
    }

    for (let i = 0; i < 12; i++) {
      const entryRow = page.locator(`article[aria-label="Registro de ingreso ${i + 1}"]`);
      const desc = page.locator(`input[name="entry-${i}-description"]`);
      await desc.fill(`Honorarios mes ${i + 1} 2026`);
      const amount = page.locator(`input[name="entry-${i}-amount"]`);
      if (i % 2 === 0) {
        await entryRow.getByRole('radio', { name: 'Bs' }).click();
        await amount.fill('20000000');
      } else {
        await entryRow.getByRole('radio', { name: 'USD' }).click();
        await amount.fill('25000');
      }
    }

    // Confirm multi-million Bs total rendered cleanly (6 × 20M Bs + 6 × 25k USD × 66 = 129.9M Bs)
    await expect(page.getByTestId('income-total-bs')).toContainText('Bs. 129.900.000,00');

    // 3. Activate capped housing mortgage deduction (exceeding 1.000 UT cap)
    await page.getByRole('radio', { name: /Intereses de préstamo hipotecario/i }).click();
    await page.locator('input[name="mortgage-amount"]').fill('95000');
    await expect(page.getByTestId('housing-deduction-block')).toContainText('Tope legal aplicado');

    // 4. Add dependents & save simulation with a long name to test History drawer at 360px
    await page.locator('input[name="dependentCount"]').fill('4');
    await page.getByRole('button', { name: 'Guardar simulación' }).click();
    await page
      .locator('input[name="simulationName"]')
      .fill('Escenario anual completo 2026 con ingresos mixtos multimillonarios');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();

    // 5. Inspect layout geometry at 360px, 768px, and 1280px
    for (const viewport of [
      { width: 360, height: 800 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(viewport);

      const layoutAudit = await page.evaluate(() => {
        const vw = window.innerWidth;
        const scrollWidth = document.documentElement.scrollWidth;

        const checkContainer = (selector: string) => {
          const el = document.querySelector(selector);
          if (!el) {
            return { found: false, overflowsRight: false, right: 0, vw };
          }
          const rect = el.getBoundingClientRect();
          let maxChildRight = rect.right;
          for (const child of el.querySelectorAll('span, dd, dt, p')) {
            const cRect = child.getBoundingClientRect();
            if (cRect.width > 0 && cRect.right > maxChildRight) {
              maxChildRight = cRect.right;
            }
          }
          return {
            found: true,
            overflowsRight: maxChildRight > vw + 1 || rect.right > vw + 1,
            right: Math.round(maxChildRight),
            vw,
          };
        };

        const depInputHost = Array.from(document.querySelectorAll('cr-input')).find(
          (el) => (el as HTMLElement & { name?: string }).name === 'dependentCount',
        );
        const depNativeInput = depInputHost?.shadowRoot?.querySelector('input');
        const incButton = Array.from(document.querySelectorAll('cr-icon-button')).find(
          (el) => (el as HTMLElement & { label?: string }).label === 'Agregar carga familiar',
        );
        const depRect = depNativeInput?.getBoundingClientRect();
        const incRect = incButton?.getBoundingClientRect();
        const stepperVerticalDelta =
          depRect && incRect ? Math.abs(Math.round(depRect.top - incRect.top)) : 999;

        return {
          vw,
          scrollWidth,
          toolbar: checkContainer('[data-testid="simulation-toolbar"]'),
          fiscalBar: checkContainer('section[aria-label="Resumen de parámetros fiscales"]'),
          stepNav: checkContainer('[data-testid="workspace-step-nav"]'),
          incomeTotals: checkContainer('section[aria-label="Totales consolidados de ingresos"]'),
          firstEntryRow: checkContainer('article[aria-label="Registro de ingreso 1"]'),
          dependentsBar: checkContainer('[data-testid="dependents-summary-bar"]'),
          stepperVerticalDelta,
        };
      });

      expect(layoutAudit.scrollWidth, `viewport ${viewport.width}px`).toBeLessThanOrEqual(
        layoutAudit.vw,
      );
      expect(layoutAudit.toolbar.overflowsRight, `toolbar ${viewport.width}px`).toBe(false);
      expect(layoutAudit.fiscalBar.overflowsRight, `fiscalBar ${viewport.width}px`).toBe(false);
      expect(layoutAudit.stepNav.overflowsRight, `stepNav ${viewport.width}px`).toBe(false);
      expect(layoutAudit.incomeTotals.overflowsRight, `incomeTotals ${viewport.width}px`).toBe(
        false,
      );
      expect(layoutAudit.firstEntryRow.overflowsRight, `entryRow ${viewport.width}px`).toBe(false);
      expect(layoutAudit.dependentsBar.overflowsRight, `dependentsBar ${viewport.width}px`).toBe(
        false,
      );
      expect(
        layoutAudit.stepperVerticalDelta,
        `stepper alignment at ${viewport.width}px`,
      ).toBeLessThanOrEqual(16);
    }

    // 6. Verify History drawer cards have zero right-edge overflow at 360px
    await page.setViewportSize({ width: 360, height: 800 });
    await page.getByRole('button', { name: /Historial \(1\)/ }).click();
    await expect(page.getByTestId('history-item-card')).toBeVisible();

    const historyOverflow = await page.evaluate(() => {
      const vw = window.innerWidth;
      const card = document.querySelector('[data-testid="history-item-card"]');
      if (!card) return true;
      for (const el of card.querySelectorAll('h3, span')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.right > vw + 1) return true;
      }
      return card.getBoundingClientRect().right > vw + 1;
    });
    expect(historyOverflow).toBe(false);
  });

  test('sequential step navigation focuses target sections and FiscalParametersDrawer accordion folds/expands cleanly while preserving values & errors', async ({
    page,
  }) => {
    await mockBcvRates(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(server.url, { waitUntil: 'networkidle' });

    const stepNav = page.getByTestId('workspace-step-nav');
    await expect(stepNav).toBeVisible();

    const stepTargets: Array<{ name: RegExp; id: string }> = [
      { name: /Ingresos/i, id: 'seccion-ingresos' },
      { name: /Desgravámenes/i, id: 'seccion-desgravamenes' },
      { name: /Rebajas y créditos/i, id: 'seccion-rebajas' },
      { name: /Desglose y Tarifa N° 1/i, id: 'desglose-calculo' },
    ];

    for (const step of stepTargets) {
      await stepNav.getByRole('link', { name: step.name }).click();
      await expect.poll(() => page.evaluate(() => document.activeElement?.id ?? '')).toBe(step.id);
    }

    // Open FiscalParametersDrawer -> verify all 3 accordion groups are open by default
    await page.getByRole('button', { name: 'Configurar parámetros' }).click();
    const utGroup = page.getByTestId('fiscal-group-ut');
    const deductionsGroup = page.getByTestId('fiscal-group-deductions');
    const bracketsGroup = page.getByTestId('fiscal-group-brackets');

    await expect(utGroup).toHaveAttribute('open', '');
    await expect(deductionsGroup).toHaveAttribute('open', '');
    await expect(bracketsGroup).toHaveAttribute('open', '');

    // Trigger a validation error, collapse & re-expand, and confirm value + error persist
    await page.locator('input[name="utValueBs"]').fill('0');
    await expect(page.getByText('Revisa los campos marcados')).toBeVisible();

    await page.getByRole('button', { name: 'Unidad Tributaria y umbrales de declaración' }).click();
    await expect(utGroup).not.toHaveAttribute('open', '');

    await page.getByRole('button', { name: 'Unidad Tributaria y umbrales de declaración' }).click();
    await expect(utGroup).toHaveAttribute('open', '');
    await expect(page.locator('input[name="utValueBs"]')).toHaveValue('0');
    await expect(page.getByText('Revisa los campos marcados')).toBeVisible();
  });

  test('dual-theme WCAG 2.1 AA parity across mobile (360px), tablet (768px), and desktop (1280px) in empty, populated/cap-warning, and drawer states', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await mockBcvRates(page);

    for (const theme of ['dark', 'light'] as const) {
      for (const viewport of [
        { width: 360, height: 800 },
        { width: 768, height: 1024 },
        { width: 1280, height: 800 },
      ]) {
        await page.setViewportSize(viewport);
        await page.goto(server.url, { waitUntil: 'networkidle' });
        await setTheme(page, theme);

        // Empty state audit
        await runWcagAaAudit(page, `empty-${theme}-${viewport.width}`);

        // Populated + cap warning state audit
        await page.locator('input[name="lumpSumAmount"]').fill('500000');
        await page.getByRole('radio', { name: /Alquiler de vivienda principal/i }).click();
        await page.locator('input[name="rent-amount"]').fill('80000');
        await page.locator('input[name="dependentCount"]').fill('2');
        await runWcagAaAudit(page, `populated-${theme}-${viewport.width}`);
      }

      // Drawer states audit at desktop
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.getByRole('button', { name: 'Configurar parámetros' }).click();
      await runWcagAaAudit(page, `fiscal-drawer-${theme}`);
      await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

      await page.getByRole('button', { name: /^Historial/ }).click();
      await runWcagAaAudit(page, `history-drawer-${theme}`);
      await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    }
  });
});
