import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultFiscalParameters } from '../domain/fiscal-parameters';
import { consolidateIncome, createInitialIncomeState } from '../domain/income';
import {
  compareDeductionRegimes,
  createInitialItemizedDeductionsDraft,
  resolveItemizedDeductions,
} from '../domain/itemized-deductions';
import {
  buildSavedSimulationSummary,
  buildSimulationSnapshot,
  hasSimulationData,
  type SavedSimulationSummary,
  type SimulationSnapshot,
} from '../domain/simulation';
import { createInitialTaxAdjustmentsDraft } from '../domain/tax-adjustments';
import {
  readDraftEnvelope,
  readHistoryEnvelope,
  SIMULATION_DRAFT_STORAGE_KEY,
  SIMULATION_HISTORY_STORAGE_KEY,
} from '../services/simulation-storage';
import {
  readInitialSimulationBootState,
  useSimulationPersistence,
} from './useSimulationPersistence';

function makeSnapshotAndSummary(amountDraft = ''): {
  snapshot: SimulationSnapshot;
  summary: SavedSimulationSummary;
  hasData: boolean;
} {
  const fiscalParameters = createDefaultFiscalParameters();
  const income = createInitialIncomeState('2026-03-17');
  income.lumpSum.amountDraft = amountDraft;
  const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
  const adjustments = createInitialTaxAdjustmentsDraft();

  const incomeSummary = consolidateIncome(income, null, fiscalParameters);
  const resolvedDeductions = resolveItemizedDeductions(deductions, {
    bcvSeries: null,
    fiscalParameters,
    globalReferenceRateBs: null,
    globalReferenceRateDate: null,
  });
  const comparison = compareDeductionRegimes({
    fiscalParameters,
    annualNetEnrichmentBs: incomeSummary.totalIncomeBs,
    itemizedDeductions: resolvedDeductions,
    regimeSelection: deductions.regimeSelection,
    dependentCount: 0,
    credits: { withholdingsBs: 0, advancesBs: 0, priorCreditsBs: 0 },
    globalReferenceRateBs: null,
  });

  const snapshot = buildSimulationSnapshot({
    fiscalParameters,
    income,
    incomeSummary,
    deductions,
    resolvedDeductions,
    adjustments,
  });
  const summary = buildSavedSimulationSummary(comparison.activeResult, incomeSummary);

  return {
    snapshot,
    summary,
    hasData: hasSimulationData(snapshot),
  };
}

describe('src/hooks/useSimulationPersistence.ts', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('skips writing an empty draft on fresh visit, auto-saves after debounce, and flushes pending edits on pagehide', () => {
    const bootState = readInitialSimulationBootState();
    const initial = makeSnapshotAndSummary('');

    const { result, rerender } = renderHook(
      ({ snapshot, hasData }) =>
        useSimulationPersistence({
          bootState,
          currentSnapshot: snapshot,
          hasData,
          debounceMs: 300,
        }),
      { initialProps: { snapshot: initial.snapshot, hasData: initial.hasData } },
    );

    vi.advanceTimersByTime(500);
    expect(window.localStorage.getItem(SIMULATION_DRAFT_STORAGE_KEY)).toBeNull();
    expect(result.current.autoSaveStatus).toBe('idle');

    // User enters income -> transitions to saving, writes after 300 ms
    const entered = makeSnapshotAndSummary('119282');
    rerender({ snapshot: entered.snapshot, hasData: entered.hasData });
    expect(result.current.autoSaveStatus).toBe('saving');
    expect(window.localStorage.getItem(SIMULATION_DRAFT_STORAGE_KEY)).toBeNull();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(result.current.autoSaveStatus).toBe('saved');
    expect(readDraftEnvelope().data?.snapshot.income.lumpSum.amountDraft).toBe('119282');

    // Immediate edit followed by pagehide flushes synchronously before timer completes
    const editedAgain = makeSnapshotAndSummary('200000');
    rerender({ snapshot: editedAgain.snapshot, hasData: editedAgain.hasData });
    expect(result.current.autoSaveStatus).toBe('saving');

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(result.current.autoSaveStatus).toBe('saved');
    expect(readDraftEnvelope().data?.snapshot.income.lumpSum.amountDraft).toBe('200000');
  });

  it('performs full history CRUD (save, load, rename, duplicate, delete) and clears draft without touching history', () => {
    const bootState = readInitialSimulationBootState();
    const scenario = makeSnapshotAndSummary('150000');

    const { result, rerender } = renderHook(
      ({ snapshot, hasData }) =>
        useSimulationPersistence({
          bootState,
          currentSnapshot: snapshot,
          hasData,
          debounceMs: 100,
        }),
      { initialProps: { snapshot: scenario.snapshot, hasData: scenario.hasData } },
    );

    let savedId = '';
    act(() => {
      const saveRes = result.current.saveSimulation('Escenario A', scenario.summary);
      expect(saveRes.ok).toBe(true);
      savedId = saveRes.saved?.id ?? '';
    });

    expect(result.current.history).toHaveLength(1);
    expect(result.current.activeSimulationId).toBe(savedId);
    expect(result.current.activeSimulationName).toBe('Escenario A');
    expect(readHistoryEnvelope().data?.items).toHaveLength(1);

    // Duplicate
    let duplicatedId = '';
    act(() => {
      const dup = result.current.duplicateSimulation(savedId);
      expect(dup).not.toBeNull();
      expect(dup?.name).toBe('Escenario A (copia)');
      duplicatedId = dup?.id ?? '';
    });
    expect(result.current.history).toHaveLength(2);

    // Rename active simulation
    act(() => {
      expect(result.current.renameSimulation(savedId, 'Escenario A Renombrado')).toBe(true);
    });
    expect(result.current.activeSimulationName).toBe('Escenario A Renombrado');
    expect(readHistoryEnvelope().data?.items.find((i) => i.id === savedId)?.name).toBe(
      'Escenario A Renombrado',
    );

    // Load duplicated simulation
    act(() => {
      const prepared = result.current.loadSimulation(duplicatedId, null);
      expect(prepared).not.toBeNull();
      expect(prepared?.income.lumpSum.amountDraft).toBe('150000');
    });
    expect(result.current.activeSimulationId).toBe(duplicatedId);

    // Delete active simulation -> clears activeSimulationId without deleting other items
    act(() => {
      expect(result.current.deleteSimulation(duplicatedId)).toBe(true);
    });
    expect(result.current.history).toHaveLength(1);
    expect(result.current.activeSimulationId).toBeNull();
    expect(result.current.activeSimulationName).toBeNull();

    // Flush draft then reset active draft -> removes draft key, preserves history
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(window.localStorage.getItem(SIMULATION_DRAFT_STORAGE_KEY)).not.toBeNull();

    const blank = makeSnapshotAndSummary('');
    act(() => {
      result.current.clearActiveDraft();
    });
    rerender({ snapshot: blank.snapshot, hasData: blank.hasData });

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(window.localStorage.getItem(SIMULATION_DRAFT_STORAGE_KEY)).toBeNull();
    expect(readHistoryEnvelope().data?.items).toHaveLength(1);
    expect(result.current.autoSaveStatus).toBe('idle');
  });

  it('rolls back React history state and surfaces a warning notice on QuotaExceededError', () => {
    const bootState = readInitialSimulationBootState();
    const scenario = makeSnapshotAndSummary('95000');

    const failingStorage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(() => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }),
      removeItem: vi.fn(),
    } as unknown as Storage;

    const { result } = renderHook(() =>
      useSimulationPersistence({
        bootState,
        currentSnapshot: scenario.snapshot,
        hasData: scenario.hasData,
        storage: failingStorage,
      }),
    );

    act(() => {
      const saveRes = result.current.saveSimulation('No cabe', scenario.summary);
      expect(saveRes.ok).toBe(false);
    });

    expect(result.current.history).toHaveLength(0);
    expect(result.current.storageNotice?.variant).toBe('warning');
    expect(result.current.storageNotice?.message).toMatch(/lleno/i);
  });

  it('hydrates synchronously from persisted draft and surfaces corruption recovery notices', () => {
    window.localStorage.setItem(SIMULATION_DRAFT_STORAGE_KEY, '{corrupt');
    window.localStorage.setItem(SIMULATION_HISTORY_STORAGE_KEY, '{corrupt');

    const boot = readInitialSimulationBootState();
    expect(boot.initialDraftEnvelope).toBeNull();
    expect(boot.initialHistoryItems).toEqual([]);
    expect(boot.isStorageAvailable).toBe(true);
    expect(boot.initialNotice?.heading).toBe('Datos locales recuperados');
    expect(boot.initialNotice?.message).toMatch(/borrador local dañado/i);
    expect(boot.initialNotice?.message).toMatch(/historial local/i);
  });

  it('suspends draft auto-save while in shared preview mode and resumes cleanly on adoption', () => {
    // Seed an existing local draft first
    const prior = makeSnapshotAndSummary('80000');
    const initialBoot = readInitialSimulationBootState();
    const { unmount: unmountSeed } = renderHook(() =>
      useSimulationPersistence({
        bootState: initialBoot,
        currentSnapshot: prior.snapshot,
        hasData: prior.hasData,
        debounceMs: 50,
      }),
    );
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(readDraftEnvelope().data?.snapshot.income.lumpSum.amountDraft).toBe('80000');
    unmountSeed();

    // Open a shared simulation with suspendDraftAutoSave: true
    const bootWithPrior = readInitialSimulationBootState();
    const shared = makeSnapshotAndSummary('250000');

    const { result, rerender } = renderHook(
      ({ snapshot, hasData, suspend }) =>
        useSimulationPersistence({
          bootState: bootWithPrior,
          currentSnapshot: snapshot,
          hasData,
          suspendDraftAutoSave: suspend,
          debounceMs: 100,
        }),
      {
        initialProps: {
          snapshot: shared.snapshot,
          hasData: shared.hasData,
          suspend: true,
        },
      },
    );

    act(() => {
      vi.advanceTimersByTime(500);
      window.dispatchEvent(new Event('pagehide'));
    });

    // Prior local draft remains untouched
    expect(readDraftEnvelope().data?.snapshot.income.lumpSum.amountDraft).toBe('80000');

    // Also test showFeedbackNotice
    act(() => {
      result.current.showFeedbackNotice({
        variant: 'success',
        message: 'Resumen copiado al portapapeles.',
      });
    });
    expect(result.current.feedbackNotice?.message).toBe('Resumen copiado al portapapeles.');

    // User adopts shared simulation as local draft -> auto-save resumes and persists 250000
    act(() => {
      result.current.adoptCurrentDraft('Simulación compartida adoptada.');
    });
    rerender({
      snapshot: shared.snapshot,
      hasData: shared.hasData,
      suspend: false,
    });

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(readDraftEnvelope().data?.snapshot.income.lumpSum.amountDraft).toBe('250000');
    expect(result.current.autoSaveStatus).toBe('saved');
  });
});
