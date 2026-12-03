import { describe, expect, it } from 'vitest';
import { buildTaxBreakdown } from './breakdown.js';
import { createDefaultFiscalParameters, OFFICIAL_FISCAL_PARAMETERS } from './fiscal-parameters.js';
import { calculateIslr } from './islr.js';
import { utToBs } from './numeric.js';

const ut = OFFICIAL_FISCAL_PARAMETERS.utValueBs;
const ZERO_CREDITS = Object.freeze({ withholdingsBs: 0, advancesBs: 0, priorCreditsBs: 0 });

describe('buildTaxBreakdown', () => {
  it('guards division-by-zero when income is 0 and marks all brackets inactive-exempt', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: 0,
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    const breakdown = buildTaxBreakdown(result, OFFICIAL_FISCAL_PARAMETERS);

    expect(breakdown.steps).toHaveLength(8);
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

  it('classifies income fully covered by deduction with exemptReason covered-by-deduction', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(700, ut),
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    const breakdown = buildTaxBreakdown(result, OFFICIAL_FISCAL_PARAMETERS);
    expect(breakdown.rates.isExemptOrNoTaxableIncome).toBe(true);
    expect(breakdown.rates.exemptReason).toBe('covered-by-deduction');
  });

  it('reconciles all 8 steps and bracket progress for mid-bracket, upper boundary, and top bracket', () => {
    // 2,524 UT -> 1,750 UT taxable -> Bracket 3 (1,500..2,000 UT, 50% fill, 250 UT margin)
    const midResult = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(2524, ut),
      dependentCount: 2,
      credits: { withholdingsBs: 1000, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });
    const mid = buildTaxBreakdown(midResult, OFFICIAL_FISCAL_PARAMETERS);

    expect(mid.rates.activeBracketId).toBe(3);
    expect(mid.rates.marginalRatePercent).toBe(12);
    expect(mid.rates.nextBracketMargin?.remainingUt).toBe(250);
    expect(mid.rates.nextBracketMargin?.isAtUpperBoundary).toBe(false);
    expect(mid.rates.nextBracketMargin?.nextBracketId).toBe(4);
    expect(mid.brackets[0]?.status).toBe('passed');
    expect(mid.brackets[1]?.status).toBe('passed');
    expect(mid.brackets[2]?.status).toBe('active');
    expect(mid.brackets[2]?.fillPercent).toBe(50);
    expect(mid.brackets[3]?.status).toBe('upcoming');
    expect(mid.reconciliation).toEqual({
      taxableEnrichmentDiffUt: 0,
      fiscalYearTaxDiffUt: 0,
      finalBalanceDiffBs: 0,
    });

    // Exact upper boundary of Bracket 1 (1,000 UT taxable)
    const boundaryResult = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(1774, ut),
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });
    const boundary = buildTaxBreakdown(boundaryResult, OFFICIAL_FISCAL_PARAMETERS);
    expect(boundary.rates.activeBracketId).toBe(1);
    expect(boundary.rates.nextBracketMargin?.remainingUt).toBe(0);
    expect(boundary.rates.nextBracketMargin?.isAtUpperBoundary).toBe(true);
    expect(boundary.brackets[0]?.fillPercent).toBe(100);

    // Top bracket (> 6,000 UT taxable)
    const topResult = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(8000, ut),
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });
    const top = buildTaxBreakdown(topResult, OFFICIAL_FISCAL_PARAMETERS);
    expect(top.rates.isTopBracket).toBe(true);
    expect(top.rates.nextBracketMargin).toBeNull();
    expect(top.brackets[7]?.status).toBe('active');
    expect(top.brackets[7]?.fillPercent).toBe(100);
  });

  it('maintains zero finalBalanceDiffBs reconciliation across a wide sweep of scenarios', () => {
    const customParams = createDefaultFiscalParameters();
    customParams.utValueBs = 50;

    for (const params of [OFFICIAL_FISCAL_PARAMETERS, customParams]) {
      for (const incomeUt of [0, 500, 774, 1200, 2500, 4500, 7500]) {
        for (const withholdingsBs of [0, 500, 50000]) {
          const result = calculateIslr({
            fiscalParameters: params,
            annualNetEnrichmentBs: utToBs(incomeUt, params.utValueBs),
            dependentCount: 1,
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
