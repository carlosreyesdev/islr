import { formatDraftNumber, parseInteger, parseLocaleNumber } from './numeric';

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

export type FiscalScalarField =
  | 'fiscalYear'
  | 'utValueBs'
  | 'filingThresholdNetUt'
  | 'filingThresholdGrossUt'
  | 'singleDeductionUt'
  | 'mortgageInterestCapUt'
  | 'rentCapUt'
  | 'personalRebateUt'
  | 'dependentRebateUt';

export type EditableBracketField = 'upperBoundUt' | 'ratePercent' | 'subtrahendUt';

export interface TaxBracketDraft {
  id: number;
  lowerBoundUt: string;
  upperBoundUt: string;
  ratePercent: string;
  subtrahendUt: string;
}

export interface FiscalParametersDraft {
  fiscalYear: string;
  utValueBs: string;
  filingThresholdNetUt: string;
  filingThresholdGrossUt: string;
  singleDeductionUt: string;
  mortgageInterestCapUt: string;
  rentCapUt: string;
  personalRebateUt: string;
  dependentRebateUt: string;
  brackets: TaxBracketDraft[];
}

export interface TaxBracketFieldErrors {
  lowerBoundUt?: string;
  upperBoundUt?: string;
  ratePercent?: string;
  subtrahendUt?: string;
}

export interface FiscalParametersValidationErrors {
  fields: Partial<Record<FiscalScalarField, string>>;
  brackets: Record<number, TaxBracketFieldErrors>;
}

export interface FiscalParametersValidationResult {
  isValid: boolean;
  errors: FiscalParametersValidationErrors;
  effectiveParameters: FiscalParameters;
}

const NON_NEGATIVE_SCALAR_FIELDS = [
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

export function toFiscalParametersDraft(params: FiscalParameters): FiscalParametersDraft {
  return {
    fiscalYear: String(params.fiscalYear),
    utValueBs: formatDraftNumber(params.utValueBs),
    filingThresholdNetUt: formatDraftNumber(params.filingThresholdNetUt),
    filingThresholdGrossUt: formatDraftNumber(params.filingThresholdGrossUt),
    singleDeductionUt: formatDraftNumber(params.singleDeductionUt),
    mortgageInterestCapUt: formatDraftNumber(params.mortgageInterestCapUt),
    rentCapUt: formatDraftNumber(params.rentCapUt),
    personalRebateUt: formatDraftNumber(params.personalRebateUt),
    dependentRebateUt: formatDraftNumber(params.dependentRebateUt),
    brackets: params.brackets.map((bracket) => ({
      id: bracket.id,
      lowerBoundUt: formatDraftNumber(bracket.lowerBoundUt),
      upperBoundUt: bracket.upperBoundUt === null ? '' : formatDraftNumber(bracket.upperBoundUt),
      ratePercent: formatDraftNumber(bracket.ratePercent),
      subtrahendUt: formatDraftNumber(bracket.subtrahendUt),
    })),
  };
}

export function updateDraftScalar(
  draft: FiscalParametersDraft,
  field: FiscalScalarField,
  rawValue: string,
): FiscalParametersDraft {
  return {
    ...draft,
    [field]: rawValue,
  };
}

/**
 * Updates an editable field on a Tarifa N° 1 bracket draft.
 * When `upperBoundUt` changes on brackets 0..6, the next bracket's `lowerBoundUt`
 * automatically links to keep consecutive bounds contiguous.
 */
export function updateDraftBracketField(
  draft: FiscalParametersDraft,
  index: number,
  field: EditableBracketField,
  rawValue: string,
): FiscalParametersDraft {
  if (index < 0 || index >= draft.brackets.length) {
    return draft;
  }

  const isLastBracket = index === draft.brackets.length - 1;
  if (field === 'upperBoundUt' && isLastBracket) {
    return draft;
  }

  const nextBrackets = draft.brackets.map((bracket, currentIndex) => {
    if (currentIndex === index) {
      return { ...bracket, [field]: rawValue };
    }
    if (field === 'upperBoundUt' && currentIndex === index + 1) {
      return { ...bracket, lowerBoundUt: rawValue };
    }
    return bracket;
  });

  return {
    ...draft,
    brackets: nextBrackets,
  };
}

export function hasValidationErrors(errors: FiscalParametersValidationErrors): boolean {
  if (Object.keys(errors.fields).length > 0) {
    return true;
  }

  return Object.values(errors.brackets).some(
    (bracketError) => Object.keys(bracketError).length > 0,
  );
}

export function validateFiscalParametersDraft(
  draft: FiscalParametersDraft,
  fallback: FiscalParameters,
): FiscalParametersValidationResult {
  const safeFallback = isValidFiscalParameters(fallback) ? fallback : OFFICIAL_FISCAL_PARAMETERS;

  const fieldErrors: Partial<Record<FiscalScalarField, string>> = {};
  const bracketErrors: Record<number, TaxBracketFieldErrors> = {};
  const nextParams = cloneFiscalParameters(safeFallback);

  const parsedFiscalYear = parseInteger(draft.fiscalYear);
  if (
    parsedFiscalYear === null ||
    parsedFiscalYear < FISCAL_YEAR_MIN ||
    parsedFiscalYear > FISCAL_YEAR_MAX
  ) {
    fieldErrors.fiscalYear = `Ingresa un ejercicio fiscal entero entre ${FISCAL_YEAR_MIN} y ${FISCAL_YEAR_MAX}.`;
  } else {
    nextParams.fiscalYear = parsedFiscalYear;
  }

  const parsedUt = parseLocaleNumber(draft.utValueBs);
  if (parsedUt === null || parsedUt <= 0) {
    fieldErrors.utValueBs = 'El valor de la UT debe ser mayor a 0.';
  } else {
    nextParams.utValueBs = parsedUt;
  }

  for (const field of NON_NEGATIVE_SCALAR_FIELDS) {
    const parsed = parseLocaleNumber(draft[field]);
    if (parsed === null || parsed < 0) {
      fieldErrors[field] = 'El valor debe ser un número mayor o igual a 0.';
    } else {
      nextParams[field] = parsed;
    }
  }

  const parsedBrackets: TaxBracket[] = [];
  let bracketsValid = draft.brackets.length === TARIFA_1_BRACKET_COUNT;
  let previousUpperBound: number | null = null;
  let previousUpperHadError = false;

  for (let index = 0; index < draft.brackets.length; index++) {
    const bracketDraft = draft.brackets[index];
    if (!bracketDraft) {
      bracketsValid = false;
      continue;
    }
    const isFirst = index === 0;
    const isLast = index === draft.brackets.length - 1;
    const currentErrors: TaxBracketFieldErrors = {};

    const parsedLower = parseLocaleNumber(bracketDraft.lowerBoundUt);
    if (isFirst) {
      if (parsedLower === null || parsedLower !== 0) {
        currentErrors.lowerBoundUt = 'El primer tramo debe comenzar en 0 UT.';
      }
    } else if (!previousUpperHadError) {
      if (parsedLower === null || parsedLower < 0) {
        currentErrors.lowerBoundUt = 'El límite inferior debe ser un número mayor o igual a 0.';
      } else if (previousUpperBound !== null && parsedLower !== previousUpperBound) {
        currentErrors.lowerBoundUt =
          'El límite inferior debe coincidir con el límite superior del tramo anterior.';
      }
    }

    let parsedUpper: number | null = null;
    let currentUpperHadError = false;
    if (isLast) {
      if (bracketDraft.upperBoundUt.trim() !== '') {
        currentErrors.upperBoundUt = 'El último tramo no tiene límite superior.';
        currentUpperHadError = true;
      }
    } else {
      const upperCandidate = parseLocaleNumber(bracketDraft.upperBoundUt);
      if (upperCandidate === null || upperCandidate <= 0) {
        currentErrors.upperBoundUt = 'El límite superior debe ser mayor a 0.';
        currentUpperHadError = true;
      } else if (parsedLower !== null && upperCandidate <= parsedLower) {
        currentErrors.upperBoundUt = 'El límite superior debe ser mayor al límite inferior.';
        currentUpperHadError = true;
      } else {
        parsedUpper = upperCandidate;
      }
    }

    const parsedRate = parseLocaleNumber(bracketDraft.ratePercent);
    if (parsedRate === null || parsedRate < 0 || parsedRate > 100) {
      currentErrors.ratePercent = 'La tasa debe estar entre 0% y 100%.';
    }

    const parsedSubtrahend = parseLocaleNumber(bracketDraft.subtrahendUt);
    if (parsedSubtrahend === null || parsedSubtrahend < 0) {
      currentErrors.subtrahendUt = 'El sustraendo no puede ser negativo.';
    }

    if (Object.keys(currentErrors).length > 0) {
      bracketErrors[index] = currentErrors;
      bracketsValid = false;
    }

    if (
      bracketsValid &&
      parsedLower !== null &&
      parsedRate !== null &&
      parsedSubtrahend !== null &&
      (isLast || parsedUpper !== null)
    ) {
      parsedBrackets.push({
        id: index + 1,
        lowerBoundUt: parsedLower,
        upperBoundUt: isLast ? null : parsedUpper,
        ratePercent: parsedRate,
        subtrahendUt: parsedSubtrahend,
      });
    }

    previousUpperBound = parsedUpper;
    previousUpperHadError = currentUpperHadError;
  }

  if (bracketsValid && parsedBrackets.length === TARIFA_1_BRACKET_COUNT) {
    nextParams.brackets = parsedBrackets;
  } else {
    nextParams.brackets = safeFallback.brackets.map((bracket) => ({ ...bracket }));
  }

  const errors: FiscalParametersValidationErrors = {
    fields: fieldErrors,
    brackets: bracketErrors,
  };

  return {
    isValid: !hasValidationErrors(errors) && bracketsValid,
    errors,
    effectiveParameters: nextParams,
  };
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

  for (const field of NON_NEGATIVE_SCALAR_FIELDS) {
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

/**
 * Formats an ISO `YYYY-MM-DD` date string as `DD/MM/YYYY` without Date timezone drift.
 */
export function formatEffectiveDateEsVe(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}
