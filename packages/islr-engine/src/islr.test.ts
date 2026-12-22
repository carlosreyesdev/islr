import { describe, expect, it } from 'vitest';
import { createDefaultFiscalParameters } from './fiscal-parameters.js';
import { calculateIslr, evaluateFilingObligation, matchTarifa1Bracket } from './islr.js';
import { utToBs } from './numeric.js';

const TEST_UT_BS = 1000;
const TEST_PARAMS = Object.freeze({
  ...createDefaultFiscalParameters(),
  utValueBs: TEST_UT_BS,
});

const ZERO_CREDITS = Object.freeze({
  withholdingsBs: 0,
  advancesBs: 0,
  priorCreditsBs: 0,
});

describe('matchTarifa1Bracket (reformed Tarifa N° 1)', () => {
  const { brackets } = TEST_PARAMS;

  it('returns null for zero, negative, or non-finite taxable enrichment', () => {
    expect(matchTarifa1Bracket(0, brackets)).toBeNull();
    expect(matchTarifa1Bracket(-10, brackets)).toBeNull();
    expect(matchTarifa1Bracket(Number.NaN, brackets)).toBeNull();
    expect(matchTarifa1Bracket(100, [])).toBeNull();
  });

  it('matches exact legal half-open boundaries (lowerBoundUt, upperBoundUt] across all 8 brackets', () => {
    expect(matchTarifa1Bracket(0.01, brackets)?.id).toBe(1);
    expect(matchTarifa1Bracket(8400, brackets)?.id).toBe(1);
    expect(matchTarifa1Bracket(8400.01, brackets)?.id).toBe(2);
    expect(matchTarifa1Bracket(11200, brackets)?.id).toBe(2);
    expect(matchTarifa1Bracket(11200.01, brackets)?.id).toBe(3);
    expect(matchTarifa1Bracket(16800, brackets)?.id).toBe(3);
    expect(matchTarifa1Bracket(16800.01, brackets)?.id).toBe(4);
    expect(matchTarifa1Bracket(26600, brackets)?.id).toBe(4);
    expect(matchTarifa1Bracket(26600.01, brackets)?.id).toBe(5);
    expect(matchTarifa1Bracket(40600, brackets)?.id).toBe(5);
    expect(matchTarifa1Bracket(40600.01, brackets)?.id).toBe(6);
    expect(matchTarifa1Bracket(61600, brackets)?.id).toBe(6);
    expect(matchTarifa1Bracket(61600.01, brackets)?.id).toBe(7);
    expect(matchTarifa1Bracket(89600, brackets)?.id).toBe(7);
    expect(matchTarifa1Bracket(89600.01, brackets)?.id).toBe(8);
    expect(matchTarifa1Bracket(200000, brackets)?.id).toBe(8);
  });
});

describe('evaluateFilingObligation (Art. 75)', () => {
  it('classifies no-income, below-threshold, and mandatory-net using only the 8.400 UT net threshold', () => {
    expect(evaluateFilingObligation(0, 8400)).toMatchObject({
      isMandatory: false,
      reason: 'no-income',
      exceedsNetThreshold: false,
    });

    expect(evaluateFilingObligation(8400, 8400)).toMatchObject({
      isMandatory: false,
      reason: 'below-threshold',
      exceedsNetThreshold: false,
    });

    expect(evaluateFilingObligation(8400.01, 8400)).toMatchObject({
      isMandatory: true,
      reason: 'mandatory-net',
      exceedsNetThreshold: true,
    });
  });
});

describe('calculateIslr — reformed Tarifa N° 1', () => {
  it('applies the 8.400 UT 0% base exemption without subtracting the single deduction from the base', () => {
    const result = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: utToBs(8400, TEST_UT_BS),
      deduction: { regime: 'single', amountUt: 8400 },
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    expect(result.annualNetEnrichmentUt).toBe(8400);
    expect(result.configuredDeductionUt).toBe(0);
    expect(result.appliedDeductionUt).toBe(0);
    expect(result.taxableEnrichmentUt).toBe(8400);
    expect(result.matchedBracket?.id).toBe(1);
    expect(result.marginalRatePercent).toBe(0);
    expect(result.taxPerTariffUt).toBe(0);
    expect(result.fiscalYearTaxUt).toBe(0);
    expect(result.outcome).toBe('zero');
    expect(result.filingObligation.isMandatory).toBe(false);
  });

  it('computes exact Tarifa N° 1 tax per bracket boundary and initial fraction above the exemption', () => {
    const cases = [
      { netUt: 8400, expectedBracketId: 1, expectedRate: 0, expectedTaxUt: 0 },
      { netUt: 8400.01, expectedBracketId: 2, expectedRate: 4, expectedTaxUt: 0.0004 },
      { netUt: 10000, expectedBracketId: 2, expectedRate: 4, expectedTaxUt: 64 },
      { netUt: 11200, expectedBracketId: 2, expectedRate: 4, expectedTaxUt: 112 },
      { netUt: 16800, expectedBracketId: 3, expectedRate: 9, expectedTaxUt: 616 },
      { netUt: 20000, expectedBracketId: 4, expectedRate: 14, expectedTaxUt: 1064 },
      { netUt: 26600, expectedBracketId: 4, expectedRate: 14, expectedTaxUt: 1988 },
      { netUt: 40600, expectedBracketId: 5, expectedRate: 19, expectedTaxUt: 4648 },
      { netUt: 61600, expectedBracketId: 6, expectedRate: 24, expectedTaxUt: 9688 },
      { netUt: 89600, expectedBracketId: 7, expectedRate: 29, expectedTaxUt: 17808 },
      { netUt: 100000, expectedBracketId: 8, expectedRate: 34, expectedTaxUt: 21344 },
    ];

    for (const testCase of cases) {
      const result = calculateIslr({
        fiscalParameters: TEST_PARAMS,
        annualNetEnrichmentBs: utToBs(testCase.netUt, TEST_UT_BS),
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });

      expect(result.taxableEnrichmentUt).toBe(testCase.netUt);
      expect(result.matchedBracket?.id).toBe(testCase.expectedBracketId);
      expect(result.marginalRatePercent).toBe(testCase.expectedRate);
      expect(result.taxPerTariffUt).toBe(testCase.expectedTaxUt);
      expect(result.fiscalYearTaxUt).toBe(testCase.expectedTaxUt);
    }
  });

  it('subtracts detailed deductions before applying the tariff while keeping the 0% exempt base', () => {
    const result = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: utToBs(20000, TEST_UT_BS),
      deduction: {
        regime: 'itemized',
        amountUt: 5000,
        amountBs: utToBs(5000, TEST_UT_BS),
      },
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    expect(result.configuredDeductionUt).toBe(5000);
    expect(result.appliedDeductionUt).toBe(5000);
    expect(result.taxableEnrichmentUt).toBe(15000);
    expect(result.matchedBracket?.id).toBe(3);
    expect(result.taxPerTariffUt).toBe(454);
    expect(result.fiscalYearTaxUt).toBe(454);
  });

  it('retains exact Bs for detailed deductions without Bs -> UT -> Bs round-trip drift', () => {
    const result = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: utToBs(100000, TEST_UT_BS),
      deduction: {
        regime: 'itemized',
        amountUt: 1162.7907,
        amountBs: 50000,
      },
      credits: ZERO_CREDITS,
      globalReferenceRateBs: null,
    });

    expect(result.appliedDeductionBs).toBe(50000);
    expect(result.annualNetEnrichmentUsd).toBeNull();
    expect(result.taxPayableUsd).toBeNull();
  });

  it('reconciles withholdings, advances, and prior credits into payable, credit, or zero', () => {
    // 10,000 UT -> 64 UT tariff -> Bs. 64,000.00 at UT Bs. 1,000
    const incomeBs = utToBs(10000, TEST_UT_BS);

    const payable = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: incomeBs,
      credits: { withholdingsBs: 1000, advancesBs: 300, priorCreditsBs: 200 },
      globalReferenceRateBs: 65,
    });
    expect(payable.outcome).toBe('tax-payable');
    expect(payable.taxPayableBs).toBe(62500);
    expect(payable.signedBalanceBs).toBe(62500);

    const credit = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: incomeBs,
      credits: { withholdingsBs: 65000, advancesBs: 150, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });
    expect(credit.outcome).toBe('tax-credit');
    expect(credit.taxCreditBs).toBe(1150);
    expect(credit.signedBalanceBs).toBe(-1150);

    const settled = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: incomeBs,
      credits: { withholdingsBs: 64000, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });
    expect(settled.outcome).toBe('zero');
    expect(settled.creditsCoveredTax).toBe(true);
    expect(settled.signedBalanceBs).toBe(0);
  });

  describe('deterministic mathematical invariants', () => {
    it('is monotonic in taxPerTariffUt and marginalRatePercent as income rises', () => {
      let prevTax = 0;
      let prevMarginalRate = 0;

      for (let netUt = 0; netUt <= 100000; netUt += 250) {
        const result = calculateIslr({
          fiscalParameters: TEST_PARAMS,
          annualNetEnrichmentBs: utToBs(netUt, TEST_UT_BS),
          credits: ZERO_CREDITS,
          globalReferenceRateBs: 65,
        });

        expect(result.taxPerTariffUt).toBeGreaterThanOrEqual(prevTax);
        expect(result.marginalRatePercent).toBeGreaterThanOrEqual(prevMarginalRate);
        expect(result.taxableEnrichmentUt).toBeGreaterThanOrEqual(0);
        expect(result.fiscalYearTaxUt).toBeGreaterThanOrEqual(0);
        expect(result.fiscalYearTaxUt).toBe(result.taxPerTariffUt);

        prevTax = result.taxPerTariffUt;
        prevMarginalRate = result.marginalRatePercent;
      }
    });

    it('keeps tariff continuous at every upper boundary', () => {
      const { brackets } = TEST_PARAMS;
      for (let index = 0; index < brackets.length - 1; index++) {
        const boundary = brackets[index]?.upperBoundUt;
        const current = brackets[index];
        const next = brackets[index + 1];
        if (boundary == null || !current || !next) {
          continue;
        }

        const expectedAtBoundary = boundary * (current.ratePercent / 100) - current.subtrahendUt;
        const nextAtBoundary = boundary * (next.ratePercent / 100) - next.subtrahendUt;
        expect(nextAtBoundary).toBeCloseTo(expectedAtBoundary, 8);
      }
    });
  });
});
