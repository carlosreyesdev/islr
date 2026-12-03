import {
  type AppliedRateSource,
  bsToUt,
  type CreditRateSource,
  type CurrencyCode,
  type IsoDateString,
  type MonetaryAmountErrorCode,
  type MonetaryDateErrorCode,
  type MonetaryRateErrorCode,
  positiveRateOrNull,
  resolveDatedMonetaryAmount,
  resolveUndatedMonetaryAmount,
  usdToBs,
} from '@carlosreyesdev/islr-engine';
import type { BcvRateSeries } from './bcv-rates';
import { parseLocaleNumber } from './numeric';

export type DraftMonetaryAmountErrorCode = 'missing-amount' | MonetaryAmountErrorCode;

export interface DraftDatedMonetaryErrorCodes {
  date?: MonetaryDateErrorCode;
  amount?: DraftMonetaryAmountErrorCode;
  rate?: MonetaryRateErrorCode;
}

export interface DraftUndatedMonetaryErrorCodes {
  amount?: DraftMonetaryAmountErrorCode;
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

export interface DatedMonetaryDraftContext {
  bcvSeries: BcvRateSeries | null;
  utValueBs: number;
  globalReferenceRateBs: number | null;
  globalReferenceRateDate: IsoDateString | null;
  allowEmptyAmount?: boolean;
  validateDateForBs?: boolean;
  requireRateWhenZero?: boolean;
}

export interface UndatedMonetaryDraftContext {
  utValueBs: number;
  globalReferenceRateBs: number | null;
  requireRateWhenZero?: boolean;
}

export interface ResolvedDatedMonetaryDraft {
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
  errorCodes: DraftDatedMonetaryErrorCodes;
  isValid: boolean;
}

export interface ResolvedUndatedMonetaryDraft {
  currency: CurrencyCode;
  originalAmount: number;
  effectiveRateBs: number | null;
  rateSource: CreditRateSource;
  amountBs: number;
  amountUt: number;
  errorCodes: DraftUndatedMonetaryErrorCodes;
  isValid: boolean;
}

function parseAmountDraft(
  amountDraft: string,
  allowEmpty: boolean,
): { amount: number; error?: DraftMonetaryAmountErrorCode } {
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

/**
 * Resolves dated Bs/USD UI form drafts (income & Art. 59 deductions) by parsing user text
 * inputs and delegating all BCV lookup & conversion arithmetic to `@carlosreyesdev/islr-engine`.
 */
export function resolveDatedMonetaryDraft(
  draft: DatedMonetaryDraftInput,
  context: DatedMonetaryDraftContext,
): ResolvedDatedMonetaryDraft {
  const { amount, error: amountError } = parseAmountDraft(
    draft.amountDraft,
    context.allowEmptyAmount ?? true,
  );

  const parsedRate = draft.isManualRate ? parseLocaleNumber(draft.rateDraft) : null;
  const validManualRate = parsedRate !== null ? positiveRateOrNull(parsedRate) : null;
  const manualRateInput = draft.isManualRate ? (validManualRate ?? -1) : null;

  const core = resolveDatedMonetaryAmount(
    {
      amount,
      currency: draft.currency,
      date: draft.date,
      manualRateBs: manualRateInput,
    },
    {
      bcvRates: context.bcvSeries?.points ?? null,
      utValueBs: context.utValueBs,
      globalReferenceRateBs: context.globalReferenceRateBs,
      globalReferenceRateDate: context.globalReferenceRateDate,
      validateDateForBs: context.validateDateForBs,
      requireRateWhenZero: context.requireRateWhenZero,
    },
  );

  // Preserve last valid manual rate during transient invalid edits to prevent UI flicker
  let effectiveRateBs = core.effectiveRateBs;
  let amountBs = core.amountBs;
  let amountUt = core.amountUt;
  if (draft.currency === 'USD' && draft.isManualRate && validManualRate === null) {
    const fallbackManual = positiveRateOrNull(draft.lastValidManualRateBs);
    if (fallbackManual !== null) {
      effectiveRateBs = fallbackManual;
      amountBs = usdToBs(amount, fallbackManual);
      amountUt = bsToUt(amountBs, context.utValueBs);
    }
  }

  const errorCodes: DraftDatedMonetaryErrorCodes = { ...core.errorCodes };
  if (amountError) {
    errorCodes.amount = amountError;
  }

  return {
    ...core,
    effectiveRateBs,
    amountBs,
    amountUt,
    errorCodes,
    isValid: !errorCodes.date && !errorCodes.amount && !errorCodes.rate,
  };
}

/**
 * Resolves undated Bs/USD UI form drafts (tax credits & Art. 77 gross income override).
 */
export function resolveUndatedMonetaryDraft(
  draft: UndatedMonetaryDraftInput,
  context: UndatedMonetaryDraftContext,
): ResolvedUndatedMonetaryDraft {
  const { amount, error: amountError } = parseAmountDraft(draft.amountDraft, true);

  const parsedRate = draft.isManualRate ? parseLocaleNumber(draft.rateDraft) : null;
  const validManualRate = parsedRate !== null ? positiveRateOrNull(parsedRate) : null;
  const manualRateInput = draft.isManualRate ? (validManualRate ?? -1) : null;

  const core = resolveUndatedMonetaryAmount(
    {
      amount,
      currency: draft.currency,
      manualRateBs: manualRateInput,
    },
    {
      utValueBs: context.utValueBs,
      globalReferenceRateBs: context.globalReferenceRateBs,
      requireRateWhenZero: context.requireRateWhenZero,
    },
  );

  let effectiveRateBs = core.effectiveRateBs;
  let amountBs = core.amountBs;
  let amountUt = core.amountUt;
  if (draft.currency === 'USD' && draft.isManualRate && validManualRate === null) {
    const fallbackManual = positiveRateOrNull(draft.lastValidManualRateBs);
    if (fallbackManual !== null) {
      effectiveRateBs = fallbackManual;
      amountBs = usdToBs(amount, fallbackManual);
      amountUt = bsToUt(amountBs, context.utValueBs);
    }
  }

  const errorCodes: DraftUndatedMonetaryErrorCodes = { ...core.errorCodes };
  if (amountError) {
    errorCodes.amount = amountError;
  }

  return {
    ...core,
    effectiveRateBs,
    amountBs,
    amountUt,
    errorCodes,
    isValid: !errorCodes.amount && !errorCodes.rate,
  };
}
