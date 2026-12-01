import { describe, expect, it } from 'vitest';
import {
  cloneFiscalParameters,
  type FiscalParameters,
  OFFICIAL_FISCAL_PARAMETERS,
} from './fiscal-parameters';
import { calculateIslr } from './islr';
import { utToBs } from './numeric';
import { buildTaxBreakdownModel } from './tax-breakdown';

const ZERO_CREDITS = {
  withholdingsBs: 0,
  advancesBs: 0,
  priorCreditsBs: 0,
};

describe('buildTaxBreakdownModel', () => {
  it('guards division-by-zero when annual net enrichment is 0 and highlights zero brackets', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: 0,
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    const model = buildTaxBreakdownModel(result, OFFICIAL_FISCAL_PARAMETERS);

    expect(model.steps).toHaveLength(8);
    expect(model.rates.effectiveRatePercent).toBe(0);
    expect(Number.isNaN(model.rates.effectiveRatePercent)).toBe(false);
    expect(model.rates.marginalRatePercent).toBe(0);
    expect(model.rates.isExemptOrNoTaxableIncome).toBe(true);
    expect(model.rates.exemptReason).toBe('no-income');
    expect(model.rates.activeBracketId).toBeNull();
    expect(model.rates.nextBracketMargin).toBeNull();

    expect(model.brackets).toHaveLength(8);
    expect(model.brackets.every((b) => !b.isActive)).toBe(true);
    expect(model.brackets.every((b) => b.status === 'inactive-exempt' && b.fillPercent === 0)).toBe(
      true,
    );

    expect(model.reconciliation).toEqual({
      taxableEnrichmentDiffUt: 0,
      fiscalYearTaxDiffUt: 0,
      finalBalanceDiffBs: 0,
    });

    expect(model.steps[3]?.formula).toBeNull();
    expect(model.steps[7]?.label).toBe('Sin impuesto a pagar');
    expect(model.steps[7]?.tone).toBe('zero');
  });

  it('marks income fully covered by single deduction as exempt with zero highlighted brackets', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(700, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      dependentCount: 1,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    const model = buildTaxBreakdownModel(result, OFFICIAL_FISCAL_PARAMETERS);

    expect(model.rates.effectiveRatePercent).toBe(0);
    expect(model.rates.marginalRatePercent).toBe(0);
    expect(model.rates.isExemptOrNoTaxableIncome).toBe(true);
    expect(model.rates.exemptReason).toBe('covered-by-deduction');
    expect(model.brackets.every((b) => !b.isActive && b.status === 'inactive-exempt')).toBe(true);

    // Deduction capped to annual net enrichment (700 UT instead of 774 UT)
    expect(model.steps[1]?.amountUt).toBe(700);
    expect(model.steps[1]?.detail).toContain('Limitado al enriquecimiento neto anual');
    expect(model.steps[2]?.amountUt).toBe(0);
    expect(model.reconciliation).toEqual({
      taxableEnrichmentDiffUt: 0,
      fiscalYearTaxDiffUt: 0,
      finalBalanceDiffBs: 0,
    });
  });

  it('reconciles all 8 steps arithmetically for a mid-bracket tax-payable scenario with dependents and credits', () => {
    // Net: 2,524 UT (Bs. 108,532.00) -> Single 774 UT -> Taxable 1,750 UT (Bracket 3: 12%, sub 75 UT)
    // Tariff tax: 1,750 * 0.12 - 75 = 135 UT (Bs. 5,805.00)
    // Rebates: 10 personal + 2 * 10 dependents = 30 UT (Bs. 1,290.00)
    // Fiscal Year Tax: 105 UT (Bs. 4,515.00) -> Effective rate: 105 / 2524 * 100 = 4.16%
    // Credits: Bs. 1,000.00 withholdings -> Payable: Bs. 3,515.00
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(2524, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      dependentCount: 2,
      credits: { withholdingsBs: 1000, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });

    const model = buildTaxBreakdownModel(result, OFFICIAL_FISCAL_PARAMETERS);

    expect(model.steps.map((s) => s.stepNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(model.steps[0]?.amountUt).toBe(2524);
    expect(model.steps[1]?.amountUt).toBe(774);
    expect(model.steps[2]?.amountUt).toBe(1750);
    expect(model.steps[3]?.amountUt).toBe(135);
    expect(model.steps[3]?.formula).toBe('1.750 UT × 12% − 75 UT = 135 UT');
    expect(model.steps[4]?.amountUt).toBe(30);
    expect(model.steps[5]?.amountUt).toBe(105);
    expect(model.steps[5]?.amountBs).toBe(4515);
    expect(model.steps[6]?.amountBs).toBe(1000);
    expect(model.steps[7]?.label).toBe('Impuesto a pagar');
    expect(model.steps[7]?.amountBs).toBe(3515);
    expect(model.steps[7]?.tone).toBe('payable');

    expect(model.reconciliation).toEqual({
      taxableEnrichmentDiffUt: 0,
      fiscalYearTaxDiffUt: 0,
      finalBalanceDiffBs: 0,
    });

    // Bracket 3 active, 250 UT remaining to Bracket 4 (16%)
    expect(model.rates.activeBracketId).toBe(3);
    expect(model.rates.marginalRatePercent).toBe(12);
    expect(model.rates.effectiveRatePercent).toBe(4.16);
    expect(model.rates.rateSpreadPercent).toBe(7.84);
    expect(model.rates.isTopBracket).toBe(false);
    expect(model.rates.isExemptOrNoTaxableIncome).toBe(false);
    expect(model.rates.nextBracketMargin).toEqual({
      remainingUt: 250,
      remainingBs: 10750,
      remainingUsd: 165.38,
      isAtUpperBoundary: false,
      nextBracketId: 4,
      nextBracketRatePercent: 16,
      currentUpperBoundUt: 2000,
    });

    expect(model.brackets[0]?.status).toBe('passed');
    expect(model.brackets[1]?.status).toBe('passed');
    expect(model.brackets[2]?.status).toBe('active');
    expect(model.brackets[2]?.isActive).toBe(true);
    expect(model.brackets[2]?.fillPercent).toBe(50);
    expect(model.brackets[3]?.status).toBe('upcoming');
    expect(model.brackets[7]?.status).toBe('upcoming');
  });

  it('handles exact upper bracket boundary (1,000 UT -> Bracket 1 with isAtUpperBoundary: true)', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(1774, OFFICIAL_FISCAL_PARAMETERS.utValueBs), // 1,000 UT taxable
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: null,
    });

    const model = buildTaxBreakdownModel(result, OFFICIAL_FISCAL_PARAMETERS);

    expect(model.rates.activeBracketId).toBe(1);
    expect(model.rates.marginalRatePercent).toBe(6);
    expect(model.brackets[0]?.isActive).toBe(true);
    expect(model.brackets[0]?.fillPercent).toBe(100);
    expect(model.rates.nextBracketMargin).toEqual({
      remainingUt: 0,
      remainingBs: 0,
      remainingUsd: null,
      isAtUpperBoundary: true,
      nextBracketId: 2,
      nextBracketRatePercent: 9,
      currentUpperBoundUt: 1000,
    });
  });

  it('handles top bracket (> 6,000 UT) with Bracket 8 active and nextBracketMargin null', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(7774, OFFICIAL_FISCAL_PARAMETERS.utValueBs), // 7,000 UT taxable
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 66,
    });

    const model = buildTaxBreakdownModel(result, OFFICIAL_FISCAL_PARAMETERS);

    expect(model.rates.activeBracketId).toBe(8);
    expect(model.rates.marginalRatePercent).toBe(34);
    expect(model.rates.isTopBracket).toBe(true);
    expect(model.rates.nextBracketMargin).toBeNull();
    expect(model.brackets[7]?.isActive).toBe(true);
    expect(model.brackets[7]?.status).toBe('active');
    expect(model.brackets[7]?.fillPercent).toBe(100);
    expect(model.brackets.slice(0, 7).every((b) => b.status === 'passed')).toBe(true);
  });

  it('reconciles tax-credit (Saldo a favor) and itemized deduction scenarios cleanly', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(2774, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      deduction: {
        regime: 'itemized',
        amountUt: 1274,
        amountBs: utToBs(1274, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      },
      dependentCount: 0,
      credits: { withholdingsBs: 5000, advancesBs: 500, priorCreditsBs: 200 },
      globalReferenceRateBs: 66,
    });

    const model = buildTaxBreakdownModel(result, OFFICIAL_FISCAL_PARAMETERS);

    // Taxable = 1,500 UT (Bracket 2 · 9%, sub 30) -> tariff = 105 UT -> rebates 10 UT -> fiscal tax 95 UT (Bs. 4,085.00)
    // Credits = Bs. 5,700.00 -> Saldo a favor Bs. 1,615.00
    expect(model.steps[1]?.label).toBe('Desgravamen detallado');
    expect(model.steps[1]?.detail).toContain('Art. 59');
    expect(model.rates.activeBracketId).toBe(2);
    expect(model.steps[6]?.detail).toContain('Retenciones:');
    expect(model.steps[6]?.detail).toContain('Anticipos:');
    expect(model.steps[6]?.detail).toContain('Créditos previos:');
    expect(model.steps[7]?.label).toBe('Saldo a favor (crédito fiscal)');
    expect(model.steps[7]?.tone).toBe('credit');
    expect(model.steps[7]?.amountBs).toBe(1615);
    expect(model.reconciliation).toEqual({
      taxableEnrichmentDiffUt: 0,
      fiscalYearTaxDiffUt: 0,
      finalBalanceDiffBs: 0,
    });
  });

  it('propagates custom UT values and edited Tarifa N° 1 brackets into steps, formulas, and bracket rows', () => {
    const customParams: FiscalParameters = cloneFiscalParameters(OFFICIAL_FISCAL_PARAMETERS);
    customParams.utValueBs = 50;
    const customBrackets = customParams.brackets.map((b) => ({ ...b }));
    if (customBrackets[0] && customBrackets[1]) {
      customBrackets[0].upperBoundUt = 1200;
      customBrackets[0].ratePercent = 8;
      customBrackets[1].lowerBoundUt = 1200;
    }
    customParams.brackets = customBrackets;

    const result = calculateIslr({
      fiscalParameters: customParams,
      annualNetEnrichmentBs: utToBs(1874, customParams.utValueBs), // 1,100 UT taxable -> Bracket 1 (8%)
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 50,
    });

    const model = buildTaxBreakdownModel(result, customParams);

    expect(model.rates.activeBracketId).toBe(1);
    expect(model.rates.marginalRatePercent).toBe(8);
    expect(model.steps[3]?.formula).toBe('1.100 UT × 8% − 0 UT = 88 UT');
    expect(model.brackets[0]?.upperBoundUt).toBe(1200);
    expect(model.brackets[0]?.upperBoundBs).toBe(60000);
    expect(model.brackets[0]?.rangeLabelUt).toBe('Hasta 1.200 UT');
    expect(model.rates.nextBracketMargin?.remainingUt).toBe(100);
    expect(model.rates.nextBracketMargin?.remainingBs).toBe(5000);
  });
});
