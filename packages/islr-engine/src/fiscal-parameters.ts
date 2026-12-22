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

export type UtBasis = 'bcv-eur' | 'inpc' | 'manual';

export interface UtReferenceMetadata {
  basis: UtBasis;
  gazetteReference: string;
  effectiveDate: string; // ISO YYYY-MM-DD
}

export interface FiscalParameters {
  fiscalYear: number;
  utValueBs: number;
  utReference: UtReferenceMetadata;
  filingThresholdNetUt: number;
  exemptBaseUt: number;
  educationCapUt: number;
  healthCapUt: number;
  catastrophicHealthCapUt: number;
  housingCapUt: number;
  foodCapUt: number;
  clothingCapUt: number;
  globalDeductionCapUt: number;
  globalCatastrophicDeductionCapUt: number;
  globalDeductionGrossIncomeCapPercent: number;
  brackets: readonly TaxBracket[];
}

export const NON_NEGATIVE_FISCAL_SCALAR_FIELDS = [
  'filingThresholdNetUt',
  'exemptBaseUt',
  'educationCapUt',
  'healthCapUt',
  'catastrophicHealthCapUt',
  'housingCapUt',
  'foodCapUt',
  'clothingCapUt',
  'globalDeductionCapUt',
  'globalCatastrophicDeductionCapUt',
  'globalDeductionGrossIncomeCapPercent',
] as const;

const VALID_UT_BASES: readonly UtBasis[] = ['bcv-eur', 'inpc', 'manual'];

/**
 * Tarifa N° 1 — Reforma Parcial de la Ley de ISLR (2026, Gaceta pendiente de publicación).
 * Primer tramo de 8.400 UT al 0% como exención de base / desgravamen único (Art. 58).
 * Los sustraendos se derivan de la continuidad de la escala progresiva.
 */
const OFFICIAL_TARIFA_1_BRACKETS: readonly TaxBracket[] = Object.freeze([
  Object.freeze({ id: 1, lowerBoundUt: 0, upperBoundUt: 8400, ratePercent: 0, subtrahendUt: 0 }),
  Object.freeze({
    id: 2,
    lowerBoundUt: 8400,
    upperBoundUt: 11200,
    ratePercent: 4,
    subtrahendUt: 336,
  }),
  Object.freeze({
    id: 3,
    lowerBoundUt: 11200,
    upperBoundUt: 16800,
    ratePercent: 9,
    subtrahendUt: 896,
  }),
  Object.freeze({
    id: 4,
    lowerBoundUt: 16800,
    upperBoundUt: 26600,
    ratePercent: 14,
    subtrahendUt: 1736,
  }),
  Object.freeze({
    id: 5,
    lowerBoundUt: 26600,
    upperBoundUt: 40600,
    ratePercent: 19,
    subtrahendUt: 3066,
  }),
  Object.freeze({
    id: 6,
    lowerBoundUt: 40600,
    upperBoundUt: 61600,
    ratePercent: 24,
    subtrahendUt: 5096,
  }),
  Object.freeze({
    id: 7,
    lowerBoundUt: 61600,
    upperBoundUt: 89600,
    ratePercent: 29,
    subtrahendUt: 8176,
  }),
  Object.freeze({
    id: 8,
    lowerBoundUt: 89600,
    upperBoundUt: null,
    ratePercent: 34,
    subtrahendUt: 12656,
  }),
]);

/**
 * Defaults for Venezuelan resident individual annual definitive ISLR from fiscal year 2027:
 * - Reforma Parcial de la Ley de ISLR (approved 2026-12-21, effective upon Gaceta publication).
 * - Código Orgánico Tributario Art. 356: until 2028-12-31, 1 UT = BCV official FX rate of the
 *   highest-value currency (currently EUR). `utValueBs` below is the last known EUR reference
 *   from 2026-12-22 and acts as a fallback until the live EUR feed resolves the applicable rate.
 * - Art. 50: Tarifa N° 1 with 0% base exemption up to 8.400 UT.
 * - Art. 57: detailed deductions (education, health, housing, food, clothing) with caps.
 * - Art. 58: single deduction materialized only through the 0% first bracket.
 * - Art. 75: filing obligation when net enrichment exceeds 8.400 UT.
 */
export const OFFICIAL_FISCAL_PARAMETERS: FiscalParameters = Object.freeze({
  fiscalYear: 2027,
  utValueBs: 1015.2072,
  utReference: Object.freeze({
    basis: 'bcv-eur',
    gazetteReference: 'COT Art. 356 · tipo de cambio oficial BCV de la moneda de mayor valor (EUR)',
    effectiveDate: '2026-12-22',
  }),
  filingThresholdNetUt: 8400,
  exemptBaseUt: 8400,
  educationCapUt: 2730,
  healthCapUt: 10920,
  catastrophicHealthCapUt: 25200,
  housingCapUt: 2730,
  foodCapUt: 2730,
  clothingCapUt: 2730,
  globalDeductionCapUt: 10920,
  globalCatastrophicDeductionCapUt: 25200,
  globalDeductionGrossIncomeCapPercent: 50,
  brackets: OFFICIAL_TARIFA_1_BRACKETS,
});

export function cloneFiscalParameters(params: FiscalParameters): FiscalParameters {
  return {
    fiscalYear: params.fiscalYear,
    utValueBs: params.utValueBs,
    utReference: { ...params.utReference },
    filingThresholdNetUt: params.filingThresholdNetUt,
    exemptBaseUt: params.exemptBaseUt,
    educationCapUt: params.educationCapUt,
    healthCapUt: params.healthCapUt,
    catastrophicHealthCapUt: params.catastrophicHealthCapUt,
    housingCapUt: params.housingCapUt,
    foodCapUt: params.foodCapUt,
    clothingCapUt: params.clothingCapUt,
    globalDeductionCapUt: params.globalDeductionCapUt,
    globalCatastrophicDeductionCapUt: params.globalCatastrophicDeductionCapUt,
    globalDeductionGrossIncomeCapPercent: params.globalDeductionGrossIncomeCapPercent,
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
    typeof ref.basis !== 'string' ||
    !VALID_UT_BASES.includes(ref.basis as UtBasis) ||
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

  if (
    !isFiniteNonNegative(candidate.globalDeductionGrossIncomeCapPercent) ||
    candidate.globalDeductionGrossIncomeCapPercent > 100
  ) {
    return false;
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
    params.utReference.basis !== defaults.utReference.basis ||
    params.utReference.gazetteReference !== defaults.utReference.gazetteReference ||
    params.utReference.effectiveDate !== defaults.utReference.effectiveDate ||
    params.filingThresholdNetUt !== defaults.filingThresholdNetUt ||
    params.exemptBaseUt !== defaults.exemptBaseUt ||
    params.educationCapUt !== defaults.educationCapUt ||
    params.healthCapUt !== defaults.healthCapUt ||
    params.catastrophicHealthCapUt !== defaults.catastrophicHealthCapUt ||
    params.housingCapUt !== defaults.housingCapUt ||
    params.foodCapUt !== defaults.foodCapUt ||
    params.clothingCapUt !== defaults.clothingCapUt ||
    params.globalDeductionCapUt !== defaults.globalDeductionCapUt ||
    params.globalCatastrophicDeductionCapUt !== defaults.globalCatastrophicDeductionCapUt ||
    params.globalDeductionGrossIncomeCapPercent !== defaults.globalDeductionGrossIncomeCapPercent ||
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
