import { describe, expect, it } from 'vitest';
import {
  createEmptyMonetaryAdjustmentDraft,
  createInitialTaxAdjustmentsDraft,
  MAX_DEPENDENTS,
  MIN_DEPENDENTS,
  resolveMonetaryAdjustment,
  resolveTaxAdjustments,
  validateDependentCountDraft,
} from './tax-adjustments';

describe('validateDependentCountDraft', () => {
  it('accepts valid integers in 0..50 and resolves empty string to 0 without error', () => {
    expect(validateDependentCountDraft('', 3)).toEqual({ value: 0 });
    expect(validateDependentCountDraft('   ', 3)).toEqual({ value: 0 });
    expect(validateDependentCountDraft('0', 2)).toEqual({ value: 0 });
    expect(validateDependentCountDraft('4', 0)).toEqual({ value: 4 });
    expect(validateDependentCountDraft(String(MAX_DEPENDENTS), 1)).toEqual({
      value: MAX_DEPENDENTS,
    });
  });

  it('rejects decimals, negatives, out-of-range, and non-numeric strings while preserving fallback', () => {
    const dotDecimal = validateDependentCountDraft('1.5', 2);
    expect(dotDecimal.value).toBe(2);
    expect(dotDecimal.error).toMatch(/sin decimales/i);

    const commaDecimal = validateDependentCountDraft('2,5', 3);
    expect(commaDecimal.value).toBe(3);
    expect(commaDecimal.error).toMatch(/sin decimales/i);

    const negative = validateDependentCountDraft('-1', 4);
    expect(negative.value).toBe(4);
    expect(negative.error).toMatch(/negativa/i);

    const overMax = validateDependentCountDraft('51', 5);
    expect(overMax.value).toBe(5);
    expect(overMax.error).toMatch(/50/);

    const nonNumeric = validateDependentCountDraft('abc', 1);
    expect(nonNumeric.value).toBe(1);
    expect(nonNumeric.error).toMatch(/entero válido/i);
  });

  it('clamps invalid fallback values defensively', () => {
    expect(validateDependentCountDraft('abc', -10).value).toBe(MIN_DEPENDENTS);
    expect(validateDependentCountDraft('abc', 999).value).toBe(MAX_DEPENDENTS);
    expect(validateDependentCountDraft('abc', Number.NaN).value).toBe(MIN_DEPENDENTS);
  });
});

describe('resolveMonetaryAdjustment', () => {
  const defaultContext = { utValueBs: 43, globalReferenceRateBs: 65 };

  it('preserves direct Bs amounts exactly without currency conversion', () => {
    const draft = {
      ...createEmptyMonetaryAdjustmentDraft('Bs'),
      amountDraft: '15.432,75',
    };

    const resolved = resolveMonetaryAdjustment(draft, defaultContext);
    expect(resolved.isValid).toBe(true);
    expect(resolved.currency).toBe('Bs');
    expect(resolved.originalAmount).toBe(15432.75);
    expect(resolved.amountBs).toBe(15432.75);
    expect(resolved.amountUt).toBe(358.9012);
    expect(resolved.effectiveRateBs).toBeNull();
    expect(resolved.rateSource).toBe('not-applicable');
  });

  it('resolves empty drafts to 0 without error', () => {
    const bsEmpty = resolveMonetaryAdjustment(
      createEmptyMonetaryAdjustmentDraft('Bs'),
      defaultContext,
    );
    expect(bsEmpty.isValid).toBe(true);
    expect(bsEmpty.amountBs).toBe(0);
    expect(bsEmpty.amountUt).toBe(0);

    const usdEmptyNoRate = resolveMonetaryAdjustment(createEmptyMonetaryAdjustmentDraft('USD'), {
      utValueBs: 43,
      globalReferenceRateBs: null,
    });
    expect(usdEmptyNoRate.isValid).toBe(true);
    expect(usdEmptyNoRate.amountBs).toBe(0);
    expect(usdEmptyNoRate.rateSource).toBe('missing');
  });

  it('converts USD using global reference rate or manual rate override', () => {
    const refDraft = {
      ...createEmptyMonetaryAdjustmentDraft('USD'),
      amountDraft: '100',
    };
    const resolvedRef = resolveMonetaryAdjustment(refDraft, defaultContext);
    expect(resolvedRef.isValid).toBe(true);
    expect(resolvedRef.rateSource).toBe('reference');
    expect(resolvedRef.effectiveRateBs).toBe(65);
    expect(resolvedRef.amountBs).toBe(6500);
    expect(resolvedRef.amountUt).toBe(151.1628);

    const manualDraft = {
      ...createEmptyMonetaryAdjustmentDraft('USD'),
      amountDraft: '100',
      rateDraft: '70,25',
      isManualRate: true,
      lastValidManualRateBs: 70.25,
    };
    const resolvedManual = resolveMonetaryAdjustment(manualDraft, defaultContext);
    expect(resolvedManual.isValid).toBe(true);
    expect(resolvedManual.rateSource).toBe('manual');
    expect(resolvedManual.effectiveRateBs).toBe(70.25);
    expect(resolvedManual.amountBs).toBe(7025);
  });

  it('flags missing or invalid rates and invalid amounts without emitting NaN or Infinity', () => {
    const missingRate = resolveMonetaryAdjustment(
      { ...createEmptyMonetaryAdjustmentDraft('USD'), amountDraft: '250' },
      { utValueBs: 43, globalReferenceRateBs: null },
    );
    expect(missingRate.isValid).toBe(false);
    expect(missingRate.rateSource).toBe('missing');
    expect(missingRate.errors.rate).toMatch(/tasa manual/i);
    expect(missingRate.amountBs).toBe(0);
    expect(Number.isFinite(missingRate.amountUt)).toBe(true);

    const badManualRate = resolveMonetaryAdjustment(
      {
        ...createEmptyMonetaryAdjustmentDraft('USD'),
        amountDraft: '100',
        rateDraft: '0',
        isManualRate: true,
        lastValidManualRateBs: 68,
      },
      defaultContext,
    );
    expect(badManualRate.isValid).toBe(false);
    expect(badManualRate.errors.rate).toMatch(/mayor a 0/i);
    // Falls back safely to lastValidManualRateBs
    expect(badManualRate.effectiveRateBs).toBe(68);
    expect(badManualRate.amountBs).toBe(6800);

    const negativeAmount = resolveMonetaryAdjustment(
      { ...createEmptyMonetaryAdjustmentDraft('Bs'), amountDraft: '-50' },
      defaultContext,
    );
    expect(negativeAmount.isValid).toBe(false);
    expect(negativeAmount.errors.amount).toMatch(/negativo/i);
    expect(negativeAmount.amountBs).toBe(0);

    const malformedAmount = resolveMonetaryAdjustment(
      { ...createEmptyMonetaryAdjustmentDraft('Bs'), amountDraft: '12..5' },
      defaultContext,
    );
    expect(malformedAmount.isValid).toBe(false);
    expect(malformedAmount.errors.amount).toMatch(/numérico válido/i);
    expect(malformedAmount.amountBs).toBe(0);
  });
});

describe('resolveTaxAdjustments', () => {
  it('consolidates all three SENIAT credit fields and optional gross income override', () => {
    const draft = createInitialTaxAdjustmentsDraft();
    draft.dependentCountDraft = '2';
    draft.lastValidDependentCount = 2;
    draft.withholdings.amountDraft = '2.000,00';
    draft.advances = {
      currency: 'USD',
      amountDraft: '10',
      rateDraft: '',
      isManualRate: false,
      lastValidManualRateBs: null,
    };
    draft.priorCredits.amountDraft = '350,25';
    draft.grossIncomeOverride = {
      enabled: true,
      currency: 'Bs',
      amountDraft: '80.000,00',
      rateDraft: '',
      isManualRate: false,
      lastValidManualRateBs: null,
    };

    const resolved = resolveTaxAdjustments(draft, {
      utValueBs: 43,
      globalReferenceRateBs: 65,
    });

    expect(resolved.hasErrors).toBe(false);
    expect(resolved.dependentCount).toBe(2);
    expect(resolved.withholdings.amountBs).toBe(2000);
    expect(resolved.advances.amountBs).toBe(650);
    expect(resolved.priorCredits.amountBs).toBe(350.25);
    expect(resolved.totalCreditsBs).toBe(3000.25);
    expect(resolved.totalCreditsUt).toBe(69.7733);
    expect(resolved.grossIncomeOverride.enabled).toBe(true);
    expect(resolved.grossIncomeOverride.resolved?.amountBs).toBe(80000);
  });

  it('ignores gross income override errors when disabled', () => {
    const draft = createInitialTaxAdjustmentsDraft();
    draft.grossIncomeOverride.enabled = false;
    draft.grossIncomeOverride.amountDraft = 'invalid';

    const resolved = resolveTaxAdjustments(draft, {
      utValueBs: 43,
      globalReferenceRateBs: 65,
    });

    expect(resolved.grossIncomeOverride.resolved).toBeNull();
    expect(resolved.hasErrors).toBe(false);
  });
});
