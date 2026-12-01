import { describe, expect, it } from 'vitest';
import {
  type BcvRateSeries,
  formatDateEsVe,
  getCaracasTodayIsoDate,
  getLatestBcvRate,
  isValidIsoDate,
  lookupBcvRateForDate,
  normalizeBcvTodayPayload,
  normalizeDolarApiPayload,
} from './bcv-rates';

const SAMPLE_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-16T15:00:00.000Z',
  points: [
    { date: '2026-03-12', rateBs: 64.1234 },
    { date: '2026-03-13', rateBs: 64.5678 }, // Friday
    // 2026-03-14 (Saturday) and 2026-03-15 (Sunday) omitted; 2026-03-16 (holiday) omitted
    { date: '2026-03-17', rateBs: 65.0012 }, // Tuesday
  ],
};

describe('bcv-rates domain helpers', () => {
  describe('isValidIsoDate and formatDateEsVe', () => {
    it('accepts valid Gregorian dates within [1995, 2100] including leap days', () => {
      expect(isValidIsoDate('2024-02-29')).toBe(true);
      expect(isValidIsoDate('1995-01-01')).toBe(true);
      expect(isValidIsoDate('2100-12-31')).toBe(true);
      expect(isValidIsoDate('2026-03-13')).toBe(true);
    });

    it('rejects non-existent calendar dates, out-of-range years, and malformed strings', () => {
      for (const invalid of [
        '',
        '2026-02-30',
        '2025-02-29',
        '2026-13-01',
        '2026-00-10',
        '1990-01-01',
        '2105-01-01',
        '13/03/2026',
        '2026-3-5',
        'invalid',
      ]) {
        expect(isValidIsoDate(invalid), `Expected "${invalid}" to be invalid`).toBe(false);
      }
    });

    it('formats valid ISO dates to DD/MM/YYYY and returns invalid strings unchanged', () => {
      expect(formatDateEsVe('2026-03-13')).toBe('13/03/2026');
      expect(formatDateEsVe('2025-06-02')).toBe('02/06/2025');
      expect(formatDateEsVe('not-a-date')).toBe('not-a-date');
    });

    it('resolves Caracas calendar day regardless of UTC offset', () => {
      // 2026-03-14T02:30:00Z is 2026-03-13 22:30 in America/Caracas (UTC-4)
      expect(getCaracasTodayIsoDate(new Date('2026-03-14T02:30:00.000Z'))).toBe('2026-03-13');
      // 2026-03-14T04:30:00Z is 2026-03-14 00:30 in America/Caracas (UTC-4)
      expect(getCaracasTodayIsoDate(new Date('2026-03-14T04:30:00.000Z'))).toBe('2026-03-14');
    });
  });

  describe('payload normalizers', () => {
    it('normalizes bcv.today payloads using effective_date, deduplicating carry-forwards, and sorting ascending', () => {
      const normalized = normalizeBcvTodayPayload([
        { date: '2026-03-15', effective_date: '2026-03-13', USD: 64.56784 },
        { date: '2026-03-14', effective_date: '2026-03-13', USD: 64.56784 },
        { date: '2026-03-12', USD: 64.1234 },
        { date: '2026-03-17', effective_date: '2026-03-17', USD: 65.0012 },
        // Invalid entries to skip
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

  describe('lookupBcvRateForDate and getLatestBcvRate', () => {
    it('resolves exact business days', () => {
      expect(lookupBcvRateForDate(SAMPLE_SERIES, '2026-03-13')).toEqual({
        status: 'exact',
        requestedDate: '2026-03-13',
        effectiveDate: '2026-03-13',
        rateBs: 64.5678,
      });
    });

    it('carries forward the prior business day rate on weekends and banking holidays', () => {
      expect(lookupBcvRateForDate(SAMPLE_SERIES, '2026-03-14')).toEqual({
        status: 'prior-business-day',
        requestedDate: '2026-03-14',
        effectiveDate: '2026-03-13',
        rateBs: 64.5678,
      });

      expect(lookupBcvRateForDate(SAMPLE_SERIES, '2026-03-16')).toEqual({
        status: 'prior-business-day',
        requestedDate: '2026-03-16',
        effectiveDate: '2026-03-13',
        rateBs: 64.5678,
      });
    });

    it('falls back to the latest published rate for future dates beyond the series tail', () => {
      expect(lookupBcvRateForDate(SAMPLE_SERIES, '2026-04-01')).toEqual({
        status: 'latest-fallback',
        requestedDate: '2026-04-01',
        effectiveDate: '2026-03-17',
        rateBs: 65.0012,
      });
    });

    it('reports before-history for dates earlier than the earliest recorded rate', () => {
      expect(lookupBcvRateForDate(SAMPLE_SERIES, '2020-01-15')).toEqual({
        status: 'before-history',
        requestedDate: '2020-01-15',
        effectiveDate: null,
        rateBs: null,
      });
    });

    it('reports unavailable for null/empty series or invalid dates', () => {
      expect(lookupBcvRateForDate(null, '2026-03-13').status).toBe('unavailable');
      expect(lookupBcvRateForDate({ ...SAMPLE_SERIES, points: [] }, '2026-03-13').status).toBe(
        'unavailable',
      );
      expect(lookupBcvRateForDate(SAMPLE_SERIES, '2026-02-30').status).toBe('unavailable');
    });

    it('returns the latest point from getLatestBcvRate', () => {
      expect(getLatestBcvRate(SAMPLE_SERIES)).toEqual({
        date: '2026-03-17',
        rateBs: 65.0012,
      });
      expect(getLatestBcvRate(null)).toBeNull();
      expect(getLatestBcvRate({ ...SAMPLE_SERIES, points: [] })).toBeNull();
    });
  });
});
