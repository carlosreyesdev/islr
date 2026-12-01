import { useCallback, useMemo, useState } from 'react';
import { parseLocaleNumber, roundRate } from '../domain/numeric';
import {
  createInitialTaxAdjustmentsDraft,
  MAX_DEPENDENTS,
  MIN_DEPENDENTS,
  type MonetaryAdjustmentDraft,
  type ResolvedTaxAdjustments,
  resolveTaxAdjustments,
  type TaxAdjustmentsDraft,
  type TaxCreditFieldKey,
  validateDependentCountDraft,
} from '../domain/tax-adjustments';

export type MonetaryAdjustmentPatch = Partial<
  Pick<MonetaryAdjustmentDraft, 'currency' | 'amountDraft' | 'rateDraft'>
>;

export interface UseTaxAdjustmentsResult {
  draft: TaxAdjustmentsDraft;
  resolved: ResolvedTaxAdjustments;
  setDependentCountDraft: (rawValue: string) => void;
  incrementDependents: () => void;
  decrementDependents: () => void;
  updateCreditField: (field: TaxCreditFieldKey, patch: MonetaryAdjustmentPatch) => void;
  revertCreditFieldRate: (field: TaxCreditFieldKey) => void;
  setGrossIncomeOverrideEnabled: (enabled: boolean) => void;
  updateGrossIncomeOverride: (patch: MonetaryAdjustmentPatch) => void;
  revertGrossIncomeOverrideRate: () => void;
  loadAdjustmentsDraft: (next: TaxAdjustmentsDraft) => void;
  resetAdjustments: () => void;
}

function parsePositiveRate(raw: string): number | null {
  const parsed = parseLocaleNumber(raw);
  if (parsed === null || !Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  const rounded = roundRate(parsed);
  return rounded > 0 ? rounded : null;
}

function applyMonetaryPatch<T extends MonetaryAdjustmentDraft>(
  current: T,
  patch: MonetaryAdjustmentPatch,
): T {
  const isEditingRate = patch.rateDraft !== undefined;
  const validRate = isEditingRate ? parsePositiveRate(patch.rateDraft ?? '') : null;

  return {
    ...current,
    ...patch,
    isManualRate: isEditingRate ? true : current.isManualRate,
    lastValidManualRateBs: isEditingRate
      ? (validRate ?? current.lastValidManualRateBs)
      : current.lastValidManualRateBs,
  };
}

export function useTaxAdjustments(
  utValueBs: number,
  globalReferenceRateBs: number | null,
  initialDraft?: TaxAdjustmentsDraft,
): UseTaxAdjustmentsResult {
  const [draft, setDraft] = useState<TaxAdjustmentsDraft>(
    () => initialDraft ?? createInitialTaxAdjustmentsDraft(),
  );

  const resolved = useMemo(
    () =>
      resolveTaxAdjustments(draft, {
        utValueBs,
        globalReferenceRateBs,
      }),
    [draft, utValueBs, globalReferenceRateBs],
  );

  const setDependentCountDraft = useCallback((rawValue: string) => {
    setDraft((prev) => {
      const validation = validateDependentCountDraft(rawValue, prev.lastValidDependentCount);
      return {
        ...prev,
        dependentCountDraft: rawValue,
        lastValidDependentCount: validation.error ? prev.lastValidDependentCount : validation.value,
      };
    });
  }, []);

  const incrementDependents = useCallback(() => {
    setDraft((prev) => {
      const current = validateDependentCountDraft(
        prev.dependentCountDraft,
        prev.lastValidDependentCount,
      ).value;
      const next = Math.min(MAX_DEPENDENTS, current + 1);
      return {
        ...prev,
        dependentCountDraft: String(next),
        lastValidDependentCount: next,
      };
    });
  }, []);

  const decrementDependents = useCallback(() => {
    setDraft((prev) => {
      const current = validateDependentCountDraft(
        prev.dependentCountDraft,
        prev.lastValidDependentCount,
      ).value;
      const next = Math.max(MIN_DEPENDENTS, current - 1);
      return {
        ...prev,
        dependentCountDraft: String(next),
        lastValidDependentCount: next,
      };
    });
  }, []);

  const updateCreditField = useCallback(
    (field: TaxCreditFieldKey, patch: MonetaryAdjustmentPatch) => {
      setDraft((prev) => ({
        ...prev,
        [field]: applyMonetaryPatch(prev[field], patch),
      }));
    },
    [],
  );

  const revertCreditFieldRate = useCallback((field: TaxCreditFieldKey) => {
    setDraft((prev) => ({
      ...prev,
      [field]: {
        ...prev[field],
        rateDraft: '',
        isManualRate: false,
      },
    }));
  }, []);

  const setGrossIncomeOverrideEnabled = useCallback((enabled: boolean) => {
    setDraft((prev) => ({
      ...prev,
      grossIncomeOverride: {
        ...prev.grossIncomeOverride,
        enabled,
      },
    }));
  }, []);

  const updateGrossIncomeOverride = useCallback((patch: MonetaryAdjustmentPatch) => {
    setDraft((prev) => ({
      ...prev,
      grossIncomeOverride: applyMonetaryPatch(prev.grossIncomeOverride, patch),
    }));
  }, []);

  const revertGrossIncomeOverrideRate = useCallback(() => {
    setDraft((prev) => ({
      ...prev,
      grossIncomeOverride: {
        ...prev.grossIncomeOverride,
        rateDraft: '',
        isManualRate: false,
      },
    }));
  }, []);

  const loadAdjustmentsDraft = useCallback((next: TaxAdjustmentsDraft) => {
    setDraft(next);
  }, []);

  const resetAdjustments = useCallback(() => {
    setDraft(createInitialTaxAdjustmentsDraft());
  }, []);

  return {
    draft,
    resolved,
    setDependentCountDraft,
    incrementDependents,
    decrementDependents,
    updateCreditField,
    revertCreditFieldRate,
    setGrossIncomeOverrideEnabled,
    updateGrossIncomeOverride,
    revertGrossIncomeOverrideRate,
    loadAdjustmentsDraft,
    resetAdjustments,
  };
}
