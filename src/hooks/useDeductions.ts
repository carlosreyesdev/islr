import { useCallback, useMemo, useState } from 'react';
import type { BcvRateSeries, IsoDateString } from '../domain/bcv-rates';
import type { FiscalParameters } from '../domain/fiscal-parameters';
import {
  createInitialItemizedDeductionsDraft,
  type DatedMonetaryDraft,
  type DeductionRegimeSelection,
  type HousingDeductionType,
  type ItemizedDeductionFieldKey,
  type ItemizedDeductionsDraft,
  type ResolvedItemizedDeductions,
  resolveItemizedDeductions,
} from '../domain/itemized-deductions';
import { parseLocaleNumber, roundRate } from '../domain/numeric';

export type DatedMonetaryPatch = Partial<
  Pick<DatedMonetaryDraft, 'currency' | 'date' | 'amountDraft' | 'rateDraft'>
>;

export interface UseDeductionsResult {
  draft: ItemizedDeductionsDraft;
  resolved: ResolvedItemizedDeductions;
  setRegimeSelection: (selection: DeductionRegimeSelection) => void;
  setHousingType: (housingType: HousingDeductionType) => void;
  updateField: (field: ItemizedDeductionFieldKey, patch: DatedMonetaryPatch) => void;
  revertFieldRateToBcv: (field: ItemizedDeductionFieldKey) => void;
  loadDeductionsDraft: (next: ItemizedDeductionsDraft) => void;
  resetDeductions: () => void;
}

function parsePositiveRate(raw: string): number | null {
  const parsed = parseLocaleNumber(raw);
  if (parsed === null || !Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  const rounded = roundRate(parsed);
  return rounded > 0 ? rounded : null;
}

function applyDatedMonetaryPatch(
  current: DatedMonetaryDraft,
  patch: DatedMonetaryPatch,
): DatedMonetaryDraft {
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

export function useDeductions(
  bcvSeries: BcvRateSeries | null,
  fiscalParameters: FiscalParameters,
  globalReferenceRateBs: number | null,
  globalReferenceRateDate: IsoDateString | null,
  initialDraft?: ItemizedDeductionsDraft,
): UseDeductionsResult {
  const [draft, setDraft] = useState<ItemizedDeductionsDraft>(
    () => initialDraft ?? createInitialItemizedDeductionsDraft(),
  );

  const resolved = useMemo(
    () =>
      resolveItemizedDeductions(draft, {
        bcvSeries,
        fiscalParameters,
        globalReferenceRateBs,
        globalReferenceRateDate,
      }),
    [draft, bcvSeries, fiscalParameters, globalReferenceRateBs, globalReferenceRateDate],
  );

  const setRegimeSelection = useCallback((selection: DeductionRegimeSelection) => {
    setDraft((prev) =>
      prev.regimeSelection === selection ? prev : { ...prev, regimeSelection: selection },
    );
  }, []);

  const setHousingType = useCallback((housingType: HousingDeductionType) => {
    setDraft((prev) => (prev.housingType === housingType ? prev : { ...prev, housingType }));
  }, []);

  const updateField = useCallback((field: ItemizedDeductionFieldKey, patch: DatedMonetaryPatch) => {
    setDraft((prev) => ({
      ...prev,
      [field]: applyDatedMonetaryPatch(prev[field], patch),
    }));
  }, []);

  const revertFieldRateToBcv = useCallback((field: ItemizedDeductionFieldKey) => {
    setDraft((prev) => ({
      ...prev,
      [field]: {
        ...prev[field],
        rateDraft: '',
        isManualRate: false,
      },
    }));
  }, []);

  const loadDeductionsDraft = useCallback((next: ItemizedDeductionsDraft) => {
    setDraft(next);
  }, []);

  const resetDeductions = useCallback(() => {
    setDraft(createInitialItemizedDeductionsDraft());
  }, []);

  return {
    draft,
    resolved,
    setRegimeSelection,
    setHousingType,
    updateField,
    revertFieldRateToBcv,
    loadDeductionsDraft,
    resetDeductions,
  };
}
