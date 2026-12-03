import { describe, expect, it } from 'vitest';
import {
  cloneFiscalParameters,
  createDefaultFiscalParameters,
  FISCAL_YEAR_MAX,
  FISCAL_YEAR_MIN,
  isFiscalParametersCustomized,
  isValidFiscalParameters,
  OFFICIAL_FISCAL_PARAMETERS,
  resolveFiscalParameters,
  TARIFA_1_BRACKET_COUNT,
} from './fiscal-parameters.js';

describe('fiscal-parameters', () => {
  it('exposes verified official SENIAT defaults and Tarifa N° 1 brackets', () => {
    expect(OFFICIAL_FISCAL_PARAMETERS.fiscalYear).toBe(2026);
    expect(OFFICIAL_FISCAL_PARAMETERS.utValueBs).toBe(43);
    expect(OFFICIAL_FISCAL_PARAMETERS.filingThresholdNetUt).toBe(1000);
    expect(OFFICIAL_FISCAL_PARAMETERS.filingThresholdGrossUt).toBe(1500);
    expect(OFFICIAL_FISCAL_PARAMETERS.singleDeductionUt).toBe(774);
    expect(OFFICIAL_FISCAL_PARAMETERS.mortgageInterestCapUt).toBe(1000);
    expect(OFFICIAL_FISCAL_PARAMETERS.rentCapUt).toBe(800);
    expect(OFFICIAL_FISCAL_PARAMETERS.personalRebateUt).toBe(10);
    expect(OFFICIAL_FISCAL_PARAMETERS.dependentRebateUt).toBe(10);
    expect(OFFICIAL_FISCAL_PARAMETERS.brackets).toHaveLength(TARIFA_1_BRACKET_COUNT);
    expect(isValidFiscalParameters(OFFICIAL_FISCAL_PARAMETERS)).toBe(true);
    expect(isFiscalParametersCustomized(OFFICIAL_FISCAL_PARAMETERS)).toBe(false);
  });

  it('deep-clones parameters so mutations never affect the source object', () => {
    const cloned = cloneFiscalParameters(OFFICIAL_FISCAL_PARAMETERS);
    expect(cloned).toEqual(OFFICIAL_FISCAL_PARAMETERS);
    expect(cloned).not.toBe(OFFICIAL_FISCAL_PARAMETERS);
    expect(cloned.utReference).not.toBe(OFFICIAL_FISCAL_PARAMETERS.utReference);
    expect(cloned.brackets).not.toBe(OFFICIAL_FISCAL_PARAMETERS.brackets);
    expect(cloned.brackets[0]).not.toBe(OFFICIAL_FISCAL_PARAMETERS.brackets[0]);
  });

  it('resolves valid partial overrides and falls back to official defaults on invalid overrides', () => {
    const custom = resolveFiscalParameters({
      fiscalYear: 2027,
      utValueBs: 50,
      singleDeductionUt: 800,
    });

    expect(custom.fiscalYear).toBe(2027);
    expect(custom.utValueBs).toBe(50);
    expect(custom.singleDeductionUt).toBe(800);
    expect(custom.brackets).toEqual(OFFICIAL_FISCAL_PARAMETERS.brackets);
    expect(isFiscalParametersCustomized(custom)).toBe(true);

    // Invalid override falls back safely to official defaults
    expect(resolveFiscalParameters({ utValueBs: 0 })).toEqual(OFFICIAL_FISCAL_PARAMETERS);
    expect(resolveFiscalParameters({ fiscalYear: FISCAL_YEAR_MIN - 1 })).toEqual(
      OFFICIAL_FISCAL_PARAMETERS,
    );
    expect(resolveFiscalParameters(null)).toEqual(OFFICIAL_FISCAL_PARAMETERS);
  });

  it('rejects malformed FiscalParameters structures via isValidFiscalParameters', () => {
    expect(isValidFiscalParameters(null)).toBe(false);
    expect(isValidFiscalParameters({})).toBe(false);

    const invalidYear = createDefaultFiscalParameters();
    invalidYear.fiscalYear = FISCAL_YEAR_MAX + 1;
    expect(isValidFiscalParameters(invalidYear)).toBe(false);

    const zeroUt = createDefaultFiscalParameters();
    zeroUt.utValueBs = 0;
    expect(isValidFiscalParameters(zeroUt)).toBe(false);

    const emptyRef = createDefaultFiscalParameters();
    emptyRef.utReference = { gazetteReference: '   ', effectiveDate: '2025-06-02' };
    expect(isValidFiscalParameters(emptyRef)).toBe(false);

    const negativeScalar = createDefaultFiscalParameters();
    negativeScalar.rentCapUt = -1;
    expect(isValidFiscalParameters(negativeScalar)).toBe(false);

    const tooFewBrackets = createDefaultFiscalParameters();
    tooFewBrackets.brackets = tooFewBrackets.brackets.slice(0, 7);
    expect(isValidFiscalParameters(tooFewBrackets)).toBe(false);

    const gappedBrackets = createDefaultFiscalParameters();
    gappedBrackets.brackets = gappedBrackets.brackets.map((b, i) =>
      i === 1 ? { ...b, lowerBoundUt: 1100 } : b,
    );
    expect(isValidFiscalParameters(gappedBrackets)).toBe(false);

    const closedTopBracket = createDefaultFiscalParameters();
    closedTopBracket.brackets = closedTopBracket.brackets.map((b, i) =>
      i === 7 ? { ...b, upperBoundUt: 9000 } : b,
    );
    expect(isValidFiscalParameters(closedTopBracket)).toBe(false);

    const invalidRate = createDefaultFiscalParameters();
    invalidRate.brackets = invalidRate.brackets.map((b, i) =>
      i === 2 ? { ...b, ratePercent: 101 } : b,
    );
    expect(isValidFiscalParameters(invalidRate)).toBe(false);
  });

  it('detects bracket-level and scalar-level customizations accurately', () => {
    const editedBracket = createDefaultFiscalParameters();
    editedBracket.brackets = editedBracket.brackets.map((b, i) =>
      i === 0 ? { ...b, ratePercent: 7 } : b,
    );
    expect(isFiscalParametersCustomized(editedBracket)).toBe(true);
    expect(isFiscalParametersCustomized(createDefaultFiscalParameters())).toBe(false);
  });
});
