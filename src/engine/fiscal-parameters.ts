export const FISCAL_YEAR_MIN = 1995;
export const FISCAL_YEAR_MAX = 2100;
export const TARIFA_1_BRACKET_COUNT = 8;

export interface TaxBracket {
  id: number;
  lowerBoundUt: number;
  upperBoundUt: number | null;
  ratePercent: number;
  subtrahendUt: number;
}

export interface UtReferenceMetadata {
  gazetteReference: string;
  effectiveDate: string; // ISO YYYY-MM-DD
}

export interface FiscalParameters {
  fiscalYear: number;
  utValueBs: number;
  utReference: UtReferenceMetadata;
  filingThresholdNetUt: number;
  filingThresholdGrossUt: number;
  singleDeductionUt: number;
  mortgageInterestCapUt: number;
  rentCapUt: number;
  personalRebateUt: number;
  dependentRebateUt: number;
  brackets: readonly TaxBracket[];
}

export const NON_NEGATIVE_FISCAL_SCALAR_FIELDS = [
  'filingThresholdNetUt',
  'filingThresholdGrossUt',
  'singleDeductionUt',
  'mortgageInterestCapUt',
  'rentCapUt',
  'personalRebateUt',
  'dependentRebateUt',
] as const;

const OFFICIAL_TARIFA_1_BRACKETS: readonly TaxBracket[] = Object.freeze([
  Object.freeze({ id: 1, lowerBoundUt: 0, upperBoundUt: 1000, ratePercent: 6, subtrahendUt: 0 }),
  Object.freeze({
    id: 2,
    lowerBoundUt: 1000,
    upperBoundUt: 1500,
    ratePercent: 9,
    subtrahendUt: 30,
  }),
  Object.freeze({
    id: 3,
    lowerBoundUt: 1500,
    upperBoundUt: 2000,
    ratePercent: 12,
    subtrahendUt: 75,
  }),
  Object.freeze({
    id: 4,
    lowerBoundUt: 2000,
    upperBoundUt: 2500,
    ratePercent: 16,
    subtrahendUt: 155,
  }),
  Object.freeze({
    id: 5,
    lowerBoundUt: 2500,
    upperBoundUt: 3000,
    ratePercent: 20,
    subtrahendUt: 255,
  }),
  Object.freeze({
    id: 6,
    lowerBoundUt: 3000,
    upperBoundUt: 4000,
    ratePercent: 24,
    subtrahendUt: 375,
  }),
  Object.freeze({
    id: 7,
    lowerBoundUt: 4000,
    upperBoundUt: 6000,
    ratePercent: 29,
    subtrahendUt: 575,
  }),
  Object.freeze({
    id: 8,
    lowerBoundUt: 6000,
    upperBoundUt: null,
    ratePercent: 34,
    subtrahendUt: 875,
  }),
]);

/**
 * Verified official Venezuelan Individual ISLR defaults:
 * - Decreto con Rango, Valor y Fuerza de Ley de ISLR (G.O. Ext. N° 6.210, 2015-12-30)
 * - Unidad Tributaria Bs. 43,00 (G.O. N° 43.140 · Providencia SNAT/2025/000048, 2025-06-02)
 */
export const OFFICIAL_FISCAL_PARAMETERS: FiscalParameters = Object.freeze({
  fiscalYear: 2026,
  utValueBs: 43,
  utReference: Object.freeze({
    gazetteReference: 'Gaceta Oficial N° 43.140 · Providencia SNAT/2025/000048',
    effectiveDate: '2025-06-02',
  }),
  filingThresholdNetUt: 1000,
  filingThresholdGrossUt: 1500,
  singleDeductionUt: 774,
  mortgageInterestCapUt: 1000,
  rentCapUt: 800,
  personalRebateUt: 10,
  dependentRebateUt: 10,
  brackets: OFFICIAL_TARIFA_1_BRACKETS,
});

export function cloneFiscalParameters(params: FiscalParameters): FiscalParameters {
  return {
    fiscalYear: params.fiscalYear,
    utValueBs: params.utValueBs,
    utReference: { ...params.utReference },
    filingThresholdNetUt: params.filingThresholdNetUt,
    filingThresholdGrossUt: params.filingThresholdGrossUt,
    singleDeductionUt: params.singleDeductionUt,
    mortgageInterestCapUt: params.mortgageInterestCapUt,
    rentCapUt: params.rentCapUt,
    personalRebateUt: params.personalRebateUt,
    dependentRebateUt: params.dependentRebateUt,
    brackets: params.brackets.map((bracket) => ({ ...bracket })),
  };
}

export function createDefaultFiscalParameters(): FiscalParameters {
  return cloneFiscalParameters(OFFICIAL_FISCAL_PARAMETERS);
}

/**
 * Merges partial overrides onto official defaults and falls back to official defaults
 * if the resulting parameter set fails structural validation.
 */
export function resolveFiscalParameters(
  overrides?: Partial<FiscalParameters> | null,
): FiscalParameters {
  if (!overrides) {
    return createDefaultFiscalParameters();
  }

  const base = createDefaultFiscalParameters();
  const merged: FiscalParameters = {
    ...base,
    ...overrides,
    utReference: overrides.utReference
      ? { ...base.utReference, ...overrides.utReference }
      : base.utReference,
    brackets: overrides.brackets
      ? overrides.brackets.map((bracket) => ({ ...bracket }))
      : base.brackets,
  };

  return isValidFiscalParameters(merged) ? merged : base;
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function isValidFiscalParameters(value: unknown): value is FiscalParameters {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  if (
    typeof candidate.fiscalYear !== 'number' ||
    !Number.isSafeInteger(candidate.fiscalYear) ||
    candidate.fiscalYear < FISCAL_YEAR_MIN ||
    candidate.fiscalYear > FISCAL_YEAR_MAX
  ) {
    return false;
  }

  if (
    typeof candidate.utValueBs !== 'number' ||
    !Number.isFinite(candidate.utValueBs) ||
    candidate.utValueBs <= 0
  ) {
    return false;
  }

  if (typeof candidate.utReference !== 'object' || candidate.utReference === null) {
    return false;
  }
  const ref = candidate.utReference as Record<string, unknown>;
  if (
    typeof ref.gazetteReference !== 'string' ||
    ref.gazetteReference.trim().length === 0 ||
    typeof ref.effectiveDate !== 'string' ||
    ref.effectiveDate.trim().length === 0
  ) {
    return false;
  }

  for (const field of NON_NEGATIVE_FISCAL_SCALAR_FIELDS) {
    if (!isFiniteNonNegative(candidate[field])) {
      return false;
    }
  }

  if (!Array.isArray(candidate.brackets) || candidate.brackets.length !== TARIFA_1_BRACKET_COUNT) {
    return false;
  }

  let expectedLower = 0;
  for (let index = 0; index < candidate.brackets.length; index++) {
    const bracket = candidate.brackets[index] as Record<string, unknown> | null;
    if (typeof bracket !== 'object' || bracket === null) {
      return false;
    }

    const isLast = index === candidate.brackets.length - 1;
    if (typeof bracket.id !== 'number' || !Number.isSafeInteger(bracket.id) || bracket.id <= 0) {
      return false;
    }

    if (!isFiniteNonNegative(bracket.lowerBoundUt) || bracket.lowerBoundUt !== expectedLower) {
      return false;
    }

    if (isLast) {
      if (bracket.upperBoundUt !== null) {
        return false;
      }
    } else {
      if (
        typeof bracket.upperBoundUt !== 'number' ||
        !Number.isFinite(bracket.upperBoundUt) ||
        bracket.upperBoundUt <= bracket.lowerBoundUt
      ) {
        return false;
      }
      expectedLower = bracket.upperBoundUt;
    }

    if (
      typeof bracket.ratePercent !== 'number' ||
      !Number.isFinite(bracket.ratePercent) ||
      bracket.ratePercent < 0 ||
      bracket.ratePercent > 100
    ) {
      return false;
    }

    if (!isFiniteNonNegative(bracket.subtrahendUt)) {
      return false;
    }
  }

  return true;
}

export function isFiscalParametersCustomized(
  params: FiscalParameters,
  defaults: FiscalParameters = OFFICIAL_FISCAL_PARAMETERS,
): boolean {
  if (
    params.fiscalYear !== defaults.fiscalYear ||
    params.utValueBs !== defaults.utValueBs ||
    params.filingThresholdNetUt !== defaults.filingThresholdNetUt ||
    params.filingThresholdGrossUt !== defaults.filingThresholdGrossUt ||
    params.singleDeductionUt !== defaults.singleDeductionUt ||
    params.mortgageInterestCapUt !== defaults.mortgageInterestCapUt ||
    params.rentCapUt !== defaults.rentCapUt ||
    params.personalRebateUt !== defaults.personalRebateUt ||
    params.dependentRebateUt !== defaults.dependentRebateUt ||
    params.brackets.length !== defaults.brackets.length
  ) {
    return true;
  }

  for (let index = 0; index < params.brackets.length; index++) {
    const current = params.brackets[index];
    const baseline = defaults.brackets[index];
    if (
      !current ||
      !baseline ||
      current.lowerBoundUt !== baseline.lowerBoundUt ||
      current.upperBoundUt !== baseline.upperBoundUt ||
      current.ratePercent !== baseline.ratePercent ||
      current.subtrahendUt !== baseline.subtrahendUt
    ) {
      return true;
    }
  }

  return false;
}
