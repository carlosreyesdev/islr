import { describe, expect, it } from 'vitest';
import {
  type BcvRateSeries,
  evaluateIslrSimulation,
  OFFICIAL_FISCAL_PARAMETERS,
  utToBs,
} from './index';

const SAMPLE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-10T12:00:00.000Z',
  points: [
    { date: '2026-01-15', rateBs: 55.25 },
    { date: '2026-02-20', rateBs: 60.5 },
    { date: '2026-03-06', rateBs: 65.0 },
  ],
};

describe('evaluateIslrSimulation (headless engine facade)', () => {
  it('computes a complete Tarifa N° 1 simulation from plain numeric Bs inputs with zero UI drafts', () => {
    // 2,524 UT (Bs. 108,532.00) -> 1,750 UT taxable (Bracket 3: 12%, sub 75) -> 135 UT tariff
    // 2 dependents -> 30 UT rebates -> 105 UT fiscal tax (Bs. 4,515.00)
    // Bs. 1,000.00 withholdings -> Bs. 3,515.00 payable
    const output = evaluateIslrSimulation({
      globalReferenceRateBs: 65,
      income: {
        amount: utToBs(2524, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
        currency: 'Bs',
      },
      dependentCount: 2,
      credits: {
        withholdings: { amount: 1000, currency: 'Bs' },
      },
    });

    expect(output.result.annualNetEnrichmentBs).toBe(108532);
    expect(output.result.annualNetEnrichmentUt).toBe(2524);
    expect(output.result.taxableEnrichmentUt).toBe(1750);
    expect(output.result.matchedBracket?.id).toBe(3);
    expect(output.result.taxPerTariffUt).toBe(135);
    expect(output.result.appliedRebatesUt).toBe(30);
    expect(output.result.fiscalYearTaxUt).toBe(105);
    expect(output.result.fiscalYearTaxBs).toBe(4515);
    expect(output.result.outcome).toBe('tax-payable');
    expect(output.result.taxPayableBs).toBe(3515);
    expect(output.comparison.activeRegime).toBe('single');
    expect(output.breakdown.steps).toHaveLength(8);
    expect(output.breakdown.rates.effectiveRatePercent).toBe(4.16);
    expect(output.breakdown.rates.marginalRatePercent).toBe(12);
    expect(output.breakdown.rates.nextBracketMargin?.remainingUt).toBe(250);
    expect(output.breakdown.reconciliation.finalBalanceDiffBs).toBe(0);
    expect(output.warnings).toEqual([]);
  });

  it('consolidates mixed Bs and dated USD entries using historical BCV lookup (exact + prior business day)', () => {
    const output = evaluateIslrSimulation({
      bcvSeries: SAMPLE_BCV_SERIES,
      income: {
        entries: [
          { id: 'salary', description: 'Sueldo', amount: 20000, currency: 'Bs' },
          {
            id: 'jan',
            description: 'Freelance Ene',
            amount: 1000,
            currency: 'USD',
            date: '2026-01-15',
          },
          // 2026-02-22 (Sunday) falls back to prior business day 2026-02-20 (60.50)
          {
            id: 'feb',
            description: 'Freelance Feb',
            amount: 500,
            currency: 'USD',
            date: '2026-02-22',
          },
        ],
      },
    });

    expect(output.referenceRate).toEqual({
      rateBs: 65,
      source: 'bcv-official',
      effectiveDate: '2026-03-06',
    });
    expect(output.income.entries[1]?.rateSource).toBe('bcv-official');
    expect(output.income.entries[1]?.amountBs).toBe(55250);
    expect(output.income.entries[2]?.rateSource).toBe('bcv-prior-business-day');
    expect(output.income.entries[2]?.rateEffectiveDate).toBe('2026-02-20');
    expect(output.income.entries[2]?.amountBs).toBe(30250);
    expect(output.income.totalBs).toBe(105500);
    expect(output.income.directBsTotal).toBe(20000);
    expect(output.income.convertedUsdTotalBs).toBe(85500);
    expect(output.income.originalUsdTotal).toBe(1500);
    expect(output.income.hasErrors).toBe(false);
  });

  it('applies Art. 59 housing caps, automatically selects itemized when optimal, and flags suboptimal manual selection', () => {
    const incomeBs = utToBs(2774, OFFICIAL_FISCAL_PARAMETERS.utValueBs);

    const autoOutput = evaluateIslrSimulation({
      income: { amount: incomeBs, currency: 'Bs' },
      deductions: {
        regimeSelection: 'auto',
        education: { amount: utToBs(600, 43), currency: 'Bs' },
        housing: { type: 'rent', amount: utToBs(1200, 43), currency: 'Bs' }, // capped at 800 UT
      },
    });

    expect(autoOutput.deductions.totals.housing.isCapped).toBe(true);
    expect(autoOutput.deductions.totals.housing.allowedUt).toBe(800);
    expect(autoOutput.deductions.totals.housing.excessUt).toBe(400);
    expect(autoOutput.deductions.totals.totalAllowedUt).toBe(1400);
    expect(autoOutput.comparison.optimalRegime).toBe('itemized');
    expect(autoOutput.comparison.activeRegime).toBe('itemized');
    expect(autoOutput.comparison.savingsBs).toBeGreaterThan(0);

    const manualSingleOutput = evaluateIslrSimulation({
      income: { amount: incomeBs, currency: 'Bs' },
      deductions: {
        regimeSelection: 'single',
        education: { amount: utToBs(600, 43), currency: 'Bs' },
        housing: { type: 'rent', amount: utToBs(1200, 43), currency: 'Bs' },
      },
    });

    expect(manualSingleOutput.comparison.activeRegime).toBe('single');
    expect(manualSingleOutput.comparison.isSuboptimalManualSelection).toBe(true);
    expect(manualSingleOutput.warnings).toContainEqual({
      code: 'suboptimal-manual-regime',
      detail: 'itemized',
    });
  });

  it('supports Art. 77 gross income overrides, partial fiscal parameter overrides, and produces JSON-serializable output', () => {
    const output = evaluateIslrSimulation({
      fiscalParameters: { utValueBs: 50, fiscalYear: 2027 },
      income: { amount: 40000, currency: 'Bs' }, // 800 UT (< 1,000 UT net threshold)
      annualGrossIncomeOverride: { amount: 80000, currency: 'Bs' }, // 1,600 UT (> 1,500 UT gross threshold)
    });

    expect(output.fiscalParameters.utValueBs).toBe(50);
    expect(output.fiscalParameters.fiscalYear).toBe(2027);
    expect(output.result.filingObligation.isMandatory).toBe(true);
    expect(output.result.filingObligation.reason).toBe('mandatory-gross');

    // Verify full output round-trips cleanly through JSON (MCP/API/CLI readiness)
    const serialized = JSON.stringify(output);
    const parsed = JSON.parse(serialized) as typeof output;
    expect(parsed.result.fiscalYear).toBe(2027);
    expect(parsed.result.filingObligation.reason).toBe('mandatory-gross');
  });

  it('emits structured warnings when gross income override is lower than net income or USD rate is missing', () => {
    const output = evaluateIslrSimulation({
      income: { amount: 1000, currency: 'USD', date: '2026-01-15' },
      annualGrossIncomeOverride: { amount: 100, currency: 'Bs' },
    });

    expect(output.income.hasErrors).toBe(true);
    expect(output.warnings.some((w) => w.code === 'invalid-field')).toBe(true);

    const grossBelowNet = evaluateIslrSimulation({
      income: { amount: 50000, currency: 'Bs' },
      annualGrossIncomeOverride: { amount: 25000, currency: 'Bs' },
    });

    expect(grossBelowNet.warnings).toContainEqual({
      code: 'gross-income-below-net',
      field: 'annualGrossIncomeOverride',
    });
  });
});
