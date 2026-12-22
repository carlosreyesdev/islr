import {
  type BcvRatePoint,
  type IsoDateString,
  isValidIsoDate,
  lookupBcvRateForDate,
} from './bcv-rates.js';
import { bsToUt, positiveRateOrNull, roundBs, roundUsd, usdToBs } from './numeric.js';

export type CurrencyCode = 'Bs' | 'USD';

export type AppliedRateSource =
  | 'not-applicable'
  | 'bcv-official'
  | 'bcv-prior-business-day'
  | 'bcv-latest-fallback'
  | 'reference-fallback'
  | 'manual'
  | 'missing';

export type CreditRateSource = 'not-applicable' | 'reference' | 'manual' | 'missing';

export type MonetaryDateErrorCode = 'invalid-date';
export type MonetaryAmountErrorCode = 'invalid-amount' | 'negative-amount';
export type MonetaryRateErrorCode = 'invalid-rate' | 'missing-bcv-rate' | 'missing-reference-rate';

export interface DatedMonetaryErrorCodes {
  date?: MonetaryDateErrorCode;
  amount?: MonetaryAmountErrorCode;
  rate?: MonetaryRateErrorCode;
}

export interface UndatedMonetaryErrorCodes {
  amount?: MonetaryAmountErrorCode;
  rate?: MonetaryRateErrorCode;
}

export interface DatedMonetaryResolutionContext {
  /** Sorted ascending unique BCV rate points */
  bcvRates: readonly BcvRatePoint[] | null;
  utValueBs: number;
  globalReferenceRateBs: number | null;
  globalReferenceRateDate: IsoDateString | null;
  validateDateForBs?: boolean;
  requireRateWhenZero?: boolean;
}

export interface UndatedMonetaryResolutionContext {
  utValueBs: number;
  globalReferenceRateBs: number | null;
  requireRateWhenZero?: boolean;
}

export interface ResolvedDatedMonetary {
  currency: CurrencyCode;
  date: IsoDateString;
  originalAmount: number;
  effectiveRateBs: number | null;
  rateEffectiveDate: IsoDateString | null;
  suggestedBcvRateBs: number | null;
  suggestedBcvEffectiveDate: IsoDateString | null;
  rateSource: AppliedRateSource;
  amountBs: number;
  amountUt: number;
  errorCodes: DatedMonetaryErrorCodes;
  isValid: boolean;
}

export interface ResolvedUndatedMonetary {
  currency: CurrencyCode;
  originalAmount: number;
  effectiveRateBs: number | null;
  rateSource: CreditRateSource;
  amountBs: number;
  amountUt: number;
  errorCodes: UndatedMonetaryErrorCodes;
  isValid: boolean;
}

export interface DatedMonetaryInput {
  amount: number;
  currency: CurrencyCode;
  date?: IsoDateString;
  manualRateBs?: number | null;
}

export interface UndatedMonetaryInput {
  amount: number;
  currency: CurrencyCode;
  manualRateBs?: number | null;
}

function parseNumericAmount(amount: number): { amount: number; error?: MonetaryAmountErrorCode } {
  if (!Number.isFinite(amount)) {
    return { amount: 0, error: 'invalid-amount' };
  }
  if (amount < 0) {
    return { amount: 0, error: 'negative-amount' };
  }
  return { amount };
}

interface UsdDatedRateResolution {
  effectiveRateBs: number | null;
  rateEffectiveDate: IsoDateString | null;
  suggestedBcvRateBs: number | null;
  suggestedBcvEffectiveDate: IsoDateString | null;
  rateSource: AppliedRateSource;
  rateError?: MonetaryRateErrorCode;
}

function resolveDatedUsdRate(params: {
  trimmedDate: IsoDateString;
  hasDateError: boolean;
  isManualRate: boolean;
  manualRateBs: number | null;
  validAmount: number;
  requireRateWhenZero: boolean;
  context: DatedMonetaryResolutionContext;
}): UsdDatedRateResolution {
  const {
    trimmedDate,
    hasDateError,
    isManualRate,
    manualRateBs,
    validAmount,
    requireRateWhenZero,
    context,
  } = params;

  const lookup =
    !hasDateError && isValidIsoDate(trimmedDate)
      ? lookupBcvRateForDate(context.bcvRates, trimmedDate, 'USD')
      : null;
  const suggestedBcvRateBs =
    lookup && lookup.rateBs !== null ? positiveRateOrNull(lookup.rateBs) : null;
  const suggestedBcvEffectiveDate =
    suggestedBcvRateBs !== null && lookup ? lookup.effectiveDate : null;

  const safeGlobalReferenceRate = positiveRateOrNull(context.globalReferenceRateBs);

  if (isManualRate) {
    if (manualRateBs !== null) {
      return {
        effectiveRateBs: manualRateBs,
        rateEffectiveDate: null,
        suggestedBcvRateBs,
        suggestedBcvEffectiveDate,
        rateSource: 'manual',
      };
    }

    return {
      effectiveRateBs: suggestedBcvRateBs ?? safeGlobalReferenceRate ?? null,
      rateEffectiveDate: null,
      suggestedBcvRateBs,
      suggestedBcvEffectiveDate,
      rateSource: 'manual',
      rateError: 'invalid-rate',
    };
  }

  if (
    lookup &&
    suggestedBcvRateBs !== null &&
    (lookup.status === 'exact' ||
      lookup.status === 'prior-business-day' ||
      lookup.status === 'latest-fallback')
  ) {
    const rateSource: AppliedRateSource =
      lookup.status === 'exact'
        ? 'bcv-official'
        : lookup.status === 'prior-business-day'
          ? 'bcv-prior-business-day'
          : 'bcv-latest-fallback';

    return {
      effectiveRateBs: suggestedBcvRateBs,
      rateEffectiveDate: suggestedBcvEffectiveDate,
      suggestedBcvRateBs,
      suggestedBcvEffectiveDate,
      rateSource,
    };
  }

  if (safeGlobalReferenceRate !== null) {
    return {
      effectiveRateBs: safeGlobalReferenceRate,
      rateEffectiveDate: context.globalReferenceRateDate,
      suggestedBcvRateBs,
      suggestedBcvEffectiveDate,
      rateSource: 'reference-fallback',
    };
  }

  return {
    effectiveRateBs: null,
    rateEffectiveDate: null,
    suggestedBcvRateBs,
    suggestedBcvEffectiveDate,
    rateSource: 'missing',
    rateError: requireRateWhenZero || validAmount > 0 ? 'missing-bcv-rate' : undefined,
  };
}

/**
 * Pure numeric resolver for dated Bs/USD amounts (income entries & Art. 57 deductions).
 */
export function resolveDatedMonetaryAmount(
  input: DatedMonetaryInput,
  context: DatedMonetaryResolutionContext,
): ResolvedDatedMonetary {
  const { amount: validAmount, error: amountError } = parseNumericAmount(input.amount);
  const trimmedDate = (input.date ?? '').trim();
  const hasExplicitManualRate = input.manualRateBs !== undefined && input.manualRateBs !== null;
  const validManualRate = hasExplicitManualRate ? positiveRateOrNull(input.manualRateBs) : null;

  const errorCodes: DatedMonetaryErrorCodes = {};
  if (amountError) {
    errorCodes.amount = amountError;
  }

  const shouldValidateDate =
    input.currency === 'USD' || (Boolean(context.validateDateForBs) && trimmedDate.length > 0);
  if (shouldValidateDate && !isValidIsoDate(trimmedDate)) {
    errorCodes.date = 'invalid-date';
  }

  if (input.currency === 'Bs') {
    const amountBs = roundBs(validAmount);
    const amountUt = bsToUt(amountBs, context.utValueBs);
    const isValid = !errorCodes.date && !errorCodes.amount && !errorCodes.rate;

    return {
      currency: 'Bs',
      date: trimmedDate,
      originalAmount: amountBs,
      effectiveRateBs: null,
      rateEffectiveDate: null,
      suggestedBcvRateBs: null,
      suggestedBcvEffectiveDate: null,
      rateSource: 'not-applicable',
      amountBs,
      amountUt,
      errorCodes,
      isValid,
    };
  }

  const originalAmount = roundUsd(validAmount);
  const usdRate = resolveDatedUsdRate({
    trimmedDate,
    hasDateError: Boolean(errorCodes.date),
    isManualRate: hasExplicitManualRate,
    manualRateBs: validManualRate,
    validAmount,
    requireRateWhenZero: Boolean(context.requireRateWhenZero),
    context,
  });

  if (usdRate.rateError) {
    errorCodes.rate = usdRate.rateError;
  }

  const amountBs =
    usdRate.effectiveRateBs !== null ? usdToBs(validAmount, usdRate.effectiveRateBs) : 0;
  const amountUt = bsToUt(amountBs, context.utValueBs);
  const isValid = !errorCodes.date && !errorCodes.amount && !errorCodes.rate;

  return {
    currency: 'USD',
    date: trimmedDate,
    originalAmount,
    effectiveRateBs: usdRate.effectiveRateBs,
    rateEffectiveDate: usdRate.rateEffectiveDate,
    suggestedBcvRateBs: usdRate.suggestedBcvRateBs,
    suggestedBcvEffectiveDate: usdRate.suggestedBcvEffectiveDate,
    rateSource: usdRate.rateSource,
    amountBs,
    amountUt,
    errorCodes,
    isValid,
  };
}

/**
 * Pure numeric resolver for undated Bs/USD amounts (tax credits & Art. 57 gross income override).
 */
export function resolveUndatedMonetaryAmount(
  input: UndatedMonetaryInput,
  context: UndatedMonetaryResolutionContext,
): ResolvedUndatedMonetary {
  const { amount: validAmount, error: amountError } = parseNumericAmount(input.amount);
  const hasExplicitManualRate = input.manualRateBs !== undefined && input.manualRateBs !== null;
  const validManualRate = hasExplicitManualRate ? positiveRateOrNull(input.manualRateBs) : null;

  const errorCodes: UndatedMonetaryErrorCodes = {};
  if (amountError) {
    errorCodes.amount = amountError;
  }

  if (input.currency === 'Bs') {
    const amountBs = roundBs(validAmount);
    const amountUt = bsToUt(amountBs, context.utValueBs);

    return {
      currency: 'Bs',
      originalAmount: amountBs,
      effectiveRateBs: null,
      rateSource: 'not-applicable',
      amountBs,
      amountUt,
      errorCodes,
      isValid: !errorCodes.amount && !errorCodes.rate,
    };
  }

  const originalAmount = roundUsd(validAmount);
  const safeGlobalRate = positiveRateOrNull(context.globalReferenceRateBs);

  let effectiveRateBs: number | null = null;
  let rateSource: CreditRateSource = 'missing';

  if (hasExplicitManualRate) {
    rateSource = 'manual';
    if (validManualRate !== null) {
      effectiveRateBs = validManualRate;
    } else {
      errorCodes.rate = 'invalid-rate';
      effectiveRateBs = safeGlobalRate ?? null;
    }
  } else if (safeGlobalRate !== null) {
    effectiveRateBs = safeGlobalRate;
    rateSource = 'reference';
  } else {
    effectiveRateBs = null;
    rateSource = 'missing';
    if (context.requireRateWhenZero || validAmount > 0) {
      errorCodes.rate = 'missing-reference-rate';
    }
  }

  const amountBs = effectiveRateBs !== null ? usdToBs(validAmount, effectiveRateBs) : 0;
  const amountUt = bsToUt(amountBs, context.utValueBs);

  return {
    currency: 'USD',
    originalAmount,
    effectiveRateBs,
    rateSource,
    amountBs,
    amountUt,
    errorCodes,
    isValid: !errorCodes.amount && !errorCodes.rate,
  };
}
