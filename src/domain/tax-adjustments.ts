import {
  bsToUt,
  type CreditRateSource,
  type CurrencyCode,
  clampDependentCount,
  MAX_DEPENDENTS,
  MIN_DEPENDENTS,
  roundBs,
} from '@carlosreyesdev/islr-engine';
import { resolveUndatedMonetaryDraft } from './monetary-drafts';
import { formatUndatedMonetaryErrorsEsVe } from './monetary-messages';
import { parseInteger } from './numeric';

export type { CreditRateSource };
export { MAX_DEPENDENTS, MIN_DEPENDENTS };

export type TaxCreditFieldKey = 'withholdings' | 'advances' | 'priorCredits';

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
  const safeFallback = clampDependentCount(fallback);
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
  const core = resolveUndatedMonetaryDraft(draft, {
    utValueBs: context.utValueBs,
    globalReferenceRateBs: context.globalReferenceRateBs,
    requireRateWhenZero: false,
  });

  return {
    currency: core.currency,
    originalAmount: core.originalAmount,
    effectiveRateBs: core.effectiveRateBs,
    rateSource: core.rateSource,
    amountBs: core.amountBs,
    amountUt: core.amountUt,
    errors: formatUndatedMonetaryErrorsEsVe(core.errorCodes),
    isValid: core.isValid,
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
