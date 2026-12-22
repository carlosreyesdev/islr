import { describe, expect, it } from 'vitest';
import {
  type BcvRatePoint,
  evaluateIslrSimulation,
  OFFICIAL_FISCAL_PARAMETERS,
  utToBs,
} from './index.js';

const TEST_UT_BS = 1000;
const TEST_PARAMS = Object.freeze({
  utValueBs: TEST_UT_BS,
});

const UNSORTED_BCV_RATES: readonly BcvRatePoint[] = Object.freeze([
  Object.freeze({ date: '2026-03-06', currency: 'USD', rateBs: 65.0 }),
  Object.freeze({ date: '2026-01-15', currency: 'USD', rateBs: 55.25 }),
  Object.freeze({ date: '2026-02-20', currency: 'USD', rateBs: 60.5 }),
]);

describe('evaluateIslrSimulation — reformed ISLR', () => {
  it('computes a complete Tarifa N° 1 simulation from plain numeric Bs inputs', () => {
    // 20,000 UT -> single regime: 20,000 * 14% - 1,736 = 1,064 UT
    // Bs. 1,064,000.00 tax - Bs. 100,000.00 withholdings = Bs. 964,000.00 payable
    const output = evaluateIslrSimulation({
      fiscalParameters: TEST_PARAMS,
      globalReferenceRateBs: 65,
      income: {
        amount: utToBs(20000, TEST_UT_BS),
        currency: 'Bs',
      },
      credits: {
        withholdings: { amount: 100000, currency: 'Bs' },
      },
    });

    expect(output.fiscalParameters.fiscalYear).toBe(2027);
    expect(output.result.annualNetEnrichmentUt).toBe(20000);
    expect(output.result.appliedDeductionUt).toBe(0);
    expect(output.result.taxableEnrichmentUt).toBe(20000);
    expect(output.result.matchedBracket?.id).toBe(4);
    expect(output.result.taxPerTariffUt).toBe(1064);
    expect(output.result.fiscalYearTaxUt).toBe(1064);
    expect(output.result.fiscalYearTaxBs).toBe(1064000);
    expect(output.result.outcome).toBe('tax-payable');
    expect(output.result.taxPayableBs).toBe(964000);
    expect(output.comparison.activeRegime).toBe('single');
    expect(output.breakdown.steps).toHaveLength(7);
    expect(output.breakdown.rates.effectiveRatePercent).toBe(5.32);
    expect(output.breakdown.rates.marginalRatePercent).toBe(14);
    expect(output.breakdown.rates.nextBracketMargin?.remainingUt).toBe(6600);
    expect(output.breakdown.reconciliation.finalBalanceDiffBs).toBe(0);
    expect(output.warnings).toEqual([]);
  });

  it('normalizes unsorted caller-provided BCV rate lists and consolidates mixed Bs/USD entries', () => {
    const output = evaluateIslrSimulation({
      fiscalParameters: TEST_PARAMS,
      bcvRates: UNSORTED_BCV_RATES,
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

  it('applies Art. 57 caps, selects detailed deductions when optimal, and flags suboptimal manual selection', () => {
    const incomeBs = utToBs(20000, TEST_UT_BS);

    const autoOutput = evaluateIslrSimulation({
      fiscalParameters: TEST_PARAMS,
      globalReferenceRateBs: 65,
      income: { amount: incomeBs, currency: 'Bs' },
      deductions: {
        regimeSelection: 'auto',
        education: { amount: utToBs(3000, TEST_UT_BS), currency: 'Bs' }, // capped 2,730
        housing: { type: 'rent', amount: utToBs(4000, TEST_UT_BS), currency: 'Bs' }, // capped 2,730
      },
    });

    expect(autoOutput.deductions.totals.education.isCapped).toBe(true);
    expect(autoOutput.deductions.totals.education.allowedUt).toBe(2730);
    expect(autoOutput.deductions.totals.housing.isCapped).toBe(true);
    expect(autoOutput.deductions.totals.housing.allowedUt).toBe(2730);
    expect(autoOutput.deductions.totals.totalAllowedUt).toBe(5460);
    expect(autoOutput.comparison.optimalRegime).toBe('itemized');
    expect(autoOutput.comparison.activeRegime).toBe('itemized');
    expect(autoOutput.comparison.savingsBs).toBeGreaterThan(0);
    expect(autoOutput.result.taxableEnrichmentUt).toBe(14540);
    expect(autoOutput.result.taxPerTariffUt).toBe(412.6);

    const manualSingleOutput = evaluateIslrSimulation({
      fiscalParameters: TEST_PARAMS,
      globalReferenceRateBs: 65,
      income: { amount: incomeBs, currency: 'Bs' },
      deductions: {
        regimeSelection: 'single',
        education: { amount: utToBs(3000, TEST_UT_BS), currency: 'Bs' },
        housing: { type: 'rent', amount: utToBs(4000, TEST_UT_BS), currency: 'Bs' },
      },
    });

    expect(manualSingleOutput.comparison.activeRegime).toBe('single');
    expect(manualSingleOutput.comparison.isSuboptimalManualSelection).toBe(true);
    expect(manualSingleOutput.warnings).toContainEqual({
      code: 'suboptimal-manual-regime',
      detail: 'itemized',
    });
  });

  it('applies the 50% gross income global cap and the catastrophic health regime', () => {
    const grossCapped = evaluateIslrSimulation({
      fiscalParameters: TEST_PARAMS,
      globalReferenceRateBs: 65,
      income: { amount: utToBs(10000, TEST_UT_BS), currency: 'Bs' },
      annualGrossIncomeOverride: { amount: utToBs(12000, TEST_UT_BS), currency: 'Bs' },
      deductions: {
        regimeSelection: 'itemized',
        health: { amount: utToBs(8000, TEST_UT_BS), currency: 'Bs' },
      },
    });

    expect(grossCapped.deductions.totals.isGlobalCapLimitedByGrossIncome).toBe(true);
    expect(grossCapped.deductions.totals.globalCapUt).toBe(6000);
    expect(grossCapped.deductions.totals.totalAllowedUt).toBe(6000);
    expect(grossCapped.warnings).toEqual([]);

    const catastrophic = evaluateIslrSimulation({
      fiscalParameters: TEST_PARAMS,
      globalReferenceRateBs: 65,
      income: { amount: utToBs(20000, TEST_UT_BS), currency: 'Bs' },
      annualGrossIncomeOverride: { amount: utToBs(60000, TEST_UT_BS), currency: 'Bs' },
      deductions: {
        regimeSelection: 'itemized',
        health: { amount: utToBs(20000, TEST_UT_BS), currency: 'Bs' },
        catastrophicHealth: true,
      },
    });

    expect(catastrophic.deductions.totals.health.capUt).toBe(25200);
    expect(catastrophic.deductions.totals.globalCapUt).toBe(25200);
    expect(catastrophic.deductions.totals.totalAllowedUt).toBe(20000);
  });

  it('supports filing obligation by 8.400 UT net threshold, partial parameter overrides, and JSON round-trip', () => {
    const output = evaluateIslrSimulation({
      fiscalParameters: { utValueBs: 50, fiscalYear: 2028 },
      income: { amount: 500000, currency: 'Bs' }, // 10,000 UT > 8,400 UT
    });

    expect(output.fiscalParameters.utValueBs).toBe(50);
    expect(output.fiscalParameters.fiscalYear).toBe(2028);
    expect(output.result.filingObligation.isMandatory).toBe(true);
    expect(output.result.filingObligation.reason).toBe('mandatory-net');

    const serialized = JSON.stringify(output);
    const parsed = JSON.parse(serialized) as typeof output;
    expect(parsed.result.fiscalYear).toBe(2028);
    expect(parsed.result.filingObligation.reason).toBe('mandatory-net');

    // Gross income override does not create a filing obligation by itself under Art. 75
    const belowThreshold = evaluateIslrSimulation({
      fiscalParameters: { utValueBs: 50 },
      income: { amount: 10000, currency: 'Bs' }, // 200 UT
      annualGrossIncomeOverride: { amount: 200000, currency: 'Bs' }, // 4,000 UT
    });
    expect(belowThreshold.result.filingObligation.isMandatory).toBe(false);
    expect(belowThreshold.result.filingObligation.reason).toBe('below-threshold');
  });

  it('emits structured warnings for gross override below net and invalid fields', () => {
    const output = evaluateIslrSimulation({
      fiscalParameters: TEST_PARAMS,
      income: { amount: 1000, currency: 'USD', date: '2026-01-15' },
      annualGrossIncomeOverride: { amount: 100, currency: 'Bs' },
    });

    expect(output.income.hasErrors).toBe(true);
    expect(output.warnings.some((w) => w.code === 'invalid-field')).toBe(true);

    const grossBelowNet = evaluateIslrSimulation({
      fiscalParameters: TEST_PARAMS,
      income: { amount: 50000, currency: 'Bs' },
      annualGrossIncomeOverride: { amount: 25000, currency: 'Bs' },
    });

    expect(grossBelowNet.warnings).toContainEqual({
      code: 'gross-income-below-net',
      field: 'annualGrossIncomeOverride',
    });
  });

  it('adds Art. 31 labor income exclusions to net enrichment and exposes the labor breakdown', () => {
    const output = evaluateIslrSimulation({
      fiscalParameters: TEST_PARAMS,
      globalReferenceRateBs: 65,
      income: { amount: 0, currency: 'Bs' },
      laborIncome: {
        regularPermanent: { amount: utToBs(9000, TEST_UT_BS), currency: 'Bs' },
        accidentalNonPermanent: { amount: utToBs(1000, TEST_UT_BS), currency: 'Bs' },
        yearEndBonus: { amount: utToBs(3000, TEST_UT_BS), currency: 'Bs' },
      },
    });

    // Regular 9,000 UT + accidental 1,000 UT (fully taxable: no room left) +
    // bonus excess 750 UT (25% of regular = 2,250 UT exempt) = 10,750 UT taxable
    expect(output.labor.hasEnteredAmount).toBe(true);
    expect(output.labor.breakdown.accidentalTaxableUt).toBe(1000);
    expect(output.labor.breakdown.yearEndBonusExemptUt).toBe(2250);
    expect(output.labor.breakdown.yearEndBonusTaxableUt).toBe(750);
    expect(output.labor.totalTaxableUt).toBe(10750);
    expect(output.income.totalBs).toBe(utToBs(10750, TEST_UT_BS));
    expect(output.result.annualNetEnrichmentUt).toBe(10750);
    expect(output.result.taxPerTariffUt).toBe(94);
    expect(output.result.filingObligation.isMandatory).toBe(true);
  });

  it('exposes reformed official defaults', () => {
    expect(OFFICIAL_FISCAL_PARAMETERS.fiscalYear).toBe(2027);
    expect(OFFICIAL_FISCAL_PARAMETERS.filingThresholdNetUt).toBe(8400);
    expect(OFFICIAL_FISCAL_PARAMETERS.exemptBaseUt).toBe(8400);
  });
});
