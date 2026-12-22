import { describe, expect, it } from 'vitest';
import {
  type BcvRatePoint,
  getCaracasTodayIsoDate,
  getLatestBcvRate,
  isValidIsoDate,
  lookupBcvRateForDate,
  mergeBcvRatePoints,
  normalizeBcvRatePoints,
} from './bcv-rates.js';

const SAMPLE_POINTS: readonly BcvRatePoint[] = Object.freeze([
  Object.freeze({ date: '2026-01-02', currency: 'USD', rateBs: 52.1 }),
  Object.freeze({ date: '2026-01-05', currency: 'USD', rateBs: 52.5 }),
  Object.freeze({ date: '2026-01-08', currency: 'USD', rateBs: 53.0 }),
  Object.freeze({ date: '2026-01-09', currency: 'USD', rateBs: 53.25 }),
  Object.freeze({ date: '2026-01-02', currency: 'EUR', rateBs: 60.5 }),
  Object.freeze({ date: '2026-01-09', currency: 'EUR', rateBs: 61.75 }),
]);

describe('bcv-rates', () => {
  describe('isValidIsoDate and getCaracasTodayIsoDate', () => {
    it('accepts valid Gregorian dates within [1995, 2100] including leap days', () => {
      expect(isValidIsoDate('1995-01-01')).toBe(true);
      expect(isValidIsoDate('2024-02-29')).toBe(true);
      expect(isValidIsoDate('2026-03-06')).toBe(true);
      expect(isValidIsoDate('2100-12-31')).toBe(true);
    });

    it('rejects non-existent calendar dates, out-of-range years, and malformed strings', () => {
      expect(isValidIsoDate('2025-02-29')).toBe(false);
      expect(isValidIsoDate('2026-04-31')).toBe(false);
      expect(isValidIsoDate('1994-12-31')).toBe(false);
      expect(isValidIsoDate('2101-01-01')).toBe(false);
      expect(isValidIsoDate('2026-3-6')).toBe(false);
      expect(isValidIsoDate('06/03/2026')).toBe(false);
      expect(isValidIsoDate('')).toBe(false);
    });

    it('resolves Caracas calendar day (UTC-4) regardless of UTC rollover', () => {
      // 2026-03-07 02:30 UTC is 2026-03-06 22:30 in America/Caracas
      expect(getCaracasTodayIsoDate(new Date('2026-03-07T02:30:00.000Z'))).toBe('2026-03-06');
      // 2026-03-07 04:30 UTC is 2026-03-07 00:30 in America/Caracas
      expect(getCaracasTodayIsoDate(new Date('2026-03-07T04:30:00.000Z'))).toBe('2026-03-07');
    });
  });

  describe('normalizeBcvRatePoints and mergeBcvRatePoints', () => {
    it('validates currency/date/rate, rounds to 4 decimals, deduplicates by currency+date, and sorts', () => {
      const normalized = normalizeBcvRatePoints([
        { date: '2026-03-06', currency: 'USD', rateBs: 65.12346 },
        { date: '2026-01-15', currency: 'USD', rateBs: 55.25 },
        { date: '2026-01-15', currency: 'USD', rateBs: 55.5 }, // duplicate overwrites
        { date: '2026-01-15', currency: 'EUR', rateBs: 61.0 }, // same date, other currency
        { date: 'invalid-date', currency: 'USD', rateBs: 60 },
        { date: '2026-02-01', currency: 'USD', rateBs: -10 },
        { date: '2026-02-02', currency: 'USD', rateBs: 0 },
        { date: '2026-02-03', currency: 'USD', rateBs: Number.NaN },
        { date: '2026-02-04', currency: 'GBP' as never, rateBs: 70 },
      ]);

      expect(normalized).toEqual([
        { date: '2026-01-15', currency: 'EUR', rateBs: 61 },
        { date: '2026-01-15', currency: 'USD', rateBs: 55.5 },
        { date: '2026-03-06', currency: 'USD', rateBs: 65.1235 },
      ]);
      expect(normalizeBcvRatePoints(null)).toEqual([]);
      expect(normalizeBcvRatePoints([])).toEqual([]);
    });

    it('merges primary and supplemental lists with primary taking precedence per currency+date', () => {
      const merged = mergeBcvRatePoints(
        [
          { date: '2026-01-05', currency: 'USD', rateBs: 52.99 },
          { date: '2026-01-10', currency: 'USD', rateBs: 54.0 },
          { date: '2026-01-05', currency: 'EUR', rateBs: 58.0 },
        ],
        [
          { date: '2026-01-02', currency: 'USD', rateBs: 52.1 },
          { date: '2026-01-05', currency: 'USD', rateBs: 52.5 }, // overridden by primary
          { date: '2026-01-05', currency: 'EUR', rateBs: 57.0 }, // overridden by primary
        ],
      );

      expect(merged).toEqual([
        { date: '2026-01-02', currency: 'USD', rateBs: 52.1 },
        { date: '2026-01-05', currency: 'EUR', rateBs: 58 },
        { date: '2026-01-05', currency: 'USD', rateBs: 52.99 },
        { date: '2026-01-10', currency: 'USD', rateBs: 54 },
      ]);
    });
  });

  describe('lookupBcvRateForDate and getLatestBcvRate', () => {
    it('resolves exact business days for the requested currency', () => {
      expect(lookupBcvRateForDate(SAMPLE_POINTS, '2026-01-05', 'USD')).toEqual({
        status: 'exact',
        requestedDate: '2026-01-05',
        effectiveDate: '2026-01-05',
        rateBs: 52.5,
      });
      expect(lookupBcvRateForDate(SAMPLE_POINTS, '2026-01-02', 'EUR')).toEqual({
        status: 'exact',
        requestedDate: '2026-01-02',
        effectiveDate: '2026-01-02',
        rateBs: 60.5,
      });
    });

    it('defaults lookups to USD for backward-compatible call semantics', () => {
      expect(lookupBcvRateForDate(SAMPLE_POINTS, '2026-01-05')).toEqual({
        status: 'exact',
        requestedDate: '2026-01-05',
        effectiveDate: '2026-01-05',
        rateBs: 52.5,
      });
    });

    it('carries forward the prior business day rate on weekends and banking holidays', () => {
      expect(lookupBcvRateForDate(SAMPLE_POINTS, '2026-01-04')).toEqual({
        status: 'prior-business-day',
        requestedDate: '2026-01-04',
        effectiveDate: '2026-01-02',
        rateBs: 52.1,
      });

      expect(lookupBcvRateForDate(SAMPLE_POINTS, '2026-01-06')).toEqual({
        status: 'prior-business-day',
        requestedDate: '2026-01-06',
        effectiveDate: '2026-01-05',
        rateBs: 52.5,
      });
    });

    it('falls back to the latest published rate for dates beyond the series tail', () => {
      expect(lookupBcvRateForDate(SAMPLE_POINTS, '2026-02-15', 'USD')).toEqual({
        status: 'latest-fallback',
        requestedDate: '2026-02-15',
        effectiveDate: '2026-01-09',
        rateBs: 53.25,
      });
      expect(lookupBcvRateForDate(SAMPLE_POINTS, '2026-02-15', 'EUR')).toEqual({
        status: 'latest-fallback',
        requestedDate: '2026-02-15',
        effectiveDate: '2026-01-09',
        rateBs: 61.75,
      });
    });

    it('reports before-history for dates earlier than the earliest recorded rate', () => {
      expect(lookupBcvRateForDate(SAMPLE_POINTS, '2025-12-31')).toEqual({
        status: 'before-history',
        requestedDate: '2025-12-31',
        effectiveDate: null,
        rateBs: null,
      });
    });

    it('reports unavailable for null/empty series, missing currency, or invalid dates', () => {
      expect(lookupBcvRateForDate(null, '2026-01-05').status).toBe('unavailable');
      expect(lookupBcvRateForDate([], '2026-01-05').status).toBe('unavailable');
      expect(lookupBcvRateForDate(SAMPLE_POINTS, 'not-a-date').status).toBe('unavailable');
      expect(
        lookupBcvRateForDate(
          [{ date: '2026-01-05', currency: 'USD', rateBs: 52.5 }],
          '2026-01-05',
          'EUR',
        ).status,
      ).toBe('unavailable');
    });

    it('returns the latest point per currency from getLatestBcvRate', () => {
      expect(getLatestBcvRate(SAMPLE_POINTS, 'USD')).toEqual({
        date: '2026-01-09',
        currency: 'USD',
        rateBs: 53.25,
      });
      expect(getLatestBcvRate(SAMPLE_POINTS, 'EUR')).toEqual({
        date: '2026-01-09',
        currency: 'EUR',
        rateBs: 61.75,
      });
      expect(getLatestBcvRate(SAMPLE_POINTS)).toEqual({
        date: '2026-01-09',
        currency: 'USD',
        rateBs: 53.25,
      });
      expect(getLatestBcvRate([])).toBeNull();
      expect(getLatestBcvRate(null)).toBeNull();
    });
  });
});
