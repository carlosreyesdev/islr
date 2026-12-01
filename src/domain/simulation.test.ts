import { describe, expect, it } from 'vitest';
import type { BcvRateSeries } from './bcv-rates';
import { createDefaultFiscalParameters, type FiscalParameters } from './fiscal-parameters';
import { consolidateIncome, createIncomeEntryDraft, createInitialIncomeState } from './income';
import {
  compareDeductionRegimes,
  createInitialItemizedDeductionsDraft,
  resolveItemizedDeductions,
} from './itemized-deductions';
import {
  buildSavedSimulationSummary,
  buildSimulationSnapshot,
  createDuplicateSimulationName,
  type DraftStorageEnvelope,
  formatDefaultSimulationName,
  formatSavedTimestampEsVe,
  type HistoryStorageEnvelope,
  hasSimulationData,
  MAX_SIMULATION_NAME_LENGTH,
  mergeBcvSeriesWithSnapshot,
  migrateSimulationSnapshot,
  parseDraftStorageEnvelope,
  parseHistoryStorageEnvelope,
  prepareLoadedSimulation,
  type SavedSimulation,
  SIMULATION_SCHEMA_VERSION,
  sanitizeSimulationName,
  validateSimulationSnapshot,
} from './simulation';
import { createInitialTaxAdjustmentsDraft, resolveTaxAdjustments } from './tax-adjustments';

const BASE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-17T14:00:00.000Z',
  points: [
    { date: '2026-03-13', rateBs: 64.5 },
    { date: '2026-03-17', rateBs: 66.0 },
  ],
};

const NEWER_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-25T14:00:00.000Z',
  points: [
    { date: '2026-03-13', rateBs: 64.5 },
    { date: '2026-03-17', rateBs: 66.0 },
    { date: '2026-03-25', rateBs: 75.0 },
  ],
};

function evaluateFullScenario(
  fiscalParameters: FiscalParameters,
  income: ReturnType<typeof createInitialIncomeState>,
  deductions: ReturnType<typeof createInitialItemizedDeductionsDraft>,
  adjustments: ReturnType<typeof createInitialTaxAdjustmentsDraft>,
  bcvSeries: BcvRateSeries | null,
) {
  const incomeSummary = consolidateIncome(income, bcvSeries, fiscalParameters);
  const resolvedDeductions = resolveItemizedDeductions(deductions, {
    bcvSeries,
    fiscalParameters,
    globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
    globalReferenceRateDate: incomeSummary.globalReferenceRateDate,
  });
  const resolvedAdjustments = resolveTaxAdjustments(adjustments, {
    utValueBs: fiscalParameters.utValueBs,
    globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
  });
  const grossOverrideResolved = resolvedAdjustments.grossIncomeOverride.resolved;
  const annualGrossIncomeBs =
    adjustments.grossIncomeOverride.enabled &&
    adjustments.grossIncomeOverride.amountDraft.trim().length > 0 &&
    grossOverrideResolved?.isValid
      ? grossOverrideResolved.amountBs
      : null;

  const comparison = compareDeductionRegimes({
    fiscalParameters,
    annualNetEnrichmentBs: incomeSummary.totalIncomeBs,
    annualGrossIncomeBs,
    itemizedDeductions: resolvedDeductions,
    regimeSelection: deductions.regimeSelection,
    dependentCount: resolvedAdjustments.dependentCount,
    credits: {
      withholdingsBs: resolvedAdjustments.withholdings.amountBs,
      advancesBs: resolvedAdjustments.advances.amountBs,
      priorCreditsBs: resolvedAdjustments.priorCredits.amountBs,
    },
    globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
  });

  return {
    incomeSummary,
    resolvedDeductions,
    resolvedAdjustments,
    comparison,
  };
}

describe('src/domain/simulation.ts', () => {
  it('builds a deep-cloned versioned snapshot and accurate SavedSimulationSummary', () => {
    const fiscalParameters = createDefaultFiscalParameters();
    fiscalParameters.fiscalYear = 2025;
    fiscalParameters.utValueBs = 50;

    const income = createInitialIncomeState('2026-03-17');
    income.mode = 'itemized';
    income.entries = [
      {
        ...createIncomeEntryDraft({ id: 'e1', date: '2026-03-13', currency: 'USD' }),
        description: 'Honorarios marzo',
        amountDraft: '2000',
      },
      {
        ...createIncomeEntryDraft({ id: 'e2', date: '2026-03-17', currency: 'Bs' }),
        description: 'Salario anual',
        amountDraft: '50000',
      },
    ];

    const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
    deductions.housingType = 'mortgage';
    deductions.mortgage.amountDraft = '60000';
    deductions.education.currency = 'USD';
    deductions.education.date = '2026-03-14'; // Weekend -> prior business day 2026-03-13 (64.5)
    deductions.education.amountDraft = '300';

    const adjustments = createInitialTaxAdjustmentsDraft();
    adjustments.dependentCountDraft = '2';
    adjustments.lastValidDependentCount = 2;
    adjustments.withholdings.amountDraft = '5000';

    const evaluated = evaluateFullScenario(
      fiscalParameters,
      income,
      deductions,
      adjustments,
      BASE_BCV_SERIES,
    );

    const snapshot = buildSimulationSnapshot({
      fiscalParameters,
      income,
      incomeSummary: evaluated.incomeSummary,
      deductions,
      resolvedDeductions: evaluated.resolvedDeductions,
      adjustments,
    });

    expect(snapshot.schemaVersion).toBe(SIMULATION_SCHEMA_VERSION);
    expect(snapshot.bcvRates.referenceRateBs).toBe(66);
    expect(snapshot.bcvRates.referenceRateDate).toBe('2026-03-17');
    expect(snapshot.bcvRates.dateRates).toEqual([
      { date: '2026-03-13', rateBs: 64.5 },
      { date: '2026-03-17', rateBs: 66 },
    ]);
    expect(snapshot.bcvRates.fallbackFieldRates).toBeUndefined();

    // Mutating source state must not mutate the snapshot
    fiscalParameters.utValueBs = 999;
    if (income.entries[0]) {
      income.entries[0].amountDraft = '99999';
    }
    expect(snapshot.fiscalParameters.utValueBs).toBe(50);
    expect(snapshot.income.entries[0]?.amountDraft).toBe('2000');

    const summary = buildSavedSimulationSummary(
      evaluated.comparison.activeResult,
      evaluated.incomeSummary,
    );
    expect(summary.fiscalYear).toBe(2025);
    expect(summary.utValueBs).toBe(50);
    expect(summary.totalIncomeBs).toBe(evaluated.comparison.activeResult.annualNetEnrichmentBs);
    expect(summary.totalIncomeUsd).toBe(evaluated.incomeSummary.referenceTotalUsd);
    expect(summary.activeRegime).toBe(evaluated.comparison.activeResult.deductionRegime);
    expect(summary.outcome).toBe(evaluated.comparison.activeResult.outcome);
    expect(summary.taxPayableBs).toBe(evaluated.comparison.activeResult.taxPayableBs);
    expect(summary.taxCreditBs).toBe(evaluated.comparison.activeResult.taxCreditBs);
  });

  it('reproduces the EXACT calculation result on load offline (liveBcvSeries = null) AND after newer BCV rates arrive', () => {
    const fiscalParameters = createDefaultFiscalParameters();
    fiscalParameters.utValueBs = 43;

    const income = createInitialIncomeState('2026-03-17');
    income.mode = 'itemized';
    income.entries = [
      {
        ...createIncomeEntryDraft({ id: 'hist', date: '2026-03-13', currency: 'USD' }),
        description: 'Historical USD entry',
        amountDraft: '1500',
      },
      {
        ...createIncomeEntryDraft({ id: 'future', date: '2026-03-28', currency: 'USD' }),
        description: 'Future-dated USD entry using latest-fallback',
        amountDraft: '500',
      },
      {
        ...createIncomeEntryDraft({ id: 'bs-entry', date: '2026-03-17', currency: 'Bs' }),
        description: 'Direct Bs entry',
        amountDraft: '25000',
      },
    ];

    const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
    deductions.education.currency = 'USD';
    deductions.education.date = '2026-03-28'; // latest-fallback -> 66.00 at save time
    deductions.education.amountDraft = '400';
    deductions.medicalServices.currency = 'USD';
    deductions.medicalServices.date = '2026-03-14'; // prior-business-day -> 64.50
    deductions.medicalServices.amountDraft = '300';

    const adjustments = createInitialTaxAdjustmentsDraft();
    adjustments.dependentCountDraft = '1';
    adjustments.lastValidDependentCount = 1;
    adjustments.withholdings.currency = 'USD';
    adjustments.withholdings.amountDraft = '50'; // uses global reference rate (66.00)

    const original = evaluateFullScenario(
      fiscalParameters,
      income,
      deductions,
      adjustments,
      BASE_BCV_SERIES,
    );

    const snapshot = buildSimulationSnapshot({
      fiscalParameters,
      income,
      incomeSummary: original.incomeSummary,
      deductions,
      resolvedDeductions: original.resolvedDeductions,
      adjustments,
    });

    expect(snapshot.bcvRates.fallbackFieldRates).toEqual({
      'entry:future': 66,
      'deduction:education': 66,
    });

    // Case 1: Reload completely offline (liveBcvSeries = null)
    const preparedOffline = prepareLoadedSimulation(snapshot, null);
    const offlineSeries = mergeBcvSeriesWithSnapshot(null, preparedOffline.snapshotBcvPoints);
    const evaluatedOffline = evaluateFullScenario(
      preparedOffline.fiscalParameters,
      preparedOffline.income,
      preparedOffline.deductions,
      preparedOffline.adjustments,
      offlineSeries,
    );

    expect(evaluatedOffline.incomeSummary.totalIncomeBs).toBe(original.incomeSummary.totalIncomeBs);
    expect(evaluatedOffline.comparison.activeResult.taxPayableBs).toBe(
      original.comparison.activeResult.taxPayableBs,
    );
    expect(evaluatedOffline.comparison.activeResult.taxCreditBs).toBe(
      original.comparison.activeResult.taxCreditBs,
    );
    expect(evaluatedOffline.comparison.activeResult.effectiveRatePercent).toBe(
      original.comparison.activeResult.effectiveRatePercent,
    );
    expect(evaluatedOffline.comparison.activeResult.taxPayableUsd).toBe(
      original.comparison.activeResult.taxPayableUsd,
    );
    // Offline: latest of synthetic series matches saved referenceRateBs (66), so no unnecessary manual pin
    expect(preparedOffline.income.globalReferenceRate.isManualOverride).toBe(false);

    // Case 2: Reload days later when BCV publishes a higher rate (75.00 Bs/USD)
    const preparedShifted = prepareLoadedSimulation(snapshot, NEWER_BCV_SERIES);
    const shiftedSeries = mergeBcvSeriesWithSnapshot(
      NEWER_BCV_SERIES,
      preparedShifted.snapshotBcvPoints,
    );
    const evaluatedShifted = evaluateFullScenario(
      preparedShifted.fiscalParameters,
      preparedShifted.income,
      preparedShifted.deductions,
      preparedShifted.adjustments,
      shiftedSeries,
    );

    expect(evaluatedShifted.incomeSummary.totalIncomeBs).toBe(original.incomeSummary.totalIncomeBs);
    expect(evaluatedShifted.comparison.activeResult.taxPayableBs).toBe(
      original.comparison.activeResult.taxPayableBs,
    );
    expect(evaluatedShifted.comparison.activeResult.taxCreditBs).toBe(
      original.comparison.activeResult.taxCreditBs,
    );
    expect(evaluatedShifted.comparison.activeResult.effectiveRatePercent).toBe(
      original.comparison.activeResult.effectiveRatePercent,
    );
    expect(evaluatedShifted.comparison.activeResult.taxPayableUsd).toBe(
      original.comparison.activeResult.taxPayableUsd,
    );

    // Historical business-day entry remains automatic (not pinned manual), while shifted latest-fallback fields ARE pinned
    expect(preparedShifted.income.entries.find((e) => e.id === 'hist')?.isManualRate).toBe(false);
    expect(preparedShifted.income.entries.find((e) => e.id === 'future')?.isManualRate).toBe(true);
    expect(preparedShifted.deductions.medicalServices.isManualRate).toBe(false);
    expect(preparedShifted.deductions.education.isManualRate).toBe(true);
    expect(preparedShifted.income.globalReferenceRate.isManualOverride).toBe(true);
  });

  it('accurately detects blank defaults vs entered simulation data in hasSimulationData', () => {
    const fiscalParameters = createDefaultFiscalParameters();
    const income = createInitialIncomeState('2026-03-17');
    const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
    const adjustments = createInitialTaxAdjustmentsDraft();

    const evaluated = evaluateFullScenario(
      fiscalParameters,
      income,
      deductions,
      adjustments,
      BASE_BCV_SERIES,
    );

    const blankSnapshot = buildSimulationSnapshot({
      fiscalParameters,
      income,
      incomeSummary: evaluated.incomeSummary,
      deductions,
      resolvedDeductions: evaluated.resolvedDeductions,
      adjustments,
    });
    expect(hasSimulationData(blankSnapshot)).toBe(false);

    // Lump-sum income entered
    const withIncome = {
      ...blankSnapshot,
      income: {
        ...blankSnapshot.income,
        lumpSum: { ...blankSnapshot.income.lumpSum, amountDraft: '10000' },
      },
    };
    expect(hasSimulationData(withIncome)).toBe(true);

    // Custom fiscal parameter
    const withCustomUt = {
      ...blankSnapshot,
      fiscalParameters: { ...blankSnapshot.fiscalParameters, utValueBs: 50 },
    };
    expect(hasSimulationData(withCustomUt)).toBe(true);

    // Dependent count changed
    const withDependent = {
      ...blankSnapshot,
      adjustments: {
        ...blankSnapshot.adjustments,
        dependentCountDraft: '1',
        lastValidDependentCount: 1,
      },
    };
    expect(hasSimulationData(withDependent)).toBe(true);

    // Regime selection changed
    const withRegime = {
      ...blankSnapshot,
      deductions: {
        ...blankSnapshot.deductions,
        regimeSelection: 'single' as const,
      },
    };
    expect(hasSimulationData(withRegime)).toBe(true);
  });

  it('merges snapshot BCV points into live series preserving ascending order and live precedence', () => {
    const mergedOffline = mergeBcvSeriesWithSnapshot(null, [
      { date: '2026-03-17', rateBs: 66 },
      { date: '2026-03-13', rateBs: 64.5 },
    ]);
    expect(mergedOffline?.points).toEqual([
      { date: '2026-03-13', rateBs: 64.5 },
      { date: '2026-03-17', rateBs: 66 },
    ]);

    const mergedLive = mergeBcvSeriesWithSnapshot(BASE_BCV_SERIES, [
      { date: '2026-02-10', rateBs: 58.2 },
      { date: '2026-03-17', rateBs: 65.0 }, // live value 66.0 wins
    ]);
    expect(mergedLive?.points).toEqual([
      { date: '2026-02-10', rateBs: 58.2 },
      { date: '2026-03-13', rateBs: 64.5 },
      { date: '2026-03-17', rateBs: 66.0 },
    ]);
  });

  it('validates snapshots and parses draft/history envelopes including corruption, unsupported versions, and partial recovery', () => {
    const fiscalParameters = createDefaultFiscalParameters();
    const income = createInitialIncomeState('2026-03-17');
    const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
    const adjustments = createInitialTaxAdjustmentsDraft();
    const evaluated = evaluateFullScenario(
      fiscalParameters,
      income,
      deductions,
      adjustments,
      BASE_BCV_SERIES,
    );

    const snapshot = buildSimulationSnapshot({
      fiscalParameters,
      income,
      incomeSummary: evaluated.incomeSummary,
      deductions,
      resolvedDeductions: evaluated.resolvedDeductions,
      adjustments,
    });
    const summary = buildSavedSimulationSummary(
      evaluated.comparison.activeResult,
      evaluated.incomeSummary,
    );

    expect(validateSimulationSnapshot(snapshot)).not.toBeNull();
    expect(migrateSimulationSnapshot({ ...snapshot, schemaVersion: 99 })).toBeNull();

    // Valid draft envelope round-trip
    const draftEnvelope: DraftStorageEnvelope = {
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      updatedAt: '2026-03-17T15:00:00.000Z',
      activeSimulationId: 'sim-1',
      activeSimulationName: 'Escenario base',
      snapshot,
    };
    const parsedDraft = parseDraftStorageEnvelope(JSON.stringify(draftEnvelope));
    expect(parsedDraft.status).toBe('ok');
    expect(parsedDraft.data?.activeSimulationName).toBe('Escenario base');

    // Corrupted JSON & unsupported draft schema version
    expect(parseDraftStorageEnvelope('{broken json')).toEqual({
      status: 'corrupted',
      data: null,
    });
    expect(
      parseDraftStorageEnvelope(JSON.stringify({ ...draftEnvelope, schemaVersion: 42 })),
    ).toEqual({
      status: 'unsupported-version',
      data: null,
    });

    // Duplicate entry IDs in income are rejected
    const badSnapshot = {
      ...snapshot,
      income: {
        ...snapshot.income,
        mode: 'itemized',
        entries: [
          createIncomeEntryDraft({ id: 'dup', date: '2026-03-17' }),
          createIncomeEntryDraft({ id: 'dup', date: '2026-03-17' }),
        ],
      },
    };
    expect(validateSimulationSnapshot(badSnapshot)).toBeNull();

    // Partial history recovery: 1 valid item + 1 corrupted item
    const validItem: SavedSimulation = {
      id: 'sim-valid',
      name: 'Escenario válido',
      createdAt: '2026-03-17T15:00:00.000Z',
      updatedAt: '2026-03-17T15:00:00.000Z',
      snapshot,
      summary,
    };
    const mixedHistory = {
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      items: [validItem, { id: '', name: 'Corrupto', snapshot: null, summary: null }],
    };
    const parsedPartial = parseHistoryStorageEnvelope(JSON.stringify(mixedHistory));
    expect(parsedPartial.status).toBe('partial');
    expect(parsedPartial.skippedCount).toBe(1);
    expect(parsedPartial.data?.items).toHaveLength(1);
    expect(parsedPartial.data?.items[0]?.id).toBe('sim-valid');

    // All items corrupted -> corrupted
    const allBadHistory = {
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      items: [{ id: 'bad', name: 'Bad' }],
    };
    expect(parseHistoryStorageEnvelope(JSON.stringify(allBadHistory))).toEqual({
      status: 'corrupted',
      data: null,
    });

    // Empty valid history -> ok
    const emptyHistory: HistoryStorageEnvelope = {
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      items: [],
    };
    expect(parseHistoryStorageEnvelope(JSON.stringify(emptyHistory))).toEqual({
      status: 'ok',
      data: emptyHistory,
    });

    // Future history schema version -> unsupported-version
    expect(parseHistoryStorageEnvelope(JSON.stringify({ schemaVersion: 2, items: [] }))).toEqual({
      status: 'unsupported-version',
      data: null,
    });
  });

  it('formats default simulation names, timestamps, sanitized names, and unique duplicate labels', () => {
    // 2026-12-01T18:30:00.000Z is 14:30 in America/Caracas (UTC-4)
    const fixedDate = new Date('2026-12-01T18:30:00.000Z');
    expect(formatDefaultSimulationName(2025, fixedDate)).toBe(
      'Simulación ISLR 2025 · 01/12/2026 14:30',
    );
    expect(formatSavedTimestampEsVe('2026-12-01T18:30:00.000Z')).toBe('01/12/2026 · 14:30');
    expect(formatSavedTimestampEsVe('not-a-date')).toBe('not-a-date');

    expect(sanitizeSimulationName('   Escenario   A  ', 'Fallback')).toBe('Escenario A');
    expect(sanitizeSimulationName('   ', 'Fallback')).toBe('Fallback');
    expect(sanitizeSimulationName('A'.repeat(200), 'Fallback')).toHaveLength(
      MAX_SIMULATION_NAME_LENGTH,
    );

    expect(createDuplicateSimulationName('Escenario base', ['Escenario base'])).toBe(
      'Escenario base (copia)',
    );
    expect(
      createDuplicateSimulationName('Escenario base', ['Escenario base', 'Escenario base (copia)']),
    ).toBe('Escenario base (copia 2)');
    expect(
      createDuplicateSimulationName('Escenario base (copia)', [
        'Escenario base',
        'Escenario base (copia)',
      ]),
    ).toBe('Escenario base (copia 2)');

    const longDuplicate = createDuplicateSimulationName('X'.repeat(MAX_SIMULATION_NAME_LENGTH), [
      'X'.repeat(MAX_SIMULATION_NAME_LENGTH),
    ]);
    expect(longDuplicate.length).toBeLessThanOrEqual(MAX_SIMULATION_NAME_LENGTH);
    expect(longDuplicate.endsWith(' (copia)')).toBe(true);
  });
});
