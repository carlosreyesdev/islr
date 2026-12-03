import {
  type BcvRateSeries,
  type IsoDateString,
  isValidIsoDate,
  lookupBcvRateForDate,
} from './bcv-rates';
import {
  bsToUt,
  parseLocaleNumber,
  positiveRateOrNull,
  roundBs,
  roundUsd,
  usdToBs,
} from './numeric';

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
export type MonetaryAmountErrorCode = 'missing-amount' | 'invalid-amount' | 'negative-amount';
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

export interface DatedMonetaryDraftInput {
  currency: CurrencyCode;
  date: IsoDateString;
  amountDraft: string;
  rateDraft: string;
  isManualRate: boolean;
  lastValidManualRateBs: number | null;
}

export interface UndatedMonetaryDraftInput {
  currency: CurrencyCode;
  amountDraft: string;
  rateDraft: string;
  isManualRate: boolean;
  lastValidManualRateBs: number | null;
}

export interface DatedMonetaryResolutionContext {
  bcvSeries: BcvRateSeries | null;
  utValueBs: number;
  globalReferenceRateBs: number | null;
  globalReferenceRateDate: IsoDateString | null;
  allowEmptyAmount?: boolean;
  validateDateForBs?: boolean;
  requireRateWhenZero?: boolean;
}

export interface UndatedMonetaryResolutionContext {
  utValueBs: number;
  globalReferenceRateBs: number | null;
  requireRateWhenZero?: boolean;
}

export interface ResolvedDatedMonetaryCore {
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

export interface ResolvedUndatedMonetaryCore {
  currency: CurrencyCode;
  originalAmount: number;
  effectiveRateBs: number | null;
  rateSource: CreditRateSource;
  amountBs: number;
  amountUt: number;
  errorCodes: UndatedMonetaryErrorCodes;
  isValid: boolean;
}

export interface NumericDatedMonetaryInput {
  amount: number;
  currency: CurrencyCode;
  date?: IsoDateString;
  manualRateBs?: number | null;
}

export interface NumericUndatedMonetaryInput {
  amount: number;
  currency: CurrencyCode;
  manualRateBs?: number | null;
}

function parseAmountDraft(
  amountDraft: string,
  allowEmpty: boolean,
): { amount: number; error?: MonetaryAmountErrorCode } {
  const trimmed = amountDraft.trim();
  if (trimmed.length === 0) {
    return allowEmpty ? { amount: 0 } : { amount: 0, error: 'missing-amount' };
  }

  const parsed = parseLocaleNumber(trimmed);
  if (parsed === null) {
    return { amount: 0, error: 'invalid-amount' };
  }
  if (parsed < 0) {
    return { amount: 0, error: 'negative-amount' };
  }
  return { amount: parsed };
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
  fallbackManualRateBs: number | null;
  validAmount: number;
  requireRateWhenZero: boolean;
  context: DatedMonetaryResolutionContext;
}): UsdDatedRateResolution {
  const {
    trimmedDate,
    hasDateError,
    isManualRate,
    manualRateBs,
    fallbackManualRateBs,
    validAmount,
    requireRateWhenZero,
    context,
  } = params;

  const lookup =
    !hasDateError && isValidIsoDate(trimmedDate)
      ? lookupBcvRateForDate(context.bcvSeries, trimmedDate)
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
      effectiveRateBs:
        positiveRateOrNull(fallbackManualRateBs) ??
        suggestedBcvRateBs ??
        safeGlobalReferenceRate ??
        null,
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

function finalizeDatedMonetary(params: {
  currency: CurrencyCode;
  trimmedDate: IsoDateString;
  validAmount: number;
  amountError?: MonetaryAmountErrorCode;
  isManualRate: boolean;
  manualRateBs: number | null;
  fallbackManualRateBs: number | null;
  context: DatedMonetaryResolutionContext;
}): ResolvedDatedMonetaryCore {
  const {
    currency,
    trimmedDate,
    validAmount,
    amountError,
    isManualRate,
    manualRateBs,
    fallbackManualRateBs,
    context,
  } = params;

  const errorCodes: DatedMonetaryErrorCodes = {};
  if (amountError) {
    errorCodes.amount = amountError;
  }

  const shouldValidateDate =
    currency === 'USD' || (Boolean(context.validateDateForBs) && trimmedDate.length > 0);
  if (shouldValidateDate && !isValidIsoDate(trimmedDate)) {
    errorCodes.date = 'invalid-date';
  }

  if (currency === 'Bs') {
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
    isManualRate,
    manualRateBs,
    fallbackManualRateBs,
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
 * Single source of truth for resolving dated Bs/USD form drafts (income & Art. 59 deductions).
 */
export function resolveDatedMonetaryDraft(
  draft: DatedMonetaryDraftInput,
  context: DatedMonetaryResolutionContext,
): ResolvedDatedMonetaryCore {
  const { amount, error } = parseAmountDraft(draft.amountDraft, context.allowEmptyAmount ?? true);
  const parsedRate = draft.isManualRate ? parseLocaleNumber(draft.rateDraft) : null;
  const validManualRate = parsedRate !== null ? positiveRateOrNull(parsedRate) : null;

  return finalizeDatedMonetary({
    currency: draft.currency,
    trimmedDate: draft.date.trim(),
    validAmount: amount,
    amountError: error,
    isManualRate: draft.isManualRate,
    manualRateBs: validManualRate,
    fallbackManualRateBs: draft.lastValidManualRateBs,
    context,
  });
}

/**
 * Headless numeric resolver for dated Bs/USD inputs (MCP, CLI, TUI, Agent skills).
 */
export function resolveDatedMonetaryAmount(
  input: NumericDatedMonetaryInput,
  context: DatedMonetaryResolutionContext,
): ResolvedDatedMonetaryCore {
  const { amount, error } = parseNumericAmount(input.amount);
  const hasExplicitManualRate = input.manualRateBs !== undefined && input.manualRateBs !== null;
  const validManualRate = hasExplicitManualRate ? positiveRateOrNull(input.manualRateBs) : null;

  return finalizeDatedMonetary({
    currency: input.currency,
    trimmedDate: (input.date ?? '').trim(),
    validAmount: amount,
    amountError: error,
    isManualRate: hasExplicitManualRate,
    manualRateBs: validManualRate,
    fallbackManualRateBs: null,
    context: {
      ...context,
      validateDateForBs: false,
      requireRateWhenZero: context.requireRateWhenZero ?? false,
    },
  });
}

function finalizeUndatedMonetary(params: {
  currency: CurrencyCode;
  validAmount: number;
  amountError?: MonetaryAmountErrorCode;
  isManualRate: boolean;
  manualRateBs: number | null;
  fallbackManualRateBs: number | null;
  context: UndatedMonetaryResolutionContext;
}): ResolvedUndatedMonetaryCore {
  const {
    currency,
    validAmount,
    amountError,
    isManualRate,
    manualRateBs,
    fallbackManualRateBs,
    context,
  } = params;

  const errorCodes: UndatedMonetaryErrorCodes = {};
  if (amountError) {
    errorCodes.amount = amountError;
  }

  if (currency === 'Bs') {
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

  if (isManualRate) {
    rateSource = 'manual';
    if (manualRateBs !== null) {
      effectiveRateBs = manualRateBs;
    } else {
      errorCodes.rate = 'invalid-rate';
      effectiveRateBs = positiveRateOrNull(fallbackManualRateBs) ?? safeGlobalRate ?? null;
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

/**
 * Single source of truth for resolving undated Bs/USD form drafts (credits & Art. 77 gross override).
 */
export function resolveUndatedMonetaryDraft(
  draft: UndatedMonetaryDraftInput,
  context: UndatedMonetaryResolutionContext,
): ResolvedUndatedMonetaryCore {
  const { amount, error } = parseAmountDraft(draft.amountDraft, true);
  const parsedRate = draft.isManualRate ? parseLocaleNumber(draft.rateDraft) : null;
  const validManualRate = parsedRate !== null ? positiveRateOrNull(parsedRate) : null;

  return finalizeUndatedMonetary({
    currency: draft.currency,
    validAmount: amount,
    amountError: error,
    isManualRate: draft.isManualRate,
    manualRateBs: validManualRate,
    fallbackManualRateBs: draft.lastValidManualRateBs,
    context,
  });
}

/**
 * Headless numeric resolver for undated Bs/USD inputs (MCP, CLI, TUI, Agent skills).
 */
export function resolveUndatedMonetaryAmount(
  input: NumericUndatedMonetaryInput,
  context: UndatedMonetaryResolutionContext,
): ResolvedUndatedMonetaryCore {
  const { amount, error } = parseNumericAmount(input.amount);
  const hasExplicitManualRate = input.manualRateBs !== undefined && input.manualRateBs !== null;
  const validManualRate = hasExplicitManualRate ? positiveRateOrNull(input.manualRateBs) : null;

  return finalizeUndatedMonetary({
    currency: input.currency,
    validAmount: amount,
    amountError: error,
    isManualRate: hasExplicitManualRate,
    manualRateBs: validManualRate,
    fallbackManualRateBs: null,
    context,
  });
}
