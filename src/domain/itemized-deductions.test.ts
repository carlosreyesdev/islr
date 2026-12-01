import { describe, expect, it } from 'vitest';
import type { BcvRateSeries } from './bcv-rates';
import { createDefaultFiscalParameters, OFFICIAL_FISCAL_PARAMETERS } from './fiscal-parameters';
import {
  compareDeductionRegimes,
  createEmptyDatedMonetaryDraft,
  createInitialItemizedDeductionsDraft,
  type ItemizedDeductionsContext,
  resolveDeductionField,
  resolveItemizedDeductions,
} from './itemized-deductions';
import { utToBs } from './numeric';

const SAMPLE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-10T12:00:00.000Z',
  points: [
    { date: '2026-03-05', rateBs: 64.5 },
    { date: '2026-03-06', rateBs: 65.0 },
    { date: '2026-03-09', rateBs: 65.5 },
    { date: '2026-03-10', rateBs: 66.0 },
  ],
};

const ZERO_CREDITS = {
  withholdingsBs: 0,
  advancesBs: 0,
  priorCreditsBs: 0,
};

function makeContext(overrides?: Partial<ItemizedDeductionsContext>): ItemizedDeductionsContext {
  return {
    bcvSeries: SAMPLE_BCV_SERIES,
    fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
    globalReferenceRateBs: 66.0,
    globalReferenceRateDate: '2026-03-10',
    ...overrides,
  };
}

describe('resolveDeductionField', () => {
  it('resolves empty Bs and USD drafts to 0 without spurious errors (even offline)', () => {
    const emptyBs = createEmptyDatedMonetaryDraft('2026-03-06', 'Bs');
    const resolvedBs = resolveDeductionField(
      emptyBs,
      makeContext({ bcvSeries: null, globalReferenceRateBs: null, globalReferenceRateDate: null }),
    );
    expect(resolvedBs.isValid).toBe(true);
    expect(resolvedBs.amountBs).toBe(0);
    expect(resolvedBs.amountUt).toBe(0);
    expect(resolvedBs.rateSource).toBe('not-applicable');

    const emptyUsd = createEmptyDatedMonetaryDraft('2026-03-06', 'USD');
    const resolvedUsd = resolveDeductionField(
      emptyUsd,
      makeContext({ bcvSeries: null, globalReferenceRateBs: null, globalReferenceRateDate: null }),
    );
    expect(resolvedUsd.isValid).toBe(true);
    expect(resolvedUsd.rateSource).toBe('missing');
    expect(resolvedUsd.errors.rate).toBeUndefined();
    expect(resolvedUsd.amountBs).toBe(0);
  });

  it('preserves exact Bs amounts and skips date validation for Bs currency', () => {
    const draft = {
      ...createEmptyDatedMonetaryDraft('invalid-date', 'Bs'),
      amountDraft: '12.345,67',
    };
    const resolved = resolveDeductionField(draft, makeContext());
    expect(resolved.isValid).toBe(true);
    expect(resolved.amountBs).toBe(12345.67);
    expect(resolved.originalAmount).toBe(12345.67);
    expect(resolved.errors.date).toBeUndefined();
  });

  it('rejects non-numeric and negative amounts safely', () => {
    const invalid = {
      ...createEmptyDatedMonetaryDraft('2026-03-06', 'Bs'),
      amountDraft: 'abc',
    };
    const resolvedInvalid = resolveDeductionField(invalid, makeContext());
    expect(resolvedInvalid.isValid).toBe(false);
    expect(resolvedInvalid.errors.amount).toBeDefined();
    expect(resolvedInvalid.amountBs).toBe(0);

    const negative = {
      ...createEmptyDatedMonetaryDraft('2026-03-06', 'Bs'),
      amountDraft: '-100',
    };
    const resolvedNegative = resolveDeductionField(negative, makeContext());
    expect(resolvedNegative.isValid).toBe(false);
    expect(resolvedNegative.errors.amount).toBeDefined();
    expect(resolvedNegative.amountBs).toBe(0);
  });

  it('Edge Case 3: resolves USD expenses via exact BCV, prior business day (weekend), future latest fallback, reference fallback, manual override, and offline error', () => {
    // Exact business day (2026-03-06 -> 65.0)
    const exact = resolveDeductionField(
      { ...createEmptyDatedMonetaryDraft('2026-03-06', 'USD'), amountDraft: '100' },
      makeContext(),
    );
    expect(exact.isValid).toBe(true);
    expect(exact.rateSource).toBe('bcv-official');
    expect(exact.effectiveRateBs).toBe(65.0);
    expect(exact.rateEffectiveDate).toBe('2026-03-06');
    expect(exact.amountBs).toBe(6500);

    // Weekend (Saturday 2026-03-07 -> Friday 2026-03-06 @ 65.0)
    const weekend = resolveDeductionField(
      { ...createEmptyDatedMonetaryDraft('2026-03-07', 'USD'), amountDraft: '200' },
      makeContext(),
    );
    expect(weekend.isValid).toBe(true);
    expect(weekend.rateSource).toBe('bcv-prior-business-day');
    expect(weekend.effectiveRateBs).toBe(65.0);
    expect(weekend.rateEffectiveDate).toBe('2026-03-06');
    expect(weekend.amountBs).toBe(13000);

    // Future date (2026-03-20 -> latest 2026-03-10 @ 66.0)
    const future = resolveDeductionField(
      { ...createEmptyDatedMonetaryDraft('2026-03-20', 'USD'), amountDraft: '50' },
      makeContext(),
    );
    expect(future.isValid).toBe(true);
    expect(future.rateSource).toBe('bcv-latest-fallback');
    expect(future.effectiveRateBs).toBe(66.0);
    expect(future.rateEffectiveDate).toBe('2026-03-10');
    expect(future.amountBs).toBe(3300);

    // Reference fallback when series is null
    const refFallback = resolveDeductionField(
      { ...createEmptyDatedMonetaryDraft('2026-03-06', 'USD'), amountDraft: '100' },
      makeContext({
        bcvSeries: null,
        globalReferenceRateBs: 70.0,
        globalReferenceRateDate: '2026-03-10',
      }),
    );
    expect(refFallback.isValid).toBe(true);
    expect(refFallback.rateSource).toBe('reference-fallback');
    expect(refFallback.effectiveRateBs).toBe(70.0);
    expect(refFallback.amountBs).toBe(7000);

    // Manual override
    const manual = resolveDeductionField(
      {
        ...createEmptyDatedMonetaryDraft('2026-03-06', 'USD'),
        amountDraft: '100',
        rateDraft: '72,5',
        isManualRate: true,
        lastValidManualRateBs: 72.5,
      },
      makeContext(),
    );
    expect(manual.isValid).toBe(true);
    expect(manual.rateSource).toBe('manual');
    expect(manual.effectiveRateBs).toBe(72.5);
    expect(manual.suggestedBcvRateBs).toBe(65.0);
    expect(manual.amountBs).toBe(7250);

    // Invalid manual override keeps last valid manual rate and emits error
    const invalidManual = resolveDeductionField(
      {
        ...createEmptyDatedMonetaryDraft('2026-03-06', 'USD'),
        amountDraft: '100',
        rateDraft: '0',
        isManualRate: true,
        lastValidManualRateBs: 72.5,
      },
      makeContext(),
    );
    expect(invalidManual.isValid).toBe(false);
    expect(invalidManual.errors.rate).toBeDefined();
    expect(invalidManual.effectiveRateBs).toBe(72.5);
    expect(invalidManual.amountBs).toBe(7250);

    // Offline missing rate with positive USD amount emits error
    const offlineMissing = resolveDeductionField(
      { ...createEmptyDatedMonetaryDraft('2026-03-06', 'USD'), amountDraft: '100' },
      makeContext({ bcvSeries: null, globalReferenceRateBs: null, globalReferenceRateDate: null }),
    );
    expect(offlineMissing.isValid).toBe(false);
    expect(offlineMissing.rateSource).toBe('missing');
    expect(offlineMissing.errors.rate).toBeDefined();
    expect(offlineMissing.amountBs).toBe(0);

    // Invalid date on USD field
    const invalidDate = resolveDeductionField(
      {
        ...createEmptyDatedMonetaryDraft('2026-03-06', 'USD'),
        date: 'not-a-date',
        amountDraft: '100',
      },
      makeContext(),
    );
    expect(invalidDate.isValid).toBe(false);
    expect(invalidDate.errors.date).toBeDefined();
  });
});

describe('resolveItemizedDeductions', () => {
  it('sums uncapped categories (education, HCM, medical) without caps', () => {
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.education.amountDraft = '43000'; // 1,000 UT
    draft.hcmInsurance.amountDraft = '86000'; // 2,000 UT
    draft.medicalServices.amountDraft = '21500'; // 500 UT

    const resolved = resolveItemizedDeductions(draft, makeContext());
    expect(resolved.hasErrors).toBe(false);
    expect(resolved.hasAnyEnteredAmount).toBe(true);
    expect(resolved.totalEnteredBs).toBe(150500);
    expect(resolved.totalAllowedBs).toBe(150500);
    expect(resolved.totalAllowedUt).toBe(3500);
    expect(resolved.housing.type).toBe('none');
    expect(resolved.housing.allowedBs).toBe(0);
  });

  it('AC1: enforces housing mutual exclusion and ignores inactive housing drafts and their errors', () => {
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.mortgage.amountDraft = '43000'; // 1,000 UT
    draft.rent.amountDraft = 'invalid-number';

    // When housingType is 'mortgage', rent is ignored (0 contribution, no error)
    draft.housingType = 'mortgage';
    const mortgageActive = resolveItemizedDeductions(draft, makeContext());
    expect(mortgageActive.housing.type).toBe('mortgage');
    expect(mortgageActive.housing.allowedUt).toBe(1000);
    expect(mortgageActive.totalAllowedUt).toBe(1000);
    expect(mortgageActive.hasErrors).toBe(false);

    // When housingType switches to 'rent' with valid rent and invalid mortgage, mortgage is ignored
    draft.mortgage.amountDraft = '-500';
    draft.rent.amountDraft = '21500'; // 500 UT
    draft.housingType = 'rent';
    const rentActive = resolveItemizedDeductions(draft, makeContext());
    expect(rentActive.housing.type).toBe('rent');
    expect(rentActive.housing.allowedUt).toBe(500);
    expect(rentActive.totalAllowedUt).toBe(500);
    expect(rentActive.hasErrors).toBe(false);

    // When housingType switches to 'none', both are ignored
    draft.housingType = 'none';
    const noneActive = resolveItemizedDeductions(draft, makeContext());
    expect(noneActive.housing.activeField).toBeNull();
    expect(noneActive.housing.allowedBs).toBe(0);
    expect(noneActive.totalAllowedBs).toBe(0);
    expect(noneActive.hasErrors).toBe(false);
  });

  it('AC2: caps mortgage interest at 1,000 UT when 1,300 UT is entered, and does not cap at exact 1,000 UT', () => {
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.housingType = 'mortgage';
    draft.mortgage.amountDraft = '55900'; // 1,300 UT at 43 Bs/UT

    const capped = resolveItemizedDeductions(draft, makeContext());
    expect(capped.housing.isCapped).toBe(true);
    expect(capped.housing.capUt).toBe(1000);
    expect(capped.housing.capBs).toBe(43000);
    expect(capped.housing.enteredUt).toBe(1300);
    expect(capped.housing.enteredBs).toBe(55900);
    expect(capped.housing.allowedUt).toBe(1000);
    expect(capped.housing.allowedBs).toBe(43000);
    expect(capped.housing.excessUt).toBe(300);
    expect(capped.housing.excessBs).toBe(12900);
    expect(capped.totalEnteredUt).toBe(1300);
    expect(capped.totalAllowedUt).toBe(1000);

    // Exact boundary 1,000 UT -> not capped
    draft.mortgage.amountDraft = '43000';
    const exact = resolveItemizedDeductions(draft, makeContext());
    expect(exact.housing.isCapped).toBe(false);
    expect(exact.housing.allowedUt).toBe(1000);
    expect(exact.housing.excessUt).toBe(0);
    expect(exact.housing.excessBs).toBe(0);
  });

  it('AC3: caps primary residence rent at 800 UT when 950 UT is entered, and does not cap at exact 800 UT', () => {
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.housingType = 'rent';
    draft.rent.amountDraft = '40850'; // 950 UT at 43 Bs/UT

    const capped = resolveItemizedDeductions(draft, makeContext());
    expect(capped.housing.isCapped).toBe(true);
    expect(capped.housing.capUt).toBe(800);
    expect(capped.housing.capBs).toBe(34400);
    expect(capped.housing.enteredUt).toBe(950);
    expect(capped.housing.enteredBs).toBe(40850);
    expect(capped.housing.allowedUt).toBe(800);
    expect(capped.housing.allowedBs).toBe(34400);
    expect(capped.housing.excessUt).toBe(150);
    expect(capped.housing.excessBs).toBe(6450);

    // Exact boundary 800 UT -> not capped
    draft.rent.amountDraft = '34400';
    const exact = resolveItemizedDeductions(draft, makeContext());
    expect(exact.housing.isCapped).toBe(false);
    expect(exact.housing.allowedUt).toBe(800);
    expect(exact.housing.excessUt).toBe(0);
  });

  it('respects custom housing caps (including 0 UT cap) and USD-entered capped housing expenses', () => {
    const customParams = createDefaultFiscalParameters();
    customParams.mortgageInterestCapUt = 500;
    customParams.rentCapUt = 0;

    // USD mortgage: 1,000 USD * 65 Bs/USD = 65,000 Bs = 1,511.6279 UT -> capped at 500 UT (21,500 Bs)
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.housingType = 'mortgage';
    draft.mortgage.currency = 'USD';
    draft.mortgage.amountDraft = '1000';

    const cappedUsd = resolveItemizedDeductions(
      draft,
      makeContext({ fiscalParameters: customParams }),
    );
    expect(cappedUsd.housing.isCapped).toBe(true);
    expect(cappedUsd.housing.enteredBs).toBe(65000);
    expect(cappedUsd.housing.allowedUt).toBe(500);
    expect(cappedUsd.housing.allowedBs).toBe(21500);
    expect(cappedUsd.housing.excessBs).toBe(43500);

    // Rent with 0 UT cap -> any positive rent is capped to 0
    draft.housingType = 'rent';
    draft.rent.amountDraft = '1000';
    const zeroCapRent = resolveItemizedDeductions(
      draft,
      makeContext({ fiscalParameters: customParams }),
    );
    expect(zeroCapRent.housing.isCapped).toBe(true);
    expect(zeroCapRent.housing.allowedBs).toBe(0);
    expect(zeroCapRent.housing.excessBs).toBe(1000);
  });
});

describe('compareDeductionRegimes', () => {
  const params = OFFICIAL_FISCAL_PARAMETERS; // UT = 43, singleDeduction = 774

  it('AC4: recommends Itemized with exact Bs, UT, and USD savings when itemized > 774 UT', () => {
    // Net income = 2,774 UT (Bs. 119,282.00)
    // Single (774 UT): taxable = 2,000 UT -> Bracket 3 (12%, sub 75) -> tariff = 165 UT -> rebates 10 UT -> tax = 155 UT (Bs. 6,665.00)
    // Itemized (1,274 UT = 1,000 UT mortgage + 274 UT medical): taxable = 1,500 UT -> Bracket 2 (9%, sub 30) -> tariff = 105 UT -> rebates 10 UT -> tax = 95 UT (Bs. 4,085.00)
    // Savings = 60 UT = Bs. 2,580.00; at 66 Bs/USD -> USD 39.09
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.housingType = 'mortgage';
    draft.mortgage.amountDraft = String(utToBs(1000, params.utValueBs)); // 43,000
    draft.medicalServices.amountDraft = String(utToBs(274, params.utValueBs)); // 11,782

    const itemized = resolveItemizedDeductions(draft, makeContext());
    const comparison = compareDeductionRegimes({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(2774, params.utValueBs),
      itemizedDeductions: itemized,
      regimeSelection: 'auto',
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 66,
    });

    expect(comparison.recommendation).toBe('itemized');
    expect(comparison.optimalRegime).toBe('itemized');
    expect(comparison.activeRegime).toBe('itemized');
    expect(comparison.isTie).toBe(false);
    expect(comparison.isSuboptimalManualSelection).toBe(false);
    expect(comparison.singleResult.fiscalYearTaxUt).toBe(155);
    expect(comparison.itemizedResult.fiscalYearTaxUt).toBe(95);
    expect(comparison.savingsUt).toBe(60);
    expect(comparison.savingsBs).toBe(2580);
    expect(comparison.savingsUsd).toBe(39.09);
    expect(comparison.deductionDeltaUt).toBe(500);
    expect(comparison.activeResult).toBe(comparison.itemizedResult);
  });

  it('AC4: recommends Single with exact savings when itemized < 774 UT', () => {
    // Net income = 2,774 UT; itemized = 274 UT -> taxable = 2,500 UT -> Bracket 4 (16%, sub 155) -> tariff = 245 UT -> rebates 10 -> tax = 235 UT
    // Single (774 UT): tax = 155 UT -> Single saves 80 UT = Bs. 3,440.00
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.education.amountDraft = String(utToBs(274, params.utValueBs));

    const itemized = resolveItemizedDeductions(draft, makeContext());
    const comparison = compareDeductionRegimes({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(2774, params.utValueBs),
      itemizedDeductions: itemized,
      regimeSelection: 'auto',
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 66,
    });

    expect(comparison.recommendation).toBe('single');
    expect(comparison.optimalRegime).toBe('single');
    expect(comparison.activeRegime).toBe('single');
    expect(comparison.isTie).toBe(false);
    expect(comparison.savingsUt).toBe(80);
    expect(comparison.savingsBs).toBe(3440);
    expect(comparison.savingsUsd).toBe(52.12);
    expect(comparison.deductionDeltaUt).toBe(-500);
  });

  it('AC4: detects tie-equal-tax when itemized === single deduction with positive tax', () => {
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.education.amountDraft = String(utToBs(774, params.utValueBs));

    const itemized = resolveItemizedDeductions(draft, makeContext());
    const comparison = compareDeductionRegimes({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(2774, params.utValueBs),
      itemizedDeductions: itemized,
      regimeSelection: 'auto',
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 66,
    });

    expect(comparison.recommendation).toBe('tie-equal-tax');
    expect(comparison.optimalRegime).toBe('single');
    expect(comparison.activeRegime).toBe('single');
    expect(comparison.isTie).toBe(true);
    expect(comparison.savingsBs).toBe(0);
    expect(comparison.savingsUt).toBe(0);
    expect(comparison.savingsUsd).toBe(0);
    expect(comparison.isSuboptimalManualSelection).toBe(false);
  });

  it('Edge Case 1: returns tie-zero-tax with 0 savings when both regimes yield Bs. 0,00 tax (low income or rebate-zeroed)', () => {
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.education.amountDraft = String(utToBs(1500, params.utValueBs)); // Much higher than 774 UT!

    const itemized = resolveItemizedDeductions(draft, makeContext());

    // Low income (700 UT <= 774 UT)
    const lowIncome = compareDeductionRegimes({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(700, params.utValueBs),
      itemizedDeductions: itemized,
      regimeSelection: 'auto',
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 66,
    });

    expect(lowIncome.recommendation).toBe('tie-zero-tax');
    expect(lowIncome.isTie).toBe(true);
    expect(lowIncome.optimalRegime).toBe('single');
    expect(lowIncome.savingsBs).toBe(0);
    expect(lowIncome.savingsUt).toBe(0);
    expect(lowIncome.savingsUsd).toBe(0);

    // Income slightly above 774 UT where rebates fully absorb tariff tax in BOTH regimes
    // Net = 900 UT -> Single taxable = 126 UT -> 6% = 7.56 UT < 10 UT personal rebate -> 0 Bs tax
    const rebateZeroed = compareDeductionRegimes({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(900, params.utValueBs),
      itemizedDeductions: itemized,
      regimeSelection: 'auto',
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: null,
    });

    expect(rebateZeroed.recommendation).toBe('tie-zero-tax');
    expect(rebateZeroed.savingsBs).toBe(0);
    expect(rebateZeroed.savingsUt).toBe(0);
    expect(rebateZeroed.savingsUsd).toBeNull();
  });

  it('AC5: supports manual regime selection and reports suboptimal penalty accurately', () => {
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.housingType = 'mortgage';
    draft.mortgage.amountDraft = String(utToBs(1000, params.utValueBs));
    draft.medicalServices.amountDraft = String(utToBs(274, params.utValueBs));
    const itemized = resolveItemizedDeductions(draft, makeContext());

    // Optimal is itemized (saves Bs. 2,580), user manually picks 'single'
    const manualSingle = compareDeductionRegimes({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(2774, params.utValueBs),
      itemizedDeductions: itemized,
      regimeSelection: 'single',
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 66,
    });

    expect(manualSingle.optimalRegime).toBe('itemized');
    expect(manualSingle.activeRegime).toBe('single');
    expect(manualSingle.activeResult).toBe(manualSingle.singleResult);
    expect(manualSingle.isSuboptimalManualSelection).toBe(true);
    expect(manualSingle.manualSelectionPenaltyBs).toBe(2580);
    expect(manualSingle.manualSelectionPenaltyUt).toBe(60);
    expect(manualSingle.manualSelectionPenaltyUsd).toBe(39.09);

    // User manually picks 'itemized' (which matches optimal) -> no penalty
    const manualItemized = compareDeductionRegimes({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(2774, params.utValueBs),
      itemizedDeductions: itemized,
      regimeSelection: 'itemized',
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 66,
    });

    expect(manualItemized.activeRegime).toBe('itemized');
    expect(manualItemized.isSuboptimalManualSelection).toBe(false);
    expect(manualItemized.manualSelectionPenaltyBs).toBe(0);
  });

  it('computes identical exact tax savings even when credits yield Saldo a favor in both regimes', () => {
    const draft = createInitialItemizedDeductionsDraft('2026-03-06');
    draft.housingType = 'mortgage';
    draft.mortgage.amountDraft = String(utToBs(1000, params.utValueBs));
    draft.medicalServices.amountDraft = String(utToBs(274, params.utValueBs));
    const itemized = resolveItemizedDeductions(draft, makeContext());

    // Withholdings Bs. 10,000 exceed both Single tax (Bs. 6,665) and Itemized tax (Bs. 4,085)
    // Single credit = Bs. 3,335; Itemized credit = Bs. 5,915 -> Difference = Bs. 2,580
    const comparison = compareDeductionRegimes({
      fiscalParameters: params,
      annualNetEnrichmentBs: utToBs(2774, params.utValueBs),
      itemizedDeductions: itemized,
      regimeSelection: 'auto',
      dependentCount: 0,
      credits: { withholdingsBs: 10000, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 66,
    });

    expect(comparison.singleResult.outcome).toBe('tax-credit');
    expect(comparison.itemizedResult.outcome).toBe('tax-credit');
    expect(comparison.recommendation).toBe('itemized');
    expect(comparison.savingsBs).toBe(2580);
    expect(comparison.itemizedResult.taxCreditBs - comparison.singleResult.taxCreditBs).toBe(2580);
  });
});
