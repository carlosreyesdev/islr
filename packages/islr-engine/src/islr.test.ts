import { describe, expect, it } from 'vitest';
import { createDefaultFiscalParameters, OFFICIAL_FISCAL_PARAMETERS } from './fiscal-parameters.js';
import {
  calculateIslr,
  clampDependentCount,
  computeTaxRebates,
  evaluateFilingObligation,
  MAX_DEPENDENTS,
  MIN_DEPENDENTS,
  matchTarifa1Bracket,
} from './islr.js';
import { utToBs } from './numeric.js';

const ZERO_CREDITS = Object.freeze({
  withholdingsBs: 0,
  advancesBs: 0,
  priorCreditsBs: 0,
});

describe('clampDependentCount and computeTaxRebates', () => {
  it('clamps dependent counts to [MIN_DEPENDENTS, MAX_DEPENDENTS] and guards non-finite inputs', () => {
    expect(clampDependentCount(-5)).toBe(MIN_DEPENDENTS);
    expect(clampDependentCount(3.9)).toBe(3);
    expect(clampDependentCount(999)).toBe(MAX_DEPENDENTS);
    expect(clampDependentCount(Number.NaN)).toBe(MIN_DEPENDENTS);
  });

  it('computes personal and dependent rebates in UT and Bs', () => {
    const rebates = computeTaxRebates(OFFICIAL_FISCAL_PARAMETERS, 3);
    expect(rebates.dependentCount).toBe(3);
    expect(rebates.personalRebateUt).toBe(10);
    expect(rebates.dependentRebateUt).toBe(30);
    expect(rebates.totalRebatesUt).toBe(40);
    expect(rebates.totalRebatesBs).toBe(1720);
  });
});

describe('matchTarifa1Bracket', () => {
  const { brackets } = OFFICIAL_FISCAL_PARAMETERS;

  it('returns null for zero, negative, or non-finite taxable enrichment', () => {
    expect(matchTarifa1Bracket(0, brackets)).toBeNull();
    expect(matchTarifa1Bracket(-10, brackets)).toBeNull();
    expect(matchTarifa1Bracket(Number.NaN, brackets)).toBeNull();
    expect(matchTarifa1Bracket(100, [])).toBeNull();
  });

  it('matches exact legal half-open boundaries (lowerBoundUt, upperBoundUt] across all 8 brackets', () => {
    expect(matchTarifa1Bracket(0.01, brackets)?.id).toBe(1);
    expect(matchTarifa1Bracket(1000, brackets)?.id).toBe(1);
    expect(matchTarifa1Bracket(1000.01, brackets)?.id).toBe(2);
    expect(matchTarifa1Bracket(1500, brackets)?.id).toBe(2);
    expect(matchTarifa1Bracket(1500.01, brackets)?.id).toBe(3);
    expect(matchTarifa1Bracket(2000, brackets)?.id).toBe(3);
    expect(matchTarifa1Bracket(2000.01, brackets)?.id).toBe(4);
    expect(matchTarifa1Bracket(2500, brackets)?.id).toBe(4);
    expect(matchTarifa1Bracket(2500.01, brackets)?.id).toBe(5);
    expect(matchTarifa1Bracket(3000, brackets)?.id).toBe(5);
    expect(matchTarifa1Bracket(3000.01, brackets)?.id).toBe(6);
    expect(matchTarifa1Bracket(4000, brackets)?.id).toBe(6);
    expect(matchTarifa1Bracket(4000.01, brackets)?.id).toBe(7);
    expect(matchTarifa1Bracket(6000, brackets)?.id).toBe(7);
    expect(matchTarifa1Bracket(6000.01, brackets)?.id).toBe(8);
    expect(matchTarifa1Bracket(50000, brackets)?.id).toBe(8);
  });
});

describe('evaluateFilingObligation (Art. 77)', () => {
  it('classifies no-income, below-threshold, mandatory-net, mandatory-gross, and mandatory-both', () => {
    expect(evaluateFilingObligation(0, 0, 1000, 1500)).toMatchObject({
      isMandatory: false,
      reason: 'no-income',
    });

    expect(evaluateFilingObligation(1000, 1500, 1000, 1500)).toMatchObject({
      isMandatory: false,
      reason: 'below-threshold',
    });

    expect(evaluateFilingObligation(1000.01, 1000.01, 1000, 1500)).toMatchObject({
      isMandatory: true,
      reason: 'mandatory-net',
      exceedsNetThreshold: true,
      exceedsGrossThreshold: false,
    });

    expect(evaluateFilingObligation(900, 1500.01, 1000, 1500)).toMatchObject({
      isMandatory: true,
      reason: 'mandatory-gross',
      exceedsNetThreshold: false,
      exceedsGrossThreshold: true,
    });

    expect(evaluateFilingObligation(1200, 1600, 1000, 1500)).toMatchObject({
      isMandatory: true,
      reason: 'mandatory-both',
      exceedsNetThreshold: true,
      exceedsGrossThreshold: true,
    });
  });
});

describe('calculateIslr — Tarifa N° 1', () => {
  const ut = OFFICIAL_FISCAL_PARAMETERS.utValueBs;

  it('floors taxable enrichment and fiscal year tax at 0 when net enrichment <= 774 UT', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(774, ut),
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    expect(result.annualNetEnrichmentUt).toBe(774);
    expect(result.appliedDeductionUt).toBe(774);
    expect(result.taxableEnrichmentUt).toBe(0);
    expect(result.matchedBracket).toBeNull();
    expect(result.taxPerTariffUt).toBe(0);
    expect(result.fiscalYearTaxUt).toBe(0);
    expect(result.outcome).toBe('zero');
    expect(result.taxPayableBs).toBe(0);
    expect(result.taxCreditBs).toBe(0);
  });

  it('computes exact Tarifa N° 1 tax per tariff across all 8 bracket boundaries', () => {
    const cases = [
      { taxableUt: 1000, expectedBracketId: 1, expectedRate: 6, expectedTariffUt: 60 },
      { taxableUt: 1001, expectedBracketId: 2, expectedRate: 9, expectedTariffUt: 60.09 },
      { taxableUt: 1500, expectedBracketId: 2, expectedRate: 9, expectedTariffUt: 105 },
      { taxableUt: 1501, expectedBracketId: 3, expectedRate: 12, expectedTariffUt: 105.12 },
      { taxableUt: 2000, expectedBracketId: 3, expectedRate: 12, expectedTariffUt: 165 },
      { taxableUt: 2001, expectedBracketId: 4, expectedRate: 16, expectedTariffUt: 165.16 },
      { taxableUt: 2500, expectedBracketId: 4, expectedRate: 16, expectedTariffUt: 245 },
      { taxableUt: 2501, expectedBracketId: 5, expectedRate: 20, expectedTariffUt: 245.2 },
      { taxableUt: 3000, expectedBracketId: 5, expectedRate: 20, expectedTariffUt: 345 },
      { taxableUt: 3001, expectedBracketId: 6, expectedRate: 24, expectedTariffUt: 345.24 },
      { taxableUt: 4000, expectedBracketId: 6, expectedRate: 24, expectedTariffUt: 585 },
      { taxableUt: 4001, expectedBracketId: 7, expectedRate: 29, expectedTariffUt: 585.29 },
      { taxableUt: 6000, expectedBracketId: 7, expectedRate: 29, expectedTariffUt: 1165 },
      { taxableUt: 6001, expectedBracketId: 8, expectedRate: 34, expectedTariffUt: 1165.34 },
      { taxableUt: 10000, expectedBracketId: 8, expectedRate: 34, expectedTariffUt: 2525 },
    ];

    for (const testCase of cases) {
      const result = calculateIslr({
        fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
        annualNetEnrichmentBs: utToBs(774 + testCase.taxableUt, ut),
        dependentCount: 0,
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });

      expect(result.taxableEnrichmentUt).toBe(testCase.taxableUt);
      expect(result.matchedBracket?.id).toBe(testCase.expectedBracketId);
      expect(result.marginalRatePercent).toBe(testCase.expectedRate);
      expect(result.taxPerTariffUt).toBe(testCase.expectedTariffUt);
      expect(result.fiscalYearTaxUt).toBe(testCase.expectedTariffUt - 10);
    }
  });

  it('applies personal + dependent rebates and never creates a tax credit from unused rebates', () => {
    const lowTaxResult = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(974, ut), // 200 UT taxable -> 12 UT tariff
      dependentCount: 2, // 30 UT total rebates
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    expect(lowTaxResult.taxPerTariffUt).toBe(12);
    expect(lowTaxResult.totalRebatesUt).toBe(30);
    expect(lowTaxResult.appliedRebatesUt).toBe(12);
    expect(lowTaxResult.unusedRebatesUt).toBe(18);
    expect(lowTaxResult.fiscalYearTaxUt).toBe(0);
    expect(lowTaxResult.outcome).toBe('zero');
    expect(lowTaxResult.taxCreditBs).toBe(0);
  });

  it('reconciles withholdings, advances, and prior credits into payable, credit, or zero', () => {
    // 1,774 UT -> 1,000 UT taxable -> 60 UT tariff -> 50 UT fiscal tax = Bs. 2,150.00
    const incomeBs = utToBs(1774, ut);

    const payable = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: incomeBs,
      dependentCount: 0,
      credits: { withholdingsBs: 1000, advancesBs: 300, priorCreditsBs: 200 },
      globalReferenceRateBs: 65,
    });
    expect(payable.outcome).toBe('tax-payable');
    expect(payable.taxPayableBs).toBe(650);
    expect(payable.signedBalanceBs).toBe(650);

    const credit = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: incomeBs,
      dependentCount: 0,
      credits: { withholdingsBs: 2500, advancesBs: 150, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });
    expect(credit.outcome).toBe('tax-credit');
    expect(credit.taxCreditBs).toBe(500);
    expect(credit.signedBalanceBs).toBe(-500);

    const settled = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: incomeBs,
      dependentCount: 0,
      credits: { withholdingsBs: 2150, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });
    expect(settled.outcome).toBe('zero');
    expect(settled.creditsCoveredTax).toBe(true);
    expect(settled.signedBalanceBs).toBe(0);
  });

  it('preserves exact Bs for itemized deductions without Bs -> UT -> Bs round-trip drift', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: 100000,
      deduction: {
        regime: 'itemized',
        amountUt: 1162.7907,
        amountBs: 50000,
      },
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: null,
    });

    expect(result.appliedDeductionBs).toBe(50000);
    expect(result.annualNetEnrichmentUsd).toBeNull();
    expect(result.taxPayableUsd).toBeNull();
  });

  describe('deterministic mathematical invariants', () => {
    it('is strictly monotonic in taxPerTariffUt and marginalRatePercent as income rises', () => {
      let prevTariffUt = 0;
      let prevMarginalRate = 0;

      for (let taxableUt = 0; taxableUt <= 10000; taxableUt += 125) {
        const result = calculateIslr({
          fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
          annualNetEnrichmentBs: utToBs(774 + taxableUt, ut),
          dependentCount: 0,
          credits: ZERO_CREDITS,
          globalReferenceRateBs: 65,
        });

        expect(result.taxPerTariffUt).toBeGreaterThanOrEqual(prevTariffUt);
        expect(result.marginalRatePercent).toBeGreaterThanOrEqual(prevMarginalRate);
        expect(result.taxableEnrichmentUt).toBeGreaterThanOrEqual(0);
        expect(result.fiscalYearTaxUt).toBeGreaterThanOrEqual(0);

        prevTariffUt = result.taxPerTariffUt;
        prevMarginalRate = result.marginalRatePercent;
      }
    });

    it('is continuous across every Tarifa N° 1 bracket boundary (subtrahend eliminates cliffs)', () => {
      const boundaries = [1000, 1500, 2000, 2500, 3000, 4000, 6000];
      const epsilon = 0.01;

      for (const boundary of boundaries) {
        const atBoundary = calculateIslr({
          fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
          annualNetEnrichmentBs: utToBs(774 + boundary, ut),
          dependentCount: 0,
          credits: ZERO_CREDITS,
          globalReferenceRateBs: 65,
        });
        const justAbove = calculateIslr({
          fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
          annualNetEnrichmentBs: utToBs(774 + boundary + epsilon, ut),
          dependentCount: 0,
          credits: ZERO_CREDITS,
          globalReferenceRateBs: 65,
        });

        const deltaUt = justAbove.taxPerTariffUt - atBoundary.taxPerTariffUt;
        expect(deltaUt).toBeGreaterThanOrEqual(0);
        expect(deltaUt).toBeLessThan(0.05);
      }
    });

    it('never mutates frozen input objects', () => {
      const params = createDefaultFiscalParameters();
      Object.freeze(params);
      Object.freeze(params.utReference);
      Object.freeze(params.brackets);

      const input = Object.freeze({
        fiscalParameters: params,
        annualNetEnrichmentBs: utToBs(2500, ut),
        dependentCount: 2,
        credits: Object.freeze({ withholdingsBs: 500, advancesBs: 0, priorCreditsBs: 0 }),
        globalReferenceRateBs: 65,
      });

      expect(() => calculateIslr(input)).not.toThrow();
    });
  });
});
