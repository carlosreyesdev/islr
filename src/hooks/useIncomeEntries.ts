import { useCallback, useMemo, useState } from 'react';
import {
  type BcvRateSeries,
  getCaracasTodayIsoDate,
  type IsoDateString,
} from '../domain/bcv-rates';
import type { FiscalParameters } from '../domain/fiscal-parameters';
import {
  type ConsolidatedIncomeSummary,
  type CurrencyCode,
  consolidateIncome,
  createIncomeEntryDraft,
  createInitialIncomeState,
  type IncomeEntryDraft,
  type IncomeEntryMode,
  type IncomeStateDraft,
  type LumpSumIncomeDraft,
} from '../domain/income';
import { parseLocaleNumber, roundRate } from '../domain/numeric';

let fallbackIdCounter = 0;

function generateEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  fallbackIdCounter += 1;
  return `income-${Date.now()}-${fallbackIdCounter}`;
}

function parsePositiveRate(raw: string): number | null {
  const parsed = parseLocaleNumber(raw);
  if (parsed === null || !Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  const rounded = roundRate(parsed);
  return rounded > 0 ? rounded : null;
}

export type LumpSumPatch = Partial<
  Pick<LumpSumIncomeDraft, 'currency' | 'date' | 'amountDraft' | 'rateDraft'>
>;

export type IncomeEntryPatch = Partial<
  Pick<IncomeEntryDraft, 'description' | 'date' | 'currency' | 'amountDraft' | 'rateDraft'>
>;

export interface AddIncomeEntryInitial {
  description?: string;
  date?: IsoDateString;
  currency?: CurrencyCode;
}

export interface UseIncomeEntriesResult {
  state: IncomeStateDraft;
  summary: ConsolidatedIncomeSummary;
  isLumpSumTouched: boolean;
  setMode: (mode: IncomeEntryMode) => void;
  setGlobalReferenceRate: (rawValue: string) => void;
  revertGlobalReferenceRate: () => void;
  updateLumpSum: (patch: LumpSumPatch) => void;
  revertLumpSumRate: () => void;
  addEntry: (initial?: AddIncomeEntryInitial) => string;
  updateEntry: (id: string, patch: IncomeEntryPatch) => void;
  revertEntryRateToBcv: (id: string) => void;
  duplicateEntry: (id: string) => string | null;
  removeEntry: (id: string) => void;
  loadIncomeState: (next: IncomeStateDraft) => void;
  resetIncomeState: () => void;
}

export function useIncomeEntries(
  bcvSeries: BcvRateSeries | null,
  fiscalParameters: FiscalParameters,
  initialState?: IncomeStateDraft,
): UseIncomeEntriesResult {
  const [state, setState] = useState<IncomeStateDraft>(
    () => initialState ?? createInitialIncomeState(),
  );
  const [isLumpSumTouched, setIsLumpSumTouched] = useState(false);

  const summary = useMemo(
    () =>
      consolidateIncome(state, bcvSeries, fiscalParameters, {
        allowEmptyLumpSum: true,
      }),
    [state, bcvSeries, fiscalParameters],
  );

  const setMode = useCallback((mode: IncomeEntryMode) => {
    setState((prev) => {
      if (prev.mode === mode) {
        return prev;
      }

      if (mode === 'itemized' && prev.entries.length === 0) {
        const seeded = createIncomeEntryDraft({
          id: generateEntryId(),
          date: getCaracasTodayIsoDate(),
          currency: prev.lumpSum.currency,
        });
        return {
          ...prev,
          mode,
          entries: [seeded],
        };
      }

      return {
        ...prev,
        mode,
      };
    });
  }, []);

  const setGlobalReferenceRate = useCallback((rawValue: string) => {
    setState((prev) => {
      const validRate = parsePositiveRate(rawValue);
      return {
        ...prev,
        globalReferenceRate: {
          rateDraft: rawValue,
          isManualOverride: true,
          lastValidRateBs: validRate ?? prev.globalReferenceRate.lastValidRateBs,
        },
      };
    });
  }, []);

  const revertGlobalReferenceRate = useCallback(() => {
    setState((prev) => ({
      ...prev,
      globalReferenceRate: {
        rateDraft: '',
        isManualOverride: false,
        lastValidRateBs: null,
      },
    }));
  }, []);

  const updateLumpSum = useCallback((patch: LumpSumPatch) => {
    if (patch.amountDraft !== undefined) {
      setIsLumpSumTouched(true);
    }

    setState((prev) => {
      const isEditingRate = patch.rateDraft !== undefined;
      const validRate = isEditingRate ? parsePositiveRate(patch.rateDraft ?? '') : null;

      return {
        ...prev,
        lumpSum: {
          ...prev.lumpSum,
          ...patch,
          isManualRate: isEditingRate ? true : prev.lumpSum.isManualRate,
          lastValidManualRateBs: isEditingRate
            ? (validRate ?? prev.lumpSum.lastValidManualRateBs)
            : prev.lumpSum.lastValidManualRateBs,
        },
      };
    });
  }, []);

  const revertLumpSumRate = useCallback(() => {
    setState((prev) => ({
      ...prev,
      lumpSum: {
        ...prev.lumpSum,
        rateDraft: '',
        isManualRate: false,
      },
    }));
  }, []);

  const addEntry = useCallback((initial?: AddIncomeEntryInitial): string => {
    const id = generateEntryId();
    const newEntry = createIncomeEntryDraft({
      id,
      date: initial?.date ?? getCaracasTodayIsoDate(),
      currency: initial?.currency ?? 'USD',
      description: initial?.description ?? '',
    });

    setState((prev) => ({
      ...prev,
      entries: [...prev.entries, newEntry],
    }));

    return id;
  }, []);

  const updateEntry = useCallback((id: string, patch: IncomeEntryPatch) => {
    setState((prev) => {
      let changed = false;
      const nextEntries = prev.entries.map((entry) => {
        if (entry.id !== id) {
          return entry;
        }
        changed = true;
        const isEditingRate = patch.rateDraft !== undefined;
        const validRate = isEditingRate ? parsePositiveRate(patch.rateDraft ?? '') : null;

        return {
          ...entry,
          ...patch,
          isManualRate: isEditingRate ? true : entry.isManualRate,
          lastValidManualRateBs: isEditingRate
            ? (validRate ?? entry.lastValidManualRateBs)
            : entry.lastValidManualRateBs,
        };
      });

      return changed ? { ...prev, entries: nextEntries } : prev;
    });
  }, []);

  const revertEntryRateToBcv = useCallback((id: string) => {
    setState((prev) => {
      let changed = false;
      const nextEntries = prev.entries.map((entry) => {
        if (entry.id !== id) {
          return entry;
        }
        changed = true;
        return {
          ...entry,
          rateDraft: '',
          isManualRate: false,
        };
      });

      return changed ? { ...prev, entries: nextEntries } : prev;
    });
  }, []);

  const duplicateEntry = useCallback(
    (id: string): string | null => {
      if (!state.entries.some((entry) => entry.id === id)) {
        return null;
      }

      const nextId = generateEntryId();
      setState((prev) => {
        const index = prev.entries.findIndex((entry) => entry.id === id);
        if (index === -1) {
          return prev;
        }

        const source = prev.entries[index];
        if (!source) {
          return prev;
        }

        const clone: IncomeEntryDraft = {
          ...source,
          id: nextId,
        };

        const nextEntries = [
          ...prev.entries.slice(0, index + 1),
          clone,
          ...prev.entries.slice(index + 1),
        ];

        return {
          ...prev,
          entries: nextEntries,
        };
      });

      return nextId;
    },
    [state.entries],
  );

  const removeEntry = useCallback((id: string) => {
    setState((prev) => {
      const nextEntries = prev.entries.filter((entry) => entry.id !== id);
      if (nextEntries.length === prev.entries.length) {
        return prev;
      }
      return {
        ...prev,
        entries: nextEntries,
      };
    });
  }, []);

  const loadIncomeState = useCallback((next: IncomeStateDraft) => {
    setState(next);
    setIsLumpSumTouched(false);
  }, []);

  const resetIncomeState = useCallback(() => {
    setState(createInitialIncomeState());
    setIsLumpSumTouched(false);
  }, []);

  return {
    state,
    summary,
    isLumpSumTouched,
    setMode,
    setGlobalReferenceRate,
    revertGlobalReferenceRate,
    updateLumpSum,
    revertLumpSumRate,
    addEntry,
    updateEntry,
    revertEntryRateToBcv,
    duplicateEntry,
    removeEntry,
    loadIncomeState,
    resetIncomeState,
  };
}
