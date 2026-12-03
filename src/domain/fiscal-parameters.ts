import {
  cloneFiscalParameters,
  FISCAL_YEAR_MAX,
  FISCAL_YEAR_MIN,
  type FiscalParameters,
  isValidFiscalParameters,
  NON_NEGATIVE_FISCAL_SCALAR_FIELDS,
  OFFICIAL_FISCAL_PARAMETERS,
  TARIFA_1_BRACKET_COUNT,
  type TaxBracket,
} from '@carlosreyesdev/islr-engine';
import { formatDateEsVe } from './bcv-rates';
import { formatDraftNumber, parseInteger, parseLocaleNumber } from './numeric';

export {
  cloneFiscalParameters,
  createDefaultFiscalParameters,
  FISCAL_YEAR_MAX,
  FISCAL_YEAR_MIN,
  type FiscalParameters,
  isFiscalParametersCustomized,
  isValidFiscalParameters,
  OFFICIAL_FISCAL_PARAMETERS,
  resolveFiscalParameters,
  TARIFA_1_BRACKET_COUNT,
  type TaxBracket,
  type UtReferenceMetadata,
} from '@carlosreyesdev/islr-engine';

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

  for (const field of NON_NEGATIVE_FISCAL_SCALAR_FIELDS) {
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

/**
 * Formats an ISO `YYYY-MM-DD` date string as `DD/MM/YYYY` without Date timezone drift.
 */
export function formatEffectiveDateEsVe(isoDate: string): string {
  return formatDateEsVe(isoDate);
}
