import {
  clampDependentCount,
  type DeductionRegimeSelection,
  type FiscalParameters,
  getCaracasTodayIsoDate,
  type HousingDeductionType,
  isValidFiscalParameters,
} from '@carlosreyesdev/islr-engine';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  type CreditsDraft,
  createIncomeEntryDraft,
  createInitialDraft,
  type DatedMoneyDraft,
  type GrossOverrideDraft,
  type IncomeEntryDraft,
  type IncomeMode,
  type SimulationDraft,
  type UndatedMoneyDraft,
} from './engine';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface SavedScenario {
  id: string;
  name: string;
  savedAt: string;
  draft: SimulationDraft;
}

export type UncappedDeductionField = 'education' | 'hcmInsurance' | 'medicalServices';
export type CreditField = keyof CreditsDraft;

export interface CalculatorStoreState {
  draft: SimulationDraft;
  scenarios: SavedScenario[];
  theme: ThemePreference;
  sharedBannerActive: boolean;

  setIncomeMode: (mode: IncomeMode) => void;
  updateLumpSumIncome: (patch: Partial<DatedMoneyDraft>) => void;
  addIncomeEntry: (initial?: Partial<Omit<IncomeEntryDraft, 'id'>>) => string;
  updateIncomeEntry: (id: string, patch: Partial<Omit<IncomeEntryDraft, 'id'>>) => void;
  removeIncomeEntry: (id: string) => void;
  updateGrossOverride: (patch: Partial<GrossOverrideDraft>) => void;

  setRegimeSelection: (selection: DeductionRegimeSelection) => void;
  updateDeduction: (field: UncappedDeductionField, patch: Partial<DatedMoneyDraft>) => void;
  setHousingType: (housingType: HousingDeductionType) => void;
  updateHousing: (patch: Partial<DatedMoneyDraft>) => void;

  setDependentCount: (count: number) => void;
  updateCredit: (field: CreditField, patch: Partial<UndatedMoneyDraft>) => void;

  setGlobalManualRate: (rate: string) => void;
  setFiscalParameters: (params: FiscalParameters) => void;
  resetFiscalParameters: () => void;

  saveScenario: (name: string) => SavedScenario;
  loadScenario: (id: string) => void;
  deleteScenario: (id: string) => void;
  restoreScenario: (scenario: SavedScenario) => void;

  replaceDraft: (draft: SimulationDraft, options?: { fromSharedUrl?: boolean }) => void;
  dismissSharedBanner: () => void;
  resetDraft: () => void;
  setTheme: (theme: ThemePreference) => void;
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const STORAGE_KEY = 'islr-calculator-state';

export const useCalculatorStore = create<CalculatorStoreState>()(
  persist(
    (set, get) => ({
      draft: createInitialDraft(),
      scenarios: [],
      theme: 'system',
      sharedBannerActive: false,

      setIncomeMode: (incomeMode) =>
        set((state) => ({
          draft: { ...state.draft, incomeMode },
        })),

      updateLumpSumIncome: (patch) =>
        set((state) => ({
          draft: {
            ...state.draft,
            lumpSumIncome: { ...state.draft.lumpSumIncome, ...patch },
          },
        })),

      addIncomeEntry: (initial) => {
        const id = createId('income');
        set((state) => {
          const lastEntry = state.draft.incomeEntries[state.draft.incomeEntries.length - 1];
          const baseEntry = createIncomeEntryDraft(
            id,
            initial?.date || lastEntry?.date || getCaracasTodayIsoDate(),
            initial?.currency ?? lastEntry?.currency ?? 'USD',
            initial?.description ?? '',
          );
          const nextEntry: IncomeEntryDraft = {
            ...baseEntry,
            ...initial,
            id,
          };
          return {
            draft: {
              ...state.draft,
              incomeEntries: [...state.draft.incomeEntries, nextEntry],
            },
          };
        });
        return id;
      },

      updateIncomeEntry: (id, patch) =>
        set((state) => ({
          draft: {
            ...state.draft,
            incomeEntries: state.draft.incomeEntries.map((entry) =>
              entry.id === id ? { ...entry, ...patch } : entry,
            ),
          },
        })),

      removeIncomeEntry: (id) =>
        set((state) => {
          const remaining = state.draft.incomeEntries.filter((entry) => entry.id !== id);
          return {
            draft: {
              ...state.draft,
              incomeEntries:
                remaining.length > 0
                  ? remaining
                  : [createIncomeEntryDraft(createId('income'), getCaracasTodayIsoDate(), 'USD')],
            },
          };
        }),

      updateGrossOverride: (patch) =>
        set((state) => ({
          draft: {
            ...state.draft,
            annualGrossIncomeOverride: {
              ...state.draft.annualGrossIncomeOverride,
              ...patch,
            },
          },
        })),

      setRegimeSelection: (regimeSelection) =>
        set((state) => ({
          draft: {
            ...state.draft,
            deductions: {
              ...state.draft.deductions,
              regimeSelection,
            },
          },
        })),

      updateDeduction: (field, patch) =>
        set((state) => ({
          draft: {
            ...state.draft,
            deductions: {
              ...state.draft.deductions,
              [field]: { ...state.draft.deductions[field], ...patch },
            },
          },
        })),

      setHousingType: (housingType) =>
        set((state) => ({
          draft: {
            ...state.draft,
            deductions: {
              ...state.draft.deductions,
              housingType,
            },
          },
        })),

      updateHousing: (patch) =>
        set((state) => ({
          draft: {
            ...state.draft,
            deductions: {
              ...state.draft.deductions,
              housing: { ...state.draft.deductions.housing, ...patch },
            },
          },
        })),

      setDependentCount: (count) =>
        set((state) => ({
          draft: {
            ...state.draft,
            dependentCount: clampDependentCount(count),
          },
        })),

      updateCredit: (field, patch) =>
        set((state) => ({
          draft: {
            ...state.draft,
            credits: {
              ...state.draft.credits,
              [field]: { ...state.draft.credits[field], ...patch },
            },
          },
        })),

      setGlobalManualRate: (globalManualRate) =>
        set((state) => ({
          draft: { ...state.draft, globalManualRate },
        })),

      setFiscalParameters: (params) => {
        if (!isValidFiscalParameters(params)) {
          return;
        }
        set((state) => ({
          draft: {
            ...state.draft,
            fiscalParameters: params,
          },
        }));
      },

      resetFiscalParameters: () =>
        set((state) => ({
          draft: {
            ...state.draft,
            fiscalParameters: null,
          },
        })),

      saveScenario: (name) => {
        const trimmed = name.trim() || 'Escenario sin título';
        const scenario: SavedScenario = {
          id: createId('scenario'),
          name: trimmed,
          savedAt: new Date().toISOString(),
          draft: structuredClone(get().draft),
        };
        set((state) => ({
          scenarios: [scenario, ...state.scenarios].slice(0, 25),
        }));
        return scenario;
      },

      loadScenario: (id) => {
        const found = get().scenarios.find((item) => item.id === id);
        if (!found) {
          return;
        }
        set({
          draft: structuredClone(found.draft),
          sharedBannerActive: false,
        });
      },

      deleteScenario: (id) =>
        set((state) => ({
          scenarios: state.scenarios.filter((item) => item.id !== id),
        })),

      restoreScenario: (scenario) =>
        set((state) => {
          if (state.scenarios.some((item) => item.id === scenario.id)) {
            return state;
          }
          return {
            scenarios: [scenario, ...state.scenarios].slice(0, 25),
          };
        }),

      replaceDraft: (draft, options) =>
        set({
          draft: structuredClone(draft),
          sharedBannerActive: Boolean(options?.fromSharedUrl),
        }),

      dismissSharedBanner: () => set({ sharedBannerActive: false }),

      resetDraft: () =>
        set({
          draft: createInitialDraft(),
          sharedBannerActive: false,
        }),

      setTheme: (theme) => set({ theme }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        draft: state.draft,
        scenarios: state.scenarios,
        theme: state.theme,
      }),
    },
  ),
);
