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
  Object.freeze({ date: '2026-01-02', rateBs: 52.1 }),
  Object.freeze({ date: '2026-01-05', rateBs: 52.5 }),
  Object.freeze({ date: '2026-01-08', rateBs: 53.0 }),
  Object.freeze({ date: '2026-01-09', rateBs: 53.25 }),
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
    it('validates, rounds to 4 decimals, deduplicates (last wins), and sorts ascending', () => {
      const normalized = normalizeBcvRatePoints([
        { date: '2026-03-06', rateBs: 65.12346 },
        { date: '2026-01-15', rateBs: 55.25 },
        { date: '2026-01-15', rateBs: 55.5 }, // duplicate overwrites
        { date: 'invalid-date', rateBs: 60 },
        { date: '2026-02-01', rateBs: -10 },
        { date: '2026-02-02', rateBs: 0 },
        { date: '2026-02-03', rateBs: Number.NaN },
      ]);

      expect(normalized).toEqual([
        { date: '2026-01-15', rateBs: 55.5 },
        { date: '2026-03-06', rateBs: 65.1235 },
      ]);
      expect(normalizeBcvRatePoints(null)).toEqual([]);
      expect(normalizeBcvRatePoints([])).toEqual([]);
    });

    it('merges primary and supplemental lists with primary taking precedence on overlaps', () => {
      const merged = mergeBcvRatePoints(
        [
          { date: '2026-01-05', rateBs: 52.99 },
          { date: '2026-01-10', rateBs: 54.0 },
        ],
        [
          { date: '2026-01-02', rateBs: 52.1 },
          { date: '2026-01-05', rateBs: 52.5 }, // overridden by primary
        ],
      );

      expect(merged).toEqual([
        { date: '2026-01-02', rateBs: 52.1 },
        { date: '2026-01-05', rateBs: 52.99 },
        { date: '2026-01-10', rateBs: 54.0 },
      ]);
    });
  });

  describe('lookupBcvRateForDate and getLatestBcvRate', () => {
    it('resolves exact business days', () => {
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
      expect(lookupBcvRateForDate(SAMPLE_POINTS, '2026-02-15')).toEqual({
        status: 'latest-fallback',
        requestedDate: '2026-02-15',
        effectiveDate: '2026-01-09',
        rateBs: 53.25,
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

    it('reports unavailable for null/empty series or invalid dates', () => {
      expect(lookupBcvRateForDate(null, '2026-01-05').status).toBe('unavailable');
      expect(lookupBcvRateForDate([], '2026-01-05').status).toBe('unavailable');
      expect(lookupBcvRateForDate(SAMPLE_POINTS, 'not-a-date').status).toBe('unavailable');
    });

    it('returns the latest point from getLatestBcvRate', () => {
      expect(getLatestBcvRate(SAMPLE_POINTS)).toEqual({ date: '2026-01-09', rateBs: 53.25 });
      expect(getLatestBcvRate([])).toBeNull();
      expect(getLatestBcvRate(null)).toBeNull();
    });
  });
});
