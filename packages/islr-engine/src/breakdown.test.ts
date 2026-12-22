import { describe, expect, it } from 'vitest';
import { buildTaxBreakdown } from './breakdown.js';
import { createDefaultFiscalParameters } from './fiscal-parameters.js';
import { calculateIslr } from './islr.js';
import { utToBs } from './numeric.js';

const TEST_UT_BS = 1000;
const TEST_PARAMS = Object.freeze({
  ...createDefaultFiscalParameters(),
  utValueBs: TEST_UT_BS,
});
const ZERO_CREDITS = Object.freeze({ withholdingsBs: 0, advancesBs: 0, priorCreditsBs: 0 });

describe('buildTaxBreakdown — reformed 7-step ledger', () => {
  it('guards division-by-zero when income is 0 and marks all brackets inactive-exempt', () => {
    const result = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    const breakdown = buildTaxBreakdown(result, TEST_PARAMS);

    expect(breakdown.steps.map((step) => step.stepNumber)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(breakdown.steps.map((step) => step.id)).toEqual([
      'annual-net-enrichment',
      'applied-deduction',
      'taxable-enrichment',
      'tax-per-tariff',
      'fiscal-year-tax',
      'tax-credits',
      'final-balance',
    ]);
    expect(breakdown.rates.effectiveRatePercent).toBe(0);
    expect(breakdown.rates.marginalRatePercent).toBe(0);
    expect(breakdown.rates.isExemptOrNoTaxableIncome).toBe(true);
    expect(breakdown.rates.exemptReason).toBe('no-income');
    expect(breakdown.rates.nextBracketMargin).toBeNull();
    expect(breakdown.brackets.every((b) => b.status === 'inactive-exempt' && !b.isActive)).toBe(
      true,
    );
    expect(breakdown.reconciliation).toEqual({
      taxableEnrichmentDiffUt: 0,
      fiscalYearTaxDiffUt: 0,
      finalBalanceDiffBs: 0,
    });
  });

  it('marks the 0% exempt bracket active when taxable enrichment is within 8.400 UT', () => {
    const result = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: utToBs(4000, TEST_UT_BS),
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    const breakdown = buildTaxBreakdown(result, TEST_PARAMS);

    expect(breakdown.rates.activeBracketId).toBe(1);
    expect(breakdown.rates.marginalRatePercent).toBe(0);
    expect(breakdown.rates.effectiveRatePercent).toBe(0);
    expect(breakdown.rates.isExemptOrNoTaxableIncome).toBe(true);
    expect(breakdown.rates.exemptReason).toBe('within-exempt-bracket');
    expect(breakdown.rates.nextBracketMargin).toMatchObject({
      remainingUt: 4400,
      nextBracketId: 2,
      nextBracketRatePercent: 4,
      isAtUpperBoundary: false,
    });
    expect(breakdown.brackets[0]?.status).toBe('active');
    expect(breakdown.brackets[0]?.isActive).toBe(true);
    expect(breakdown.brackets[0]?.fillPercent).toBe(47.6);
    expect(breakdown.brackets[1]?.status).toBe('upcoming');
  });

  it('reconciles all 7 steps and bracket progress for mid-bracket, boundary, itemized, and top bracket', () => {
    const midResult = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: utToBs(20000, TEST_UT_BS),
      credits: { withholdingsBs: 100000, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });
    const mid = buildTaxBreakdown(midResult, TEST_PARAMS);

    expect(mid.rates.activeBracketId).toBe(4);
    expect(mid.rates.marginalRatePercent).toBe(14);
    expect(mid.rates.nextBracketMargin?.remainingUt).toBe(6600);
    expect(mid.rates.nextBracketMargin?.nextBracketId).toBe(5);
    expect(mid.brackets[0]?.status).toBe('passed');
    expect(mid.brackets[3]?.status).toBe('active');
    expect(mid.brackets[3]?.fillPercent).toBe(32.7);
    expect(mid.brackets[4]?.status).toBe('upcoming');
    expect(mid.reconciliation).toEqual({
      taxableEnrichmentDiffUt: 0,
      fiscalYearTaxDiffUt: 0,
      finalBalanceDiffBs: 0,
    });

    const boundaryResult = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: utToBs(11200, TEST_UT_BS),
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });
    const boundary = buildTaxBreakdown(boundaryResult, TEST_PARAMS);
    expect(boundary.rates.activeBracketId).toBe(2);
    expect(boundary.rates.nextBracketMargin?.remainingUt).toBe(0);
    expect(boundary.rates.nextBracketMargin?.isAtUpperBoundary).toBe(true);
    expect(boundary.brackets[1]?.fillPercent).toBe(100);

    const itemizedResult = calculateIslr({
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
    const itemized = buildTaxBreakdown(itemizedResult, TEST_PARAMS);
    expect(itemized.steps[1]?.amountUt).toBe(5000);
    expect(itemized.steps[1]?.isSubtraction).toBe(true);
    expect(itemized.rates.activeBracketId).toBe(3);
    expect(itemized.rates.marginalRatePercent).toBe(9);
    expect(itemized.rates.nextBracketMargin?.remainingUt).toBe(1800);
    expect(itemized.reconciliation.taxableEnrichmentDiffUt).toBe(0);

    const topResult = calculateIslr({
      fiscalParameters: TEST_PARAMS,
      annualNetEnrichmentBs: utToBs(100000, TEST_UT_BS),
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });
    const top = buildTaxBreakdown(topResult, TEST_PARAMS);
    expect(top.rates.isTopBracket).toBe(true);
    expect(top.rates.nextBracketMargin).toBeNull();
    expect(top.brackets[7]?.status).toBe('active');
    expect(top.brackets[7]?.fillPercent).toBe(100);
  });

  it('maintains zero reconciliation differences across a wide sweep of scenarios', () => {
    const customParams = createDefaultFiscalParameters();
    customParams.utValueBs = 50;

    for (const params of [TEST_PARAMS, customParams]) {
      for (const incomeUt of [0, 500, 8400, 12000, 26000, 62000, 100000]) {
        for (const withholdingsBs of [0, 500, 500000]) {
          const result = calculateIslr({
            fiscalParameters: params,
            annualNetEnrichmentBs: utToBs(incomeUt, params.utValueBs),
            credits: { withholdingsBs, advancesBs: 0, priorCreditsBs: 0 },
            globalReferenceRateBs: 65,
          });
          const breakdown = buildTaxBreakdown(result, params);

          expect(breakdown.reconciliation.taxableEnrichmentDiffUt).toBe(0);
          expect(breakdown.reconciliation.fiscalYearTaxDiffUt).toBe(0);
          expect(breakdown.reconciliation.finalBalanceDiffBs).toBe(0);
        }
      }
    }
  });
});
