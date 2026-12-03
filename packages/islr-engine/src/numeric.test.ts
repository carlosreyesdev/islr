import { describe, expect, it } from 'vitest';
import {
  bsToUsd,
  bsToUt,
  normalizeZero,
  positiveRateOrNull,
  roundBs,
  roundRate,
  roundTo,
  roundUsd,
  roundUt,
  safeNonNegative,
  safePositiveOrNull,
  toReferenceUsd,
  usdToBs,
  utToBs,
} from './numeric.js';

describe('numeric', () => {
  describe('normalizeZero and rounding helpers', () => {
    it('normalizes -0 to 0 while leaving non-zero numbers untouched', () => {
      expect(Object.is(normalizeZero(-0), 0)).toBe(true);
      expect(normalizeZero(0)).toBe(0);
      expect(normalizeZero(-12.5)).toBe(-12.5);
    });

    it('rounds half-away-from-zero without IEEE-754 boundary drift', () => {
      expect(roundBs(1.005)).toBe(1.01);
      expect(roundBs(2.675)).toBe(2.68);
      expect(roundBs(-1.005)).toBe(-1.01);
      expect(roundUsd(35.855)).toBe(35.86);
      expect(roundUt(0.12345)).toBe(0.1235);
      expect(roundRate(55.12345)).toBe(55.1235);
      expect(roundTo(100, 0)).toBe(100);
      expect(roundTo(1.5, -1)).toBe(2); // out-of-range decimals falls back to 0
    });

    it('guards non-finite inputs and normalizes -0 results to 0', () => {
      expect(Object.is(roundBs(-0.001), 0)).toBe(true);
      expect(roundBs(Number.NaN)).toBe(0);
      expect(roundBs(Number.POSITIVE_INFINITY)).toBe(0);
      expect(roundUt(Number.NEGATIVE_INFINITY)).toBe(0);
    });
  });

  describe('safety guards', () => {
    it('guards safeNonNegative, safePositiveOrNull, and positiveRateOrNull', () => {
      expect(safeNonNegative(null)).toBe(0);
      expect(safeNonNegative(undefined)).toBe(0);
      expect(safeNonNegative(-5)).toBe(0);
      expect(safeNonNegative(Number.NaN)).toBe(0);
      expect(safeNonNegative(42.5)).toBe(42.5);

      expect(safePositiveOrNull(0)).toBeNull();
      expect(safePositiveOrNull(-1)).toBeNull();
      expect(safePositiveOrNull(Number.POSITIVE_INFINITY)).toBeNull();
      expect(safePositiveOrNull(0.01)).toBe(0.01);

      expect(positiveRateOrNull(0)).toBeNull();
      expect(positiveRateOrNull(0.00001)).toBeNull(); // rounds to 0 at 4 decimals
      expect(positiveRateOrNull(65.12345)).toBe(65.1235);
    });
  });

  describe('bsToUt and utToBs', () => {
    it('supports decimal UT values and large Bs figures without precision artifacts', () => {
      expect(bsToUt(43000, 43)).toBe(1000);
      expect(utToBs(774, 43)).toBe(33282);
      expect(bsToUt(1000, 43.5)).toBe(22.9885);
      expect(utToBs(1234.5678, 43.5)).toBe(53703.7);
      expect(bsToUt(100_000_000, 43)).toBe(2325581.3953);
    });

    it('returns 0 instead of NaN or Infinity when UT is <= 0 or non-finite', () => {
      expect(bsToUt(50000, 0)).toBe(0);
      expect(bsToUt(50000, -43)).toBe(0);
      expect(bsToUt(Number.NaN, 43)).toBe(0);
      expect(utToBs(1000, 0)).toBe(0);
      expect(utToBs(Number.POSITIVE_INFINITY, 43)).toBe(0);
    });
  });

  describe('usdToBs, bsToUsd, and toReferenceUsd', () => {
    it('converts USD to Bs using 4-decimal rate rounding and 2-decimal Bs rounding', () => {
      expect(usdToBs(100, 64.12346)).toBe(6412.35);
      expect(bsToUsd(6412.35, 64.1235)).toBe(100);
      expect(toReferenceUsd(6500, 65)).toBe(100);
      expect(toReferenceUsd(6500, null)).toBeNull();
    });

    it('guards invalid rates and amounts safely', () => {
      expect(usdToBs(100, 0)).toBe(0);
      expect(usdToBs(100, -50)).toBe(0);
      expect(usdToBs(Number.NaN, 60)).toBe(0);
      expect(bsToUsd(1000, 0)).toBeNull();
      expect(bsToUsd(1000, -60)).toBeNull();
      expect(bsToUsd(Number.POSITIVE_INFINITY, 60)).toBeNull();
      expect(toReferenceUsd(1000, -10)).toBeNull();
    });
  });
});
