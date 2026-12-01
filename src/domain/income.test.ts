import { describe, expect, it } from 'vitest';
import type { BcvRateSeries } from './bcv-rates';
import { OFFICIAL_FISCAL_PARAMETERS } from './fiscal-parameters';
import {
  consolidateIncome,
  createIncomeEntryDraft,
  createInitialIncomeState,
  resolveGlobalReferenceRate,
  resolveIncomeEntry,
} from './income';

const SAMPLE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-17T12:00:00.000Z',
  points: [
    { date: '2026-03-12', rateBs: 64.1 },
    { date: '2026-03-13', rateBs: 64.5 }, // Friday
    { date: '2026-03-17', rateBs: 65.0 }, // Tuesday
  ],
};

describe('income domain model', () => {
  it('AC1: resolves exact official BCV rate for a USD business-day entry and computes Bs and UT', () => {
    const entry = {
      ...createIncomeEntryDraft({ id: 'e1', date: '2026-03-13', currency: 'USD' }),
      amountDraft: '1000',
    };

    const resolved = resolveIncomeEntry(entry, {
      bcvSeries: SAMPLE_BCV_SERIES,
      utValueBs: 43,
      globalReferenceRateBs: 65,
      globalReferenceRateDate: '2026-03-17',
    });

    expect(resolved.isValid).toBe(true);
    expect(resolved.rateSource).toBe('bcv-official');
    expect(resolved.effectiveRateBs).toBe(64.5);
    expect(resolved.rateEffectiveDate).toBe('2026-03-13');
    expect(resolved.amountBs).toBe(64_500);
    expect(resolved.amountUt).toBe(1500);
  });

  it('AC2: applies manual exchange rate override immediately while preserving suggested BCV rate for revert', () => {
    const entry = {
      ...createIncomeEntryDraft({ id: 'e2', date: '2026-03-13', currency: 'USD' }),
      amountDraft: '100',
      rateDraft: '70,25',
      isManualRate: true,
      lastValidManualRateBs: 70.25,
    };

    const resolved = resolveIncomeEntry(entry, {
      bcvSeries: SAMPLE_BCV_SERIES,
      utValueBs: 43,
      globalReferenceRateBs: 65,
      globalReferenceRateDate: '2026-03-17',
    });

    expect(resolved.isValid).toBe(true);
    expect(resolved.rateSource).toBe('manual');
    expect(resolved.effectiveRateBs).toBe(70.25);
    expect(resolved.amountBs).toBe(7025);
    expect(resolved.suggestedBcvRateBs).toBe(64.5);
    expect(resolved.suggestedBcvEffectiveDate).toBe('2026-03-13');
  });

  it('AC3: preserves direct Bs entries exactly without conversion rounding distortion', () => {
    const entry = {
      ...createIncomeEntryDraft({ id: 'e3', date: '2026-03-13', currency: 'Bs' }),
      amountDraft: '12.345,67',
    };

    const resolved = resolveIncomeEntry(entry, {
      bcvSeries: SAMPLE_BCV_SERIES,
      utValueBs: 43,
      globalReferenceRateBs: 65,
      globalReferenceRateDate: '2026-03-17',
    });

    expect(resolved.isValid).toBe(true);
    expect(resolved.rateSource).toBe('not-applicable');
    expect(resolved.effectiveRateBs).toBeNull();
    expect(resolved.amountBs).toBe(12_345.67);
    expect(resolved.originalAmount).toBe(12_345.67);
    expect(resolved.amountUt).toBe(287.1086);
  });

  it('AC4: handles weekend prior-business-day, future latest-fallback, offline reference-fallback, and missing rate', () => {
    // Saturday -> Friday 2026-03-13
    const weekend = resolveIncomeEntry(
      {
        ...createIncomeEntryDraft({ id: 'w', date: '2026-03-14', currency: 'USD' }),
        amountDraft: '200',
      },
      {
        bcvSeries: SAMPLE_BCV_SERIES,
        utValueBs: 43,
        globalReferenceRateBs: 65,
        globalReferenceRateDate: '2026-03-17',
      },
    );
    expect(weekend.rateSource).toBe('bcv-prior-business-day');
    expect(weekend.rateEffectiveDate).toBe('2026-03-13');
    expect(weekend.effectiveRateBs).toBe(64.5);
    expect(weekend.amountBs).toBe(12_900);

    // Future date -> latest available
    const future = resolveIncomeEntry(
      {
        ...createIncomeEntryDraft({ id: 'f', date: '2026-06-01', currency: 'USD' }),
        amountDraft: '100',
      },
      {
        bcvSeries: SAMPLE_BCV_SERIES,
        utValueBs: 43,
        globalReferenceRateBs: 65,
        globalReferenceRateDate: '2026-03-17',
      },
    );
    expect(future.rateSource).toBe('bcv-latest-fallback');
    expect(future.rateEffectiveDate).toBe('2026-03-17');
    expect(future.effectiveRateBs).toBe(65);
    expect(future.amountBs).toBe(6500);

    // Offline with manual global reference rate -> reference-fallback
    const offlineFallback = resolveIncomeEntry(
      {
        ...createIncomeEntryDraft({ id: 'o1', date: '2026-03-13', currency: 'USD' }),
        amountDraft: '100',
      },
      {
        bcvSeries: null,
        utValueBs: 43,
        globalReferenceRateBs: 68,
        globalReferenceRateDate: null,
      },
    );
    expect(offlineFallback.isValid).toBe(true);
    expect(offlineFallback.rateSource).toBe('reference-fallback');
    expect(offlineFallback.effectiveRateBs).toBe(68);
    expect(offlineFallback.amountBs).toBe(6800);

    // Offline with no global reference rate -> missing with clear non-blocking error
    const offlineMissing = resolveIncomeEntry(
      {
        ...createIncomeEntryDraft({ id: 'o2', date: '2026-03-13', currency: 'USD' }),
        amountDraft: '100',
      },
      {
        bcvSeries: null,
        utValueBs: 43,
        globalReferenceRateBs: null,
        globalReferenceRateDate: null,
      },
    );
    expect(offlineMissing.isValid).toBe(false);
    expect(offlineMissing.rateSource).toBe('missing');
    expect(offlineMissing.amountBs).toBe(0);
    expect(offlineMissing.errors.rate).toMatch(/Sin tasa BCV disponible/i);
  });

  it('AC5: consolidates mixed Bs and USD entries and only sums the active mode without double-counting', () => {
    const state = createInitialIncomeState('2026-03-17');
    state.lumpSum.amountDraft = '999999'; // Must not be summed while in itemized mode
    state.mode = 'itemized';
    state.entries = [
      {
        ...createIncomeEntryDraft({ id: '1', date: '2026-03-13', currency: 'Bs' }),
        amountDraft: '10.000,50',
      },
      {
        ...createIncomeEntryDraft({ id: '2', date: '2026-03-13', currency: 'USD' }),
        amountDraft: '500',
      },
      {
        ...createIncomeEntryDraft({ id: '3', date: '2026-03-17', currency: 'USD' }),
        amountDraft: '200',
      },
    ];

    const summary = consolidateIncome(state, SAMPLE_BCV_SERIES, OFFICIAL_FISCAL_PARAMETERS);

    // Bs entry: 10,000.50
    // USD #1: 500 * 64.5 = 32,250.00
    // USD #2: 200 * 65.0 = 13,000.00
    // Total Bs: 55,250.50
    expect(summary.totalDirectBsEntriesBs).toBe(10_000.5);
    expect(summary.totalConvertedUsdEntriesBs).toBe(45_250);
    expect(summary.totalOriginalUsdAmount).toBe(700);
    expect(summary.totalIncomeBs).toBe(55_250.5);
    expect(summary.totalIncomeUt).toBe(1284.8953);
    // Reference USD at global latest rate 65.0: 55250.50 / 65 = 850.01
    expect(summary.referenceTotalUsd).toBe(850.01);
    expect(summary.validEntryCount).toBe(3);
    expect(summary.invalidEntryCount).toBe(0);
    expect(summary.hasErrors).toBe(false);
  });

  it('reports inline validation errors for negative, empty, non-numeric, invalid rate, and bad dates without NaN/Infinity', () => {
    const state = createInitialIncomeState('2026-03-17');
    state.mode = 'itemized';
    state.globalReferenceRate = {
      rateDraft: '0',
      isManualOverride: true,
      lastValidRateBs: 65,
    };
    state.entries = [
      {
        ...createIncomeEntryDraft({ id: 'bad-empty', date: '2026-03-13', currency: 'Bs' }),
        amountDraft: '',
      },
      {
        ...createIncomeEntryDraft({ id: 'bad-neg', date: '2026-03-13', currency: 'Bs' }),
        amountDraft: '-500',
      },
      {
        ...createIncomeEntryDraft({ id: 'bad-text', date: '2026-02-30', currency: 'USD' }),
        amountDraft: 'abc',
        rateDraft: '-10',
        isManualRate: true,
        lastValidManualRateBs: null,
      },
    ];

    const summary = consolidateIncome(state, SAMPLE_BCV_SERIES, OFFICIAL_FISCAL_PARAMETERS);

    expect(summary.hasErrors).toBe(true);
    expect(summary.globalReferenceRateError).toMatch(/mayor a 0/i);
    expect(summary.globalReferenceRateBs).toBe(65);

    expect(summary.activeEntries[0]?.errors.amount).toMatch(/Ingresa un monto/i);
    expect(summary.activeEntries[1]?.errors.amount).toMatch(/negativo/i);
    expect(summary.activeEntries[2]?.errors.date).toMatch(/fecha válida/i);
    expect(summary.activeEntries[2]?.errors.amount).toMatch(/numérico válido/i);
    expect(summary.activeEntries[2]?.errors.rate).toMatch(/mayor a 0/i);

    expect(Number.isFinite(summary.totalIncomeBs)).toBe(true);
    expect(Number.isFinite(summary.totalIncomeUt)).toBe(true);
    expect(summary.totalIncomeBs).toBe(0);
  });

  it('resolves global reference rate across automatic BCV, manual override, and invalid fallback states', () => {
    const auto = resolveGlobalReferenceRate(
      { rateDraft: '', isManualOverride: false, lastValidRateBs: null },
      SAMPLE_BCV_SERIES,
    );
    expect(auto.rateBs).toBe(65);
    expect(auto.source).toBe('bcv-official');
    expect(auto.effectiveDate).toBe('2026-03-17');

    const manual = resolveGlobalReferenceRate(
      { rateDraft: '72,5', isManualOverride: true, lastValidRateBs: 72.5 },
      SAMPLE_BCV_SERIES,
    );
    expect(manual.rateBs).toBe(72.5);
    expect(manual.source).toBe('manual');
    expect(manual.error).toBeUndefined();

    const invalidManualWithBcv = resolveGlobalReferenceRate(
      { rateDraft: 'abc', isManualOverride: true, lastValidRateBs: null },
      SAMPLE_BCV_SERIES,
    );
    expect(invalidManualWithBcv.error).toMatch(/mayor a 0/i);
    expect(invalidManualWithBcv.rateBs).toBe(65);
  });
});
