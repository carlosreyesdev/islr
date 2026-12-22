import {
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
  type LaborIncomeDraft,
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

export type DeductionCategoryField = 'education' | 'health' | 'food' | 'clothing';
export type LaborIncomeField = keyof LaborIncomeDraft;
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
  restoreIncomeEntry: (entry: IncomeEntryDraft, index: number) => void;
  updateLaborIncome: (field: LaborIncomeField, patch: Partial<UndatedMoneyDraft>) => void;
  updateGrossOverride: (patch: Partial<GrossOverrideDraft>) => void;

  setRegimeSelection: (selection: DeductionRegimeSelection) => void;
  updateDeduction: (field: DeductionCategoryField, patch: Partial<DatedMoneyDraft>) => void;
  setCatastrophicHealth: (checked: boolean) => void;
  setHousingType: (housingType: HousingDeductionType) => void;
  updateHousing: (patch: Partial<DatedMoneyDraft>) => void;

  updateCredit: (field: CreditField, patch: Partial<UndatedMoneyDraft>) => void;

  setGlobalManualRate: (rate: string) => void;
  setFiscalParameters: (params: FiscalParameters) => boolean;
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

export const STORAGE_KEY = 'islr-calculator-state-v2';

export function isDraftPristine(draft: SimulationDraft): boolean {
  const hasLumpSum =
    draft.lumpSumIncome.amount.trim().length > 0 ||
    draft.lumpSumIncome.manualRate.trim().length > 0;
  const hasEntries = draft.incomeEntries.some(
    (entry) => entry.amount.trim().length > 0 || entry.manualRate.trim().length > 0,
  );
  const hasLaborIncome =
    draft.laborIncome.regular.amount.trim().length > 0 ||
    draft.laborIncome.accidental.amount.trim().length > 0 ||
    draft.laborIncome.bonus.amount.trim().length > 0;
  const hasGrossOverride =
    draft.annualGrossIncomeOverride.enabled ||
    draft.annualGrossIncomeOverride.amount.trim().length > 0;
  const hasDeductions =
    draft.deductions.regimeSelection !== 'auto' ||
    draft.deductions.catastrophicHealth ||
    draft.deductions.housingType !== 'none' ||
    draft.deductions.education.amount.trim().length > 0 ||
    draft.deductions.health.amount.trim().length > 0 ||
    draft.deductions.food.amount.trim().length > 0 ||
    draft.deductions.clothing.amount.trim().length > 0 ||
    draft.deductions.housing.amount.trim().length > 0;
  const hasCredits =
    draft.credits.withholdings.amount.trim().length > 0 ||
    draft.credits.advances.amount.trim().length > 0 ||
    draft.credits.priorCredits.amount.trim().length > 0;

  return !(
    hasLumpSum ||
    hasEntries ||
    hasLaborIncome ||
    hasGrossOverride ||
    hasDeductions ||
    hasCredits ||
    draft.globalManualRate.trim().length > 0 ||
    draft.fiscalParameters !== null
  );
}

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

      restoreIncomeEntry: (entry, index) =>
        set((state) => {
          const current = state.draft.incomeEntries;
          if (current.some((item) => item.id === entry.id)) {
            return state;
          }
          const isSingleEmptyPlaceholder =
            current.length === 1 &&
            current[0] !== undefined &&
            current[0].amount.trim().length === 0 &&
            current[0].manualRate.trim().length === 0;
          if (isSingleEmptyPlaceholder) {
            return {
              draft: {
                ...state.draft,
                incomeEntries: [entry],
              },
            };
          }
          const clampedIndex = Math.max(0, Math.min(index, current.length));
          const next = [...current];
          next.splice(clampedIndex, 0, entry);
          return {
            draft: {
              ...state.draft,
              incomeEntries: next,
            },
          };
        }),

      updateLaborIncome: (field, patch) =>
        set((state) => ({
          draft: {
            ...state.draft,
            laborIncome: {
              ...state.draft.laborIncome,
              [field]: { ...state.draft.laborIncome[field], ...patch },
            },
          },
        })),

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

      setCatastrophicHealth: (catastrophicHealth) =>
        set((state) => ({
          draft: {
            ...state.draft,
            deductions: {
              ...state.draft.deductions,
              catastrophicHealth,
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
          return false;
        }
        set((state) => ({
          draft: {
            ...state.draft,
            fiscalParameters: params,
          },
        }));
        return true;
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
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        draft: state.draft,
        scenarios: state.scenarios,
        theme: state.theme,
      }),
    },
  ),
);
