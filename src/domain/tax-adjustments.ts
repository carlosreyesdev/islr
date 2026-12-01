import type { CurrencyCode } from './income';
import {
  bsToUt,
  parseInteger,
  parseLocaleNumber,
  roundBs,
  roundRate,
  roundUsd,
  usdToBs,
} from './numeric';

export const MIN_DEPENDENTS = 0;
export const MAX_DEPENDENTS = 50;

export type TaxCreditFieldKey = 'withholdings' | 'advances' | 'priorCredits';

export type CreditRateSource =
  | 'not-applicable' // Direct Bs entry — exact preservation, zero conversion
  | 'reference' // Uses global reference BCV rate from US-003
  | 'manual' // Explicit per-field manual rate override
  | 'missing'; // USD entry with no valid manual or global reference rate

export interface MonetaryAdjustmentDraft {
  currency: CurrencyCode;
  amountDraft: string;
  rateDraft: string;
  isManualRate: boolean;
  lastValidManualRateBs: number | null;
}

export interface GrossIncomeOverrideDraft extends MonetaryAdjustmentDraft {
  enabled: boolean;
}

export interface TaxAdjustmentsDraft {
  dependentCountDraft: string;
  lastValidDependentCount: number;
  withholdings: MonetaryAdjustmentDraft;
  advances: MonetaryAdjustmentDraft;
  priorCredits: MonetaryAdjustmentDraft;
  grossIncomeOverride: GrossIncomeOverrideDraft;
}

export interface MonetaryAdjustmentErrors {
  amount?: string;
  rate?: string;
}

export interface ResolvedMonetaryAdjustment {
  currency: CurrencyCode;
  originalAmount: number;
  effectiveRateBs: number | null;
  rateSource: CreditRateSource;
  amountBs: number;
  amountUt: number;
  errors: MonetaryAdjustmentErrors;
  isValid: boolean;
}

export interface ResolvedTaxAdjustments {
  dependentCount: number;
  dependentCountError?: string;
  withholdings: ResolvedMonetaryAdjustment;
  advances: ResolvedMonetaryAdjustment;
  priorCredits: ResolvedMonetaryAdjustment;
  totalCreditsBs: number;
  totalCreditsUt: number;
  grossIncomeOverride: {
    enabled: boolean;
    resolved: ResolvedMonetaryAdjustment | null;
  };
  hasErrors: boolean;
}

export interface TaxAdjustmentsContext {
  utValueBs: number;
  globalReferenceRateBs: number | null;
}

export interface DependentCountValidationResult {
  value: number;
  error?: string;
}

function positiveRateOrNull(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  const rounded = roundRate(value);
  return rounded > 0 ? rounded : null;
}

function clampDependentFallback(fallback: number): number {
  if (!Number.isFinite(fallback)) {
    return MIN_DEPENDENTS;
  }
  return Math.min(MAX_DEPENDENTS, Math.max(MIN_DEPENDENTS, Math.trunc(fallback)));
}

export function createEmptyMonetaryAdjustmentDraft(
  currency: CurrencyCode = 'Bs',
): MonetaryAdjustmentDraft {
  return {
    currency,
    amountDraft: '',
    rateDraft: '',
    isManualRate: false,
    lastValidManualRateBs: null,
  };
}

export function createInitialTaxAdjustmentsDraft(): TaxAdjustmentsDraft {
  return {
    dependentCountDraft: '0',
    lastValidDependentCount: 0,
    withholdings: createEmptyMonetaryAdjustmentDraft('Bs'),
    advances: createEmptyMonetaryAdjustmentDraft('Bs'),
    priorCredits: createEmptyMonetaryAdjustmentDraft('Bs'),
    grossIncomeOverride: {
      enabled: false,
      ...createEmptyMonetaryAdjustmentDraft('Bs'),
    },
  };
}

export function validateDependentCountDraft(
  raw: string,
  fallback: number,
): DependentCountValidationResult {
  const safeFallback = clampDependentFallback(fallback);
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return { value: 0 };
  }

  const parsed = parseInteger(trimmed);
  if (parsed === null) {
    if (/[.,]/.test(trimmed)) {
      return {
        value: safeFallback,
        error: `Ingresa un número entero (sin decimales) entre ${MIN_DEPENDENTS} y ${MAX_DEPENDENTS}.`,
      };
    }
    return {
      value: safeFallback,
      error: `Ingresa un número entero válido entre ${MIN_DEPENDENTS} y ${MAX_DEPENDENTS}.`,
    };
  }

  if (parsed < MIN_DEPENDENTS) {
    return {
      value: safeFallback,
      error: 'La cantidad de cargas familiares no puede ser negativa.',
    };
  }

  if (parsed > MAX_DEPENDENTS) {
    return {
      value: safeFallback,
      error: `La cantidad máxima permitida es ${MAX_DEPENDENTS} cargas familiares.`,
    };
  }

  return { value: parsed };
}

export function resolveMonetaryAdjustment(
  draft: MonetaryAdjustmentDraft,
  context: TaxAdjustmentsContext,
): ResolvedMonetaryAdjustment {
  const errors: MonetaryAdjustmentErrors = {};
  const trimmedAmount = draft.amountDraft.trim();
  let validAmount = 0;

  if (trimmedAmount.length > 0) {
    const parsedAmount = parseLocaleNumber(trimmedAmount);
    if (parsedAmount === null) {
      errors.amount = 'Ingresa un monto numérico válido.';
    } else if (parsedAmount < 0) {
      errors.amount = 'El monto no puede ser negativo.';
    } else {
      validAmount = parsedAmount;
    }
  }

  if (draft.currency === 'Bs') {
    const amountBs = roundBs(validAmount);
    const amountUt = bsToUt(amountBs, context.utValueBs);

    return {
      currency: 'Bs',
      originalAmount: amountBs,
      effectiveRateBs: null,
      rateSource: 'not-applicable',
      amountBs,
      amountUt,
      errors,
      isValid: !errors.amount && !errors.rate,
    };
  }

  const originalAmount = roundUsd(validAmount);
  const safeGlobalRate = positiveRateOrNull(context.globalReferenceRateBs);

  let effectiveRateBs: number | null = null;
  let rateSource: CreditRateSource = 'missing';

  if (draft.isManualRate) {
    rateSource = 'manual';
    const parsedRate = parseLocaleNumber(draft.rateDraft);
    const validManualRate = parsedRate !== null ? positiveRateOrNull(parsedRate) : null;

    if (validManualRate !== null) {
      effectiveRateBs = validManualRate;
    } else {
      errors.rate = 'La tasa de cambio debe ser mayor a 0.';
      effectiveRateBs = positiveRateOrNull(draft.lastValidManualRateBs) ?? safeGlobalRate ?? null;
    }
  } else if (safeGlobalRate !== null) {
    effectiveRateBs = safeGlobalRate;
    rateSource = 'reference';
  } else {
    effectiveRateBs = null;
    rateSource = 'missing';
    if (validAmount > 0) {
      errors.rate = 'Sin tasa BCV de referencia. Ingresa una tasa manual.';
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
    errors,
    isValid: !errors.amount && !errors.rate,
  };
}

export function resolveTaxAdjustments(
  draft: TaxAdjustmentsDraft,
  context: TaxAdjustmentsContext,
): ResolvedTaxAdjustments {
  const dependentResult = validateDependentCountDraft(
    draft.dependentCountDraft,
    draft.lastValidDependentCount,
  );

  const withholdings = resolveMonetaryAdjustment(draft.withholdings, context);
  const advances = resolveMonetaryAdjustment(draft.advances, context);
  const priorCredits = resolveMonetaryAdjustment(draft.priorCredits, context);

  const totalCreditsBs = roundBs(withholdings.amountBs + advances.amountBs + priorCredits.amountBs);
  const totalCreditsUt = bsToUt(totalCreditsBs, context.utValueBs);

  const grossIncomeResolved = draft.grossIncomeOverride.enabled
    ? resolveMonetaryAdjustment(draft.grossIncomeOverride, context)
    : null;

  const hasErrors =
    Boolean(dependentResult.error) ||
    !withholdings.isValid ||
    !advances.isValid ||
    !priorCredits.isValid ||
    Boolean(grossIncomeResolved && !grossIncomeResolved.isValid);

  return {
    dependentCount: dependentResult.value,
    dependentCountError: dependentResult.error,
    withholdings,
    advances,
    priorCredits,
    totalCreditsBs,
    totalCreditsUt,
    grossIncomeOverride: {
      enabled: draft.grossIncomeOverride.enabled,
      resolved: grossIncomeResolved,
    },
    hasErrors,
  };
}
