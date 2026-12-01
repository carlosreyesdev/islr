import { describe, expect, it } from 'vitest';
import { createDefaultFiscalParameters, OFFICIAL_FISCAL_PARAMETERS } from './fiscal-parameters';
import { calculateIslr, evaluateFilingObligation, matchTarifa1Bracket } from './islr';
import { utToBs } from './numeric';

const ZERO_CREDITS = {
  withholdingsBs: 0,
  advancesBs: 0,
  priorCreditsBs: 0,
};

describe('matchTarifa1Bracket', () => {
  const { brackets } = OFFICIAL_FISCAL_PARAMETERS;

  it('returns null for zero, negative, or non-finite taxable enrichment', () => {
    expect(matchTarifa1Bracket(0, brackets)).toBeNull();
    expect(matchTarifa1Bracket(-10, brackets)).toBeNull();
    expect(matchTarifa1Bracket(Number.NaN, brackets)).toBeNull();
    expect(matchTarifa1Bracket(500, [])).toBeNull();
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
  it('classifies no-income, exact boundary below-threshold, mandatory-net, mandatory-gross, and mandatory-both', () => {
    expect(evaluateFilingObligation(0, 0, 1000, 1500)).toMatchObject({
      isMandatory: false,
      reason: 'no-income',
      exceedsNetThreshold: false,
      exceedsGrossThreshold: false,
    });

    // Exact thresholds (<= 1,000 UT net and <= 1,500 UT gross) remain below mandatory threshold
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

    expect(evaluateFilingObligation(900, 1600, 1000, 1500)).toMatchObject({
      isMandatory: true,
      reason: 'mandatory-gross',
      exceedsNetThreshold: false,
      exceedsGrossThreshold: true,
    });

    expect(evaluateFilingObligation(2000, 2000, 1000, 1500)).toMatchObject({
      isMandatory: true,
      reason: 'mandatory-both',
      exceedsNetThreshold: true,
      exceedsGrossThreshold: true,
    });
  });
});

describe('calculateIslr — Tarifa N° 1 engine', () => {
  const params = OFFICIAL_FISCAL_PARAMETERS; // UT = 43, singleDeduction = 774, personal = 10, dependent = 10

  it('AC1: floors taxable enrichment and fiscal year tax at 0 when net enrichment <= 774 UT', () => {
    for (const netUt of [0, 500, 774]) {
      const result = calculateIslr({
        fiscalParameters: params,
        annualNetEnrichmentBs: utToBs(netUt, params.utValueBs),
        dependentCount: 0,
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });

      expect(result.taxableEnrichmentUt).toBe(0);
      expect(result.taxableEnrichmentBs).toBe(0);
      expect(result.matchedBracket).toBeNull();
      expect(result.taxPerTariffUt).toBe(0);
      expect(result.fiscalYearTaxUt).toBe(0);
      expect(result.fiscalYearTaxBs).toBe(0);
      expect(result.outcome).toBe('zero');
      expect(result.taxPayableBs).toBe(0);
      expect(result.taxCreditBs).toBe(0);
    }
  });

  it('AC2: computes exact Tarifa N° 1 tax per tariff across all 8 bracket boundaries', () => {
    const cases: Array<{
      taxableUt: number;
      expectedBracketId: number;
      expectedRatePercent: number;
      expectedTaxPerTariffUt: number;
      expectedRemainingToNext: number | null;
    }> = [
      {
        taxableUt: 1000,
        expectedBracketId: 1,
        expectedRatePercent: 6,
        expectedTaxPerTariffUt: 60,
        expectedRemainingToNext: 0,
      },
      {
        taxableUt: 1000.01,
        expectedBracketId: 2,
        expectedRatePercent: 9,
        expectedTaxPerTariffUt: 60.0009,
        expectedRemainingToNext: 499.99,
      },
      {
        taxableUt: 1500,
        expectedBracketId: 2,
        expectedRatePercent: 9,
        expectedTaxPerTariffUt: 105,
        expectedRemainingToNext: 0,
      },
      {
        taxableUt: 2000,
        expectedBracketId: 3,
        expectedRatePercent: 12,
        expectedTaxPerTariffUt: 165,
        expectedRemainingToNext: 0,
      },
      {
        taxableUt: 2500,
        expectedBracketId: 4,
        expectedRatePercent: 16,
        expectedTaxPerTariffUt: 245,
        expectedRemainingToNext: 0,
      },
      {
        taxableUt: 3000,
        expectedBracketId: 5,
        expectedRatePercent: 20,
        expectedTaxPerTariffUt: 345,
        expectedRemainingToNext: 0,
      },
      {
        taxableUt: 4000,
        expectedBracketId: 6,
        expectedRatePercent: 24,
        expectedTaxPerTariffUt: 585,
        expectedRemainingToNext: 0,
      },
      {
        taxableUt: 6000,
        expectedBracketId: 7,
        expectedRatePercent: 29,
        expectedTaxPerTariffUt: 1165,
        expectedRemainingToNext: 0,
      },
      {
        taxableUt: 6000.01,
        expectedBracketId: 8,
        expectedRatePercent: 34,
        expectedTaxPerTariffUt: 1165.0034,
        expectedRemainingToNext: null,
      },
      {
        taxableUt: 10000,
        expectedBracketId: 8,
        expectedRatePercent: 34,
        expectedTaxPerTariffUt: 2525,
        expectedRemainingToNext: null,
      },
    ];

    for (const tc of cases) {
      const netUt = params.singleDeductionUt + tc.taxableUt;
      const result = calculateIslr({
        fiscalParameters: params,
        annualNetEnrichmentBs: utToBs(netUt, params.utValueBs),
        dependentCount: 0,
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });

      // Exact UT taxable base when netUt has <= 2 decimals (note: utToBs rounds to 2 decimals)
      // For exact UT boundary testing when utValueBs = 43, verify using direct custom UT = 100 for fractional .01 UT
      if (Number.isInteger(tc.taxableUt)) {
        expect(result.taxableEnrichmentUt).toBe(tc.taxableUt);
        expect(result.matchedBracket?.id).toBe(tc.expectedBracketId);
        expect(result.marginalRatePercent).toBe(tc.expectedRatePercent);
        expect(result.taxPerTariffUt).toBe(tc.expectedTaxPerTariffUt);
        expect(result.remainingUtToNextBracket).toBe(tc.expectedRemainingToNext);
      } else {
        // Use utValueBs = 100 so 0.01 UT = Bs. 1,00 exactly without centavo rounding
        const exactParams = { ...createDefaultFiscalParameters(), utValueBs: 100 };
        const exactResult = calculateIslr({
          fiscalParameters: exactParams,
          annualNetEnrichmentBs: utToBs(netUt, 100),
          dependentCount: 0,
          credits: ZERO_CREDITS,
          globalReferenceRateBs: 65,
        });
        expect(exactResult.taxableEnrichmentUt).toBe(tc.taxableUt);
        expect(exactResult.matchedBracket?.id).toBe(tc.expectedBracketId);
        expect(exactResult.marginalRatePercent).toBe(tc.expectedRatePercent);
        expect(exactResult.taxPerTariffUt).toBe(tc.expectedTaxPerTariffUt);
        expect(exactResult.remainingUtToNextBracket).toBe(tc.expectedRemainingToNext);
      }
    }
  });

  it('AC3: applies personal and family dependent rebates and never creates a tax credit from unused rebates', () => {
    // Net = 2,774 UT -> Taxable = 2,000 UT -> Bracket 3 -> Tax per Tariff = 165 UT
    const netBs = utToBs(2774, params.utValueBs); // Bs. 119,282.00

    const zeroDep = calculateIslr({
      fiscalParameters: params,
      annualNetEnrichmentBs: netBs,
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });
    expect(zeroDep.totalRebatesUt).toBe(10);
    expect(zeroDep.fiscalYearTaxUt).toBe(155);
    expect(zeroDep.fiscalYearTaxBs).toBe(6665);

    const threeDep = calculateIslr({
      fiscalParameters: params,
      annualNetEnrichmentBs: netBs,
      dependentCount: 3,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });
    expect(threeDep.personalRebateUt).toBe(10);
    expect(threeDep.dependentRebateUt).toBe(30);
    expect(threeDep.totalRebatesUt).toBe(40);
    expect(threeDep.fiscalYearTaxUt).toBe(125);
    expect(threeDep.fiscalYearTaxBs).toBe(5375);

    // Low taxable income: Net = 1,000 UT -> Taxable = 226 UT -> Tax per Tariff = 13.56 UT
    // With 2 dependents -> totalRebatesUt = 30 UT -> floored at 0, unusedRebatesUt = 16.44 UT, NO tax credit
    const lowNetResult = calculateIslr({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(1000, params.utValueBs),
      dependentCount: 2,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });
    expect(lowNetResult.taxableEnrichmentUt).toBe(226);
    expect(lowNetResult.taxPerTariffUt).toBe(13.56);
    expect(lowNetResult.totalRebatesUt).toBe(30);
    expect(lowNetResult.appliedRebatesUt).toBe(13.56);
    expect(lowNetResult.unusedRebatesUt).toBe(16.44);
    expect(lowNetResult.fiscalYearTaxUt).toBe(0);
    expect(lowNetResult.fiscalYearTaxBs).toBe(0);
    expect(lowNetResult.outcome).toBe('zero');
    expect(lowNetResult.taxCreditBs).toBe(0);
    expect(lowNetResult.taxPayableBs).toBe(0);
  });

  it('AC4: reconciles withholdings, advances, and prior credits into Tax Payable, Tax Credit, or Settled Zero', () => {
    // Net = 2,774 UT -> 2 dependents -> totalRebates = 30 UT -> fiscalYearTax = 135 UT = Bs. 5,805.00
    const netBs = utToBs(2774, params.utValueBs);

    // Credits < fiscal year tax -> Tax Payable
    const payable = calculateIslr({
      fiscalParameters: params,
      annualNetEnrichmentBs: netBs,
      dependentCount: 2,
      credits: { withholdingsBs: 3000, advancesBs: 500, priorCreditsBs: 200 },
      globalReferenceRateBs: 65,
    });
    expect(payable.fiscalYearTaxBs).toBe(5805);
    expect(payable.totalCreditsBs).toBe(3700);
    expect(payable.outcome).toBe('tax-payable');
    expect(payable.taxPayableBs).toBe(2105);
    expect(payable.taxCreditBs).toBe(0);
    expect(payable.taxPayableUsd).toBe(32.38);

    // Credits > fiscal year tax -> Tax Credit / Balance in Favor
    const credit = calculateIslr({
      fiscalParameters: params,
      annualNetEnrichmentBs: netBs,
      dependentCount: 2,
      credits: { withholdingsBs: 4500, advancesBs: 2000, priorCreditsBs: 305 },
      globalReferenceRateBs: 65,
    });
    expect(credit.totalCreditsBs).toBe(6805);
    expect(credit.outcome).toBe('tax-credit');
    expect(credit.taxPayableBs).toBe(0);
    expect(credit.taxCreditBs).toBe(1000);
    expect(credit.taxCreditUsd).toBe(15.38);

    // Credits === fiscal year tax -> zero with creditsCoveredTax = true
    const settled = calculateIslr({
      fiscalParameters: params,
      annualNetEnrichmentBs: netBs,
      dependentCount: 2,
      credits: { withholdingsBs: 5805, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });
    expect(settled.outcome).toBe('zero');
    expect(settled.creditsCoveredTax).toBe(true);
    expect(settled.taxPayableBs).toBe(0);
    expect(settled.taxCreditBs).toBe(0);

    // Zero fiscal year tax + Bs. 500 withholdings -> refundable/creditable Saldo a favor
    const withheldWhenExempt = calculateIslr({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(700, params.utValueBs),
      dependentCount: 0,
      credits: { withholdingsBs: 500, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });
    expect(withheldWhenExempt.fiscalYearTaxBs).toBe(0);
    expect(withheldWhenExempt.outcome).toBe('tax-credit');
    expect(withheldWhenExempt.taxCreditBs).toBe(500);
  });

  it('AC5: evaluates mandatory filing status using net enrichment and optional gross income override', () => {
    const belowThreshold = calculateIslr({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(1000, params.utValueBs),
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });
    expect(belowThreshold.filingObligation.isMandatory).toBe(false);
    expect(belowThreshold.filingObligation.reason).toBe('below-threshold');

    const grossTriggered = calculateIslr({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(900, params.utValueBs),
      annualGrossIncomeBs: utToBs(1600, params.utValueBs),
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });
    expect(grossTriggered.filingObligation.isMandatory).toBe(true);
    expect(grossTriggered.filingObligation.reason).toBe('mandatory-gross');
  });

  it('supports custom fiscal parameters, itemized deduction seam (US-005), and null reference USD rate without NaN', () => {
    const customParams = createDefaultFiscalParameters();
    customParams.utValueBs = 50;
    customParams.singleDeductionUt = 800;

    const result = calculateIslr({
      fiscalParameters: customParams,
      annualNetEnrichmentBs: 150000, // 3,000 UT at UT = 50
      deduction: { regime: 'itemized', amountUt: 1200, amountBs: 60000 },
      dependentCount: 1,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: null,
    });

    // Taxable = 3000 - 1200 = 1800 UT -> Bracket 3 (12%, sub 75) -> 1800 * 0.12 - 75 = 141 UT
    // Rebates = 10 + 10 = 20 UT -> Fiscal Year Tax = 121 UT = Bs. 6,050.00
    expect(result.deductionRegime).toBe('itemized');
    expect(result.taxableEnrichmentUt).toBe(1800);
    expect(result.taxPerTariffUt).toBe(141);
    expect(result.fiscalYearTaxUt).toBe(121);
    expect(result.fiscalYearTaxBs).toBe(6050);
    expect(result.taxPayableUsd).toBeNull();
    expect(result.annualNetEnrichmentUsd).toBeNull();
    expect(result.effectiveRatePercent).toBe(4.03); // 121 / 3000 * 100 = 4.0333... -> 4.03
  });

  it('preserves exact Bs for itemized deductions without Bs -> UT -> Bs round-trip drift', () => {
    const customParams = createDefaultFiscalParameters();
    customParams.utValueBs = 300; // Large UT where 4-decimal UT round-trip drifts by centavos

    // 100.01 / 300 = 0.333366... -> 0.3334 UT; 0.3334 * 300 = 100.02 (drift if converted back)
    const result = calculateIslr({
      fiscalParameters: customParams,
      annualNetEnrichmentBs: 500000,
      deduction: { regime: 'itemized', amountUt: 0.3334, amountBs: 100.01 },
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: null,
    });

    expect(result.configuredDeductionBs).toBe(100.01);
    expect(result.appliedDeductionBs).toBe(100.01);

    // When net enrichment <= configured deduction, appliedDeductionBs preserves exact annualNetEnrichmentBs
    const cappedByIncome = calculateIslr({
      fiscalParameters: customParams,
      annualNetEnrichmentBs: 100.01,
      deduction: { regime: 'itemized', amountUt: 10, amountBs: 3000 },
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: null,
    });

    expect(cappedByIncome.appliedDeductionBs).toBe(100.01);
  });
});
