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

describe('fiscal-parameters — 2026 ISLR reform defaults', () => {
  it('exposes the reformed default parameters and Tarifa N° 1 brackets', () => {
    expect(OFFICIAL_FISCAL_PARAMETERS.fiscalYear).toBe(2027);
    expect(OFFICIAL_FISCAL_PARAMETERS.utReference.basis).toBe('bcv-eur');
    expect(OFFICIAL_FISCAL_PARAMETERS.filingThresholdNetUt).toBe(8400);
    expect(OFFICIAL_FISCAL_PARAMETERS.exemptBaseUt).toBe(8400);
    expect(OFFICIAL_FISCAL_PARAMETERS.educationCapUt).toBe(2730);
    expect(OFFICIAL_FISCAL_PARAMETERS.healthCapUt).toBe(10920);
    expect(OFFICIAL_FISCAL_PARAMETERS.catastrophicHealthCapUt).toBe(25200);
    expect(OFFICIAL_FISCAL_PARAMETERS.housingCapUt).toBe(2730);
    expect(OFFICIAL_FISCAL_PARAMETERS.foodCapUt).toBe(2730);
    expect(OFFICIAL_FISCAL_PARAMETERS.clothingCapUt).toBe(2730);
    expect(OFFICIAL_FISCAL_PARAMETERS.globalDeductionCapUt).toBe(10920);
    expect(OFFICIAL_FISCAL_PARAMETERS.globalCatastrophicDeductionCapUt).toBe(25200);
    expect(OFFICIAL_FISCAL_PARAMETERS.globalDeductionGrossIncomeCapPercent).toBe(50);
    expect(OFFICIAL_FISCAL_PARAMETERS.brackets).toHaveLength(TARIFA_1_BRACKET_COUNT);
    expect(OFFICIAL_FISCAL_PARAMETERS.brackets.map((b) => b.ratePercent)).toEqual([
      0, 4, 9, 14, 19, 24, 29, 34,
    ]);
    expect(OFFICIAL_FISCAL_PARAMETERS.brackets.map((b) => b.subtrahendUt)).toEqual([
      0, 336, 896, 1736, 3066, 5096, 8176, 12656,
    ]);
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
      fiscalYear: 2028,
      utValueBs: 1200,
      exemptBaseUt: 9000,
    });

    expect(custom.fiscalYear).toBe(2028);
    expect(custom.utValueBs).toBe(1200);
    expect(custom.exemptBaseUt).toBe(9000);
    expect(custom.brackets).toEqual(OFFICIAL_FISCAL_PARAMETERS.brackets);
    expect(isFiscalParametersCustomized(custom)).toBe(true);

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
    emptyRef.utReference = {
      basis: 'bcv-eur',
      gazetteReference: '   ',
      effectiveDate: '2026-12-22',
    };
    expect(isValidFiscalParameters(emptyRef)).toBe(false);

    const invalidBasis = createDefaultFiscalParameters();
    invalidBasis.utReference = {
      ...invalidBasis.utReference,
      basis: 'usd-parallel' as never,
    };
    expect(isValidFiscalParameters(invalidBasis)).toBe(false);

    const negativeScalar = createDefaultFiscalParameters();
    negativeScalar.housingCapUt = -1;
    expect(isValidFiscalParameters(negativeScalar)).toBe(false);

    const invalidPercent = createDefaultFiscalParameters();
    invalidPercent.globalDeductionGrossIncomeCapPercent = 101;
    expect(isValidFiscalParameters(invalidPercent)).toBe(false);

    const tooFewBrackets = createDefaultFiscalParameters();
    tooFewBrackets.brackets = tooFewBrackets.brackets.slice(0, 7);
    expect(isValidFiscalParameters(tooFewBrackets)).toBe(false);

    const gappedBrackets = createDefaultFiscalParameters();
    gappedBrackets.brackets = gappedBrackets.brackets.map((b, i) =>
      i === 1 ? { ...b, lowerBoundUt: 9000 } : b,
    );
    expect(isValidFiscalParameters(gappedBrackets)).toBe(false);

    const closedTopBracket = createDefaultFiscalParameters();
    closedTopBracket.brackets = closedTopBracket.brackets.map((b, i) =>
      i === 7 ? { ...b, upperBoundUt: 90000 } : b,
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
      i === 0 ? { ...b, ratePercent: 1 } : b,
    );
    expect(isFiscalParametersCustomized(editedBracket)).toBe(true);
    expect(isFiscalParametersCustomized(createDefaultFiscalParameters())).toBe(false);
  });
});
