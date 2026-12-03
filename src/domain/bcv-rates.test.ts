import { describe, expect, it } from 'vitest';
import {
  type BcvRateSeries,
  formatDateEsVe,
  getLatestBcvRate,
  lookupBcvRateForDate,
  mergeBcvSeriesPoints,
  normalizeBcvTodayPayload,
  normalizeDolarApiPayload,
} from './bcv-rates';

const SAMPLE_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-16T15:00:00.000Z',
  points: [
    { date: '2026-03-12', rateBs: 64.1234 },
    { date: '2026-03-13', rateBs: 64.5678 },
    { date: '2026-03-17', rateBs: 65.0012 },
  ],
};

describe('bcv-rates app domain adapters', () => {
  it('formats valid ISO dates to Venezuelan DD/MM/YYYY and returns invalid strings unchanged', () => {
    expect(formatDateEsVe('2026-03-13')).toBe('13/03/2026');
    expect(formatDateEsVe('2025-06-02')).toBe('02/06/2025');
    expect(formatDateEsVe('not-a-date')).toBe('not-a-date');
  });

  describe('provider payload normalizers', () => {
    it('normalizes bcv.today payloads using effective_date, deduplicating carry-forwards, and sorting ascending', () => {
      const normalized = normalizeBcvTodayPayload([
        { date: '2026-03-15', effective_date: '2026-03-13', USD: 64.56784 },
        { date: '2026-03-14', effective_date: '2026-03-13', USD: 64.56784 },
        { date: '2026-03-12', USD: 64.1234 },
        { date: '2026-03-17', effective_date: '2026-03-17', USD: 65.0012 },
        { date: '2026-02-30', USD: 66 },
        { date: '2026-03-18', USD: 0 },
        { date: '2026-03-19', USD: -10 },
        { date: '2026-03-20', USD: '65.5' },
        null,
      ]);

      expect(normalized).toEqual([
        { date: '2026-03-12', rateBs: 64.1234 },
        { date: '2026-03-13', rateBs: 64.5678 },
        { date: '2026-03-17', rateBs: 65.0012 },
      ]);
      expect(normalizeBcvTodayPayload({ invalid: true })).toEqual([]);
    });

    it('normalizes ve.dolarapi.com payloads, deduplicating and sorting ascending', () => {
      const normalized = normalizeDolarApiPayload([
        { fecha: '2026-03-17', promedio: 65.00124 },
        { fecha: '2026-03-12', promedio: 64.1234 },
        { fecha: '2026-03-12', promedio: 64.1235 },
        { fecha: '2026-03-13', promedio: 0 },
        { fecha: 'bad-date', promedio: 65 },
        'corrupt',
      ]);

      expect(normalized).toEqual([
        { date: '2026-03-12', rateBs: 64.1235 },
        { date: '2026-03-17', rateBs: 65.0012 },
      ]);
      expect(normalizeDolarApiPayload(null)).toEqual([]);
    });
  });

  describe('BcvRateSeries wrappers around engine lookup & merge', () => {
    it('delegates lookupBcvRateForDate and getLatestBcvRate to engine points', () => {
      expect(lookupBcvRateForDate(SAMPLE_SERIES, '2026-03-14')).toEqual({
        status: 'prior-business-day',
        requestedDate: '2026-03-14',
        effectiveDate: '2026-03-13',
        rateBs: 64.5678,
      });
      expect(getLatestBcvRate(SAMPLE_SERIES)).toEqual({
        date: '2026-03-17',
        rateBs: 65.0012,
      });
      expect(getLatestBcvRate(null)).toBeNull();
    });

    it('preserves series metadata when merging supplemental points', () => {
      const merged = mergeBcvSeriesPoints(SAMPLE_SERIES, [
        { date: '2026-03-10', rateBs: 63.5 },
        { date: '2026-03-13', rateBs: 60.0 }, // live series takes precedence
      ]);

      expect(merged?.provider).toBe('bcv-today');
      expect(merged?.fetchedAt).toBe(SAMPLE_SERIES.fetchedAt);
      expect(merged?.points).toEqual([
        { date: '2026-03-10', rateBs: 63.5 },
        { date: '2026-03-12', rateBs: 64.1234 },
        { date: '2026-03-13', rateBs: 64.5678 },
        { date: '2026-03-17', rateBs: 65.0012 },
      ]);
    });
  });
});
