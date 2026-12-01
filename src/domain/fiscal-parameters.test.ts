import { describe, expect, it } from 'vitest';
import {
  createDefaultFiscalParameters,
  formatEffectiveDateEsVe,
  hasValidationErrors,
  isFiscalParametersCustomized,
  isValidFiscalParameters,
  OFFICIAL_FISCAL_PARAMETERS,
  toFiscalParametersDraft,
  updateDraftBracketField,
  updateDraftScalar,
  validateFiscalParametersDraft,
} from './fiscal-parameters';

describe('fiscal-parameters domain module', () => {
  it('preloads official Venezuelan ISLR defaults (AC1)', () => {
    expect(OFFICIAL_FISCAL_PARAMETERS.fiscalYear).toBe(2026);
    expect(OFFICIAL_FISCAL_PARAMETERS.utValueBs).toBe(43);
    expect(OFFICIAL_FISCAL_PARAMETERS.utReference.gazetteReference).toContain('43.140');
    expect(OFFICIAL_FISCAL_PARAMETERS.utReference.gazetteReference).toContain('SNAT/2025/000048');
    expect(OFFICIAL_FISCAL_PARAMETERS.utReference.effectiveDate).toBe('2025-06-02');
    expect(formatEffectiveDateEsVe(OFFICIAL_FISCAL_PARAMETERS.utReference.effectiveDate)).toBe(
      '02/06/2025',
    );

    expect(OFFICIAL_FISCAL_PARAMETERS.filingThresholdNetUt).toBe(1000);
    expect(OFFICIAL_FISCAL_PARAMETERS.filingThresholdGrossUt).toBe(1500);
    expect(OFFICIAL_FISCAL_PARAMETERS.singleDeductionUt).toBe(774);
    expect(OFFICIAL_FISCAL_PARAMETERS.mortgageInterestCapUt).toBe(1000);
    expect(OFFICIAL_FISCAL_PARAMETERS.rentCapUt).toBe(800);
    expect(OFFICIAL_FISCAL_PARAMETERS.personalRebateUt).toBe(10);
    expect(OFFICIAL_FISCAL_PARAMETERS.dependentRebateUt).toBe(10);

    expect(OFFICIAL_FISCAL_PARAMETERS.brackets).toEqual([
      { id: 1, lowerBoundUt: 0, upperBoundUt: 1000, ratePercent: 6, subtrahendUt: 0 },
      { id: 2, lowerBoundUt: 1000, upperBoundUt: 1500, ratePercent: 9, subtrahendUt: 30 },
      { id: 3, lowerBoundUt: 1500, upperBoundUt: 2000, ratePercent: 12, subtrahendUt: 75 },
      { id: 4, lowerBoundUt: 2000, upperBoundUt: 2500, ratePercent: 16, subtrahendUt: 155 },
      { id: 5, lowerBoundUt: 2500, upperBoundUt: 3000, ratePercent: 20, subtrahendUt: 255 },
      { id: 6, lowerBoundUt: 3000, upperBoundUt: 4000, ratePercent: 24, subtrahendUt: 375 },
      { id: 7, lowerBoundUt: 4000, upperBoundUt: 6000, ratePercent: 29, subtrahendUt: 575 },
      { id: 8, lowerBoundUt: 6000, upperBoundUt: null, ratePercent: 34, subtrahendUt: 875 },
    ]);

    expect(Object.isFrozen(OFFICIAL_FISCAL_PARAMETERS)).toBe(true);
    expect(Object.isFrozen(OFFICIAL_FISCAL_PARAMETERS.brackets)).toBe(true);
    expect(isValidFiscalParameters(OFFICIAL_FISCAL_PARAMETERS)).toBe(true);
  });

  it('detects customization on scalar and bracket edits and resets on defaults (AC2 & AC3)', () => {
    const defaults = createDefaultFiscalParameters();
    expect(isFiscalParametersCustomized(defaults)).toBe(false);

    const modifiedUt = { ...defaults, utValueBs: 43.5 };
    expect(isFiscalParametersCustomized(modifiedUt)).toBe(true);

    const modifiedBracket = {
      ...defaults,
      brackets: defaults.brackets.map((bracket, index) =>
        index === 0 ? { ...bracket, ratePercent: 7 } : bracket,
      ),
    };
    expect(isFiscalParametersCustomized(modifiedBracket)).toBe(true);

    const restored = createDefaultFiscalParameters();
    expect(isFiscalParametersCustomized(restored)).toBe(false);
  });

  it('links consecutive bracket lower bounds when editing upperBoundUt', () => {
    const draft = toFiscalParametersDraft(OFFICIAL_FISCAL_PARAMETERS);
    const updated = updateDraftBracketField(draft, 0, 'upperBoundUt', '1200');

    expect(updated.brackets[0]?.upperBoundUt).toBe('1200');
    expect(updated.brackets[1]?.lowerBoundUt).toBe('1200');

    // Editing upperBoundUt on the last (unbounded) bracket is ignored
    const unchangedLast = updateDraftBracketField(updated, 7, 'upperBoundUt', '9000');
    expect(unchangedLast.brackets[7]?.upperBoundUt).toBe('');
  });

  it('validates invalid scalar inputs and preserves safe fallback without NaN/Infinity (AC4)', () => {
    const fallback = createDefaultFiscalParameters();
    const baseDraft = toFiscalParametersDraft(fallback);

    for (const invalidUt of ['0', '-5', '', 'abc', 'Infinity']) {
      const draft = updateDraftScalar(baseDraft, 'utValueBs', invalidUt);
      const result = validateFiscalParametersDraft(draft, fallback);

      expect(result.isValid).toBe(false);
      expect(result.errors.fields.utValueBs).toBeTruthy();
      expect(result.effectiveParameters.utValueBs).toBe(43);
      expect(Number.isFinite(result.effectiveParameters.utValueBs)).toBe(true);
    }

    const negativeDeduction = updateDraftScalar(baseDraft, 'singleDeductionUt', '-10');
    const negResult = validateFiscalParametersDraft(negativeDeduction, fallback);
    expect(negResult.isValid).toBe(false);
    expect(negResult.errors.fields.singleDeductionUt).toBeTruthy();
    expect(negResult.effectiveParameters.singleDeductionUt).toBe(774);

    for (const badYear of ['2026.5', '1990', '2200', '']) {
      const badYearDraft = updateDraftScalar(baseDraft, 'fiscalYear', badYear);
      const yearResult = validateFiscalParametersDraft(badYearDraft, fallback);
      expect(yearResult.isValid).toBe(false);
      expect(yearResult.errors.fields.fiscalYear).toBeTruthy();
      expect(yearResult.effectiveParameters.fiscalYear).toBe(2026);
    }
  });

  it('validates invalid bracket rates, subtrahends, and disordered bounds with atomic fallback (AC4)', () => {
    const fallback = createDefaultFiscalParameters();
    const baseDraft = toFiscalParametersDraft(fallback);

    // Rate > 100% and negative rate
    for (const badRate of ['-1', '101', 'abc']) {
      const draft = updateDraftBracketField(baseDraft, 2, 'ratePercent', badRate);
      const result = validateFiscalParametersDraft(draft, fallback);

      expect(result.isValid).toBe(false);
      expect(result.errors.brackets[2]?.ratePercent).toBeTruthy();
      expect(result.effectiveParameters.brackets[2]?.ratePercent).toBe(12);
    }

    // Negative subtrahend
    const badSubtrahendDraft = updateDraftBracketField(baseDraft, 3, 'subtrahendUt', '-5');
    const subResult = validateFiscalParametersDraft(badSubtrahendDraft, fallback);
    expect(subResult.isValid).toBe(false);
    expect(subResult.errors.brackets[3]?.subtrahendUt).toBeTruthy();
    expect(subResult.effectiveParameters.brackets[3]?.subtrahendUt).toBe(155);

    // Disordered upper bound: bracket 2 upper (800) <= bracket 1 upper (1000)
    const disorderedDraft = updateDraftBracketField(baseDraft, 1, 'upperBoundUt', '800');
    const disorderedResult = validateFiscalParametersDraft(disorderedDraft, fallback);
    expect(disorderedResult.isValid).toBe(false);
    expect(disorderedResult.errors.brackets[1]?.upperBoundUt).toMatch(/mayor al límite inferior/i);
    expect(disorderedResult.effectiveParameters.brackets).toEqual(fallback.brackets);

    // Bracket 1 upper = 0
    const zeroUpperDraft = updateDraftBracketField(baseDraft, 0, 'upperBoundUt', '0');
    const zeroUpperResult = validateFiscalParametersDraft(zeroUpperDraft, fallback);
    expect(zeroUpperResult.isValid).toBe(false);
    expect(zeroUpperResult.errors.brackets[0]?.upperBoundUt).toBeTruthy();
    expect(zeroUpperResult.effectiveParameters.brackets).toEqual(fallback.brackets);

    // Valid scalar change still applies even when a bracket has an error (atomic bracket fallback)
    const mixedDraft = updateDraftBracketField(
      updateDraftScalar(baseDraft, 'utValueBs', '50'),
      0,
      'ratePercent',
      '120',
    );
    const mixedResult = validateFiscalParametersDraft(mixedDraft, fallback);
    expect(mixedResult.isValid).toBe(false);
    expect(hasValidationErrors(mixedResult.errors)).toBe(true);
    expect(mixedResult.effectiveParameters.utValueBs).toBe(50);
    expect(mixedResult.effectiveParameters.brackets).toEqual(fallback.brackets);
  });

  it('rejects malformed FiscalParameters structures via isValidFiscalParameters', () => {
    const valid = createDefaultFiscalParameters();
    expect(isValidFiscalParameters(valid)).toBe(true);
    expect(isValidFiscalParameters(null)).toBe(false);
    expect(isValidFiscalParameters({ ...valid, utValueBs: 0 })).toBe(false);
    expect(isValidFiscalParameters({ ...valid, utValueBs: Number.NaN })).toBe(false);
    expect(isValidFiscalParameters({ ...valid, brackets: valid.brackets.slice(0, 7) })).toBe(false);
    expect(
      isValidFiscalParameters({
        ...valid,
        brackets: valid.brackets.map((b, i) => (i === 1 ? { ...b, lowerBoundUt: 1100 } : b)),
      }),
    ).toBe(false);
    expect(
      isValidFiscalParameters({
        ...valid,
        brackets: valid.brackets.map((b, i) => (i === 7 ? { ...b, upperBoundUt: 9000 } : b)),
      }),
    ).toBe(false);
  });
});
