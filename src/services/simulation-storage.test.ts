import { beforeEach, describe, expect, it, vi } from 'vitest';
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
  type DraftStorageEnvelope,
  type HistoryStorageEnvelope,
  type SavedSimulation,
  SIMULATION_SCHEMA_VERSION,
} from '../domain/simulation';
import { createInitialTaxAdjustmentsDraft } from '../domain/tax-adjustments';
import {
  clearDraftEnvelope,
  readDraftEnvelope,
  readHistoryEnvelope,
  SIMULATION_DRAFT_STORAGE_KEY,
  SIMULATION_HISTORY_STORAGE_KEY,
  STORAGE_DRAFT_CORRUPTED_NOTICE,
  STORAGE_HISTORY_CORRUPTED_NOTICE,
  STORAGE_QUOTA_EXCEEDED_NOTICE,
  STORAGE_UNAVAILABLE_NOTICE,
  STORAGE_UNSUPPORTED_VERSION_NOTICE,
  writeDraftEnvelope,
  writeHistoryEnvelope,
} from './simulation-storage';

function makeSampleSimulation(id = 'sim-1', name = 'Escenario 1'): SavedSimulation {
  const fiscalParameters = createDefaultFiscalParameters();
  const income = createInitialIncomeState('2026-03-17');
  income.lumpSum.amountDraft = '100000';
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
    id,
    name,
    createdAt: '2026-03-17T15:00:00.000Z',
    updatedAt: '2026-03-17T15:00:00.000Z',
    snapshot,
    summary,
  };
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('src/services/simulation-storage.ts', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
  });

  it('round-trips draft and history envelopes and clears draft without touching history', () => {
    const sample = makeSampleSimulation();
    const draft: DraftStorageEnvelope = {
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      updatedAt: '2026-03-17T16:00:00.000Z',
      activeSimulationId: sample.id,
      activeSimulationName: sample.name,
      snapshot: sample.snapshot,
    };
    const history: HistoryStorageEnvelope = {
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      items: [sample],
    };

    expect(writeDraftEnvelope(draft, storage)).toEqual({ ok: true });
    expect(writeHistoryEnvelope(history, storage)).toEqual({ ok: true });

    const readDraft = readDraftEnvelope(storage);
    expect(readDraft.ok).toBe(true);
    expect(readDraft.data).toEqual(draft);

    const readHistory = readHistoryEnvelope(storage);
    expect(readHistory.ok).toBe(true);
    expect(readHistory.data?.items).toHaveLength(1);
    expect(readHistory.data?.items[0]?.id).toBe('sim-1');

    expect(clearDraftEnvelope(storage)).toEqual({ ok: true });
    expect(readDraftEnvelope(storage)).toEqual({ ok: true, data: null });
    expect(readHistoryEnvelope(storage).data?.items).toHaveLength(1);
  });

  it('classifies QuotaExceededError on draft and history writes', () => {
    const sample = makeSampleSimulation();
    const quotaStorage = {
      ...storage,
      setItem: vi.fn(() => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }),
    } as unknown as Storage;

    const draftResult = writeDraftEnvelope(
      {
        schemaVersion: SIMULATION_SCHEMA_VERSION,
        updatedAt: '2026-03-17T16:00:00.000Z',
        activeSimulationId: null,
        activeSimulationName: null,
        snapshot: sample.snapshot,
      },
      quotaStorage,
    );
    expect(draftResult).toEqual({
      ok: false,
      errorCode: 'quota-exceeded',
      noticeMessage: STORAGE_QUOTA_EXCEEDED_NOTICE,
    });

    const historyResult = writeHistoryEnvelope(
      { schemaVersion: SIMULATION_SCHEMA_VERSION, items: [sample] },
      quotaStorage,
    );
    expect(historyResult).toEqual({
      ok: false,
      errorCode: 'quota-exceeded',
      noticeMessage: STORAGE_QUOTA_EXCEEDED_NOTICE,
    });
  });

  it('handles SecurityError and null storage gracefully as unavailable', () => {
    const blockedStorage = {
      getItem: vi.fn(() => {
        throw new DOMException('Blocked', 'SecurityError');
      }),
      setItem: vi.fn(() => {
        throw new DOMException('Blocked', 'SecurityError');
      }),
      removeItem: vi.fn(() => {
        throw new DOMException('Blocked', 'SecurityError');
      }),
    } as unknown as Storage;

    expect(readDraftEnvelope(blockedStorage)).toEqual({
      ok: false,
      data: null,
      errorCode: 'unavailable',
      noticeMessage: STORAGE_UNAVAILABLE_NOTICE,
    });
    expect(readHistoryEnvelope(null)).toEqual({
      ok: false,
      data: null,
      errorCode: 'unavailable',
      noticeMessage: STORAGE_UNAVAILABLE_NOTICE,
    });
    expect(clearDraftEnvelope(blockedStorage)).toEqual({
      ok: false,
      errorCode: 'unavailable',
      noticeMessage: STORAGE_UNAVAILABLE_NOTICE,
    });
  });

  it('recovers cleanly from corrupted JSON, partial history corruption, and unsupported schema versions', () => {
    storage.setItem(SIMULATION_DRAFT_STORAGE_KEY, '{corrupted');
    expect(readDraftEnvelope(storage)).toEqual({
      ok: false,
      data: null,
      errorCode: 'corrupted',
      noticeMessage: STORAGE_DRAFT_CORRUPTED_NOTICE,
    });

    storage.setItem(SIMULATION_HISTORY_STORAGE_KEY, 'not-json');
    expect(readHistoryEnvelope(storage)).toEqual({
      ok: false,
      data: null,
      errorCode: 'corrupted',
      noticeMessage: STORAGE_HISTORY_CORRUPTED_NOTICE,
    });

    storage.setItem(
      SIMULATION_DRAFT_STORAGE_KEY,
      JSON.stringify({ schemaVersion: 99, updatedAt: '2026-03-17T16:00:00.000Z', snapshot: {} }),
    );
    expect(readDraftEnvelope(storage)).toEqual({
      ok: false,
      data: null,
      errorCode: 'unsupported-version',
      noticeMessage: STORAGE_UNSUPPORTED_VERSION_NOTICE,
    });

    const valid = makeSampleSimulation('valid-1', 'Válido');
    storage.setItem(
      SIMULATION_HISTORY_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: SIMULATION_SCHEMA_VERSION,
        items: [valid, { id: 'broken', name: 'Bad item' }],
      }),
    );

    const partial = readHistoryEnvelope(storage);
    expect(partial.ok).toBe(true);
    expect(partial.errorCode).toBe('corrupted');
    expect(partial.data?.items).toHaveLength(1);
    expect(partial.noticeMessage).toMatch(/omitieron \(1\)/);
  });
});
