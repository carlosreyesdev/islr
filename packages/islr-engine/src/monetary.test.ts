import { describe, expect, it } from 'vitest';
import type { BcvRatePoint } from './bcv-rates.js';
import {
  type DatedMonetaryResolutionContext,
  resolveDatedMonetaryAmount,
  resolveUndatedMonetaryAmount,
} from './monetary.js';

const BCV_RATES: readonly BcvRatePoint[] = Object.freeze([
  Object.freeze({ date: '2026-01-15', currency: 'USD', rateBs: 55.25 }),
  Object.freeze({ date: '2026-02-20', currency: 'USD', rateBs: 60.5 }),
  Object.freeze({ date: '2026-03-06', currency: 'USD', rateBs: 65.0 }),
]);

const BASE_DATED_CTX: DatedMonetaryResolutionContext = Object.freeze({
  bcvRates: BCV_RATES,
  utValueBs: 43,
  globalReferenceRateBs: 65.0,
  globalReferenceRateDate: '2026-03-06',
});

describe('monetary', () => {
  describe('resolveDatedMonetaryAmount', () => {
    it('resolves direct Bs amounts without requiring a date or exchange rate', () => {
      const resolved = resolveDatedMonetaryAmount(
        { amount: 4300, currency: 'Bs' },
        { ...BASE_DATED_CTX, bcvRates: null, globalReferenceRateBs: null },
      );

      expect(resolved.isValid).toBe(true);
      expect(resolved.rateSource).toBe('not-applicable');
      expect(resolved.effectiveRateBs).toBeNull();
      expect(resolved.amountBs).toBe(4300);
      expect(resolved.amountUt).toBe(100);
      expect(resolved.errorCodes).toEqual({});
    });

    it('validates Bs date only when validateDateForBs is enabled and date is non-empty', () => {
      const invalid = resolveDatedMonetaryAmount(
        { amount: 1000, currency: 'Bs', date: 'bad-date' },
        { ...BASE_DATED_CTX, validateDateForBs: true },
      );
      expect(invalid.isValid).toBe(false);
      expect(invalid.errorCodes.date).toBe('invalid-date');

      const ignored = resolveDatedMonetaryAmount(
        { amount: 1000, currency: 'Bs', date: 'bad-date' },
        { ...BASE_DATED_CTX, validateDateForBs: false },
      );
      expect(ignored.isValid).toBe(true);
    });

    it('resolves USD amounts across exact, prior-business-day, latest-fallback, and reference-fallback', () => {
      const exact = resolveDatedMonetaryAmount(
        { amount: 100, currency: 'USD', date: '2026-01-15' },
        BASE_DATED_CTX,
      );
      expect(exact.isValid).toBe(true);
      expect(exact.rateSource).toBe('bcv-official');
      expect(exact.effectiveRateBs).toBe(55.25);
      expect(exact.rateEffectiveDate).toBe('2026-01-15');
      expect(exact.amountBs).toBe(5525);

      const priorDay = resolveDatedMonetaryAmount(
        { amount: 100, currency: 'USD', date: '2026-02-22' },
        BASE_DATED_CTX,
      );
      expect(priorDay.rateSource).toBe('bcv-prior-business-day');
      expect(priorDay.effectiveRateBs).toBe(60.5);
      expect(priorDay.rateEffectiveDate).toBe('2026-02-20');
      expect(priorDay.amountBs).toBe(6050);

      const latestFallback = resolveDatedMonetaryAmount(
        { amount: 100, currency: 'USD', date: '2026-04-01' },
        BASE_DATED_CTX,
      );
      expect(latestFallback.rateSource).toBe('bcv-latest-fallback');
      expect(latestFallback.effectiveRateBs).toBe(65);
      expect(latestFallback.rateEffectiveDate).toBe('2026-03-06');

      // Date before history falls back to global reference rate
      const refFallback = resolveDatedMonetaryAmount(
        { amount: 100, currency: 'USD', date: '2025-12-01' },
        BASE_DATED_CTX,
      );
      expect(refFallback.rateSource).toBe('reference-fallback');
      expect(refFallback.effectiveRateBs).toBe(65);
      expect(refFallback.rateEffectiveDate).toBe('2026-03-06');
    });

    it('supports explicit manual rate overrides and flags invalid manual rates', () => {
      const manual = resolveDatedMonetaryAmount(
        { amount: 200, currency: 'USD', date: '2026-01-15', manualRateBs: 70 },
        BASE_DATED_CTX,
      );
      expect(manual.isValid).toBe(true);
      expect(manual.rateSource).toBe('manual');
      expect(manual.effectiveRateBs).toBe(70);
      expect(manual.suggestedBcvRateBs).toBe(55.25);
      expect(manual.amountBs).toBe(14000);

      const invalidManual = resolveDatedMonetaryAmount(
        { amount: 200, currency: 'USD', date: '2026-01-15', manualRateBs: -5 },
        BASE_DATED_CTX,
      );
      expect(invalidManual.isValid).toBe(false);
      expect(invalidManual.errorCodes.rate).toBe('invalid-rate');
      // Preserves BCV suggestion as safe fallback rate
      expect(invalidManual.effectiveRateBs).toBe(55.25);
    });

    it('reports missing-bcv-rate, invalid-date, negative-amount, and invalid-amount accurately', () => {
      const offlinePositive = resolveDatedMonetaryAmount(
        { amount: 100, currency: 'USD', date: '2026-01-15' },
        {
          bcvRates: null,
          utValueBs: 43,
          globalReferenceRateBs: null,
          globalReferenceRateDate: null,
        },
      );
      expect(offlinePositive.isValid).toBe(false);
      expect(offlinePositive.rateSource).toBe('missing');
      expect(offlinePositive.errorCodes.rate).toBe('missing-bcv-rate');
      expect(offlinePositive.amountBs).toBe(0);

      const offlineZeroAllowed = resolveDatedMonetaryAmount(
        { amount: 0, currency: 'USD', date: '2026-01-15' },
        {
          bcvRates: null,
          utValueBs: 43,
          globalReferenceRateBs: null,
          globalReferenceRateDate: null,
          requireRateWhenZero: false,
        },
      );
      expect(offlineZeroAllowed.isValid).toBe(true);

      const offlineZeroRequired = resolveDatedMonetaryAmount(
        { amount: 0, currency: 'USD', date: '2026-01-15' },
        {
          bcvRates: null,
          utValueBs: 43,
          globalReferenceRateBs: null,
          globalReferenceRateDate: null,
          requireRateWhenZero: true,
        },
      );
      expect(offlineZeroRequired.isValid).toBe(false);
      expect(offlineZeroRequired.errorCodes.rate).toBe('missing-bcv-rate');

      const negative = resolveDatedMonetaryAmount({ amount: -10, currency: 'Bs' }, BASE_DATED_CTX);
      expect(negative.isValid).toBe(false);
      expect(negative.errorCodes.amount).toBe('negative-amount');

      const nonFinite = resolveDatedMonetaryAmount(
        { amount: Number.NaN, currency: 'USD', date: 'invalid' },
        BASE_DATED_CTX,
      );
      expect(nonFinite.isValid).toBe(false);
      expect(nonFinite.errorCodes.amount).toBe('invalid-amount');
      expect(nonFinite.errorCodes.date).toBe('invalid-date');
    });
  });

  describe('resolveUndatedMonetaryAmount', () => {
    it('resolves Bs, USD via reference rate, USD via manual rate, and missing-reference-rate', () => {
      const bs = resolveUndatedMonetaryAmount(
        { amount: 860, currency: 'Bs' },
        { utValueBs: 43, globalReferenceRateBs: null },
      );
      expect(bs.isValid).toBe(true);
      expect(bs.rateSource).toBe('not-applicable');
      expect(bs.amountBs).toBe(860);
      expect(bs.amountUt).toBe(20);

      const usdRef = resolveUndatedMonetaryAmount(
        { amount: 100, currency: 'USD' },
        { utValueBs: 43, globalReferenceRateBs: 65 },
      );
      expect(usdRef.isValid).toBe(true);
      expect(usdRef.rateSource).toBe('reference');
      expect(usdRef.amountBs).toBe(6500);

      const usdManual = resolveUndatedMonetaryAmount(
        { amount: 100, currency: 'USD', manualRateBs: 72 },
        { utValueBs: 43, globalReferenceRateBs: 65 },
      );
      expect(usdManual.isValid).toBe(true);
      expect(usdManual.rateSource).toBe('manual');
      expect(usdManual.amountBs).toBe(7200);

      const usdInvalidManual = resolveUndatedMonetaryAmount(
        { amount: 100, currency: 'USD', manualRateBs: 0 },
        { utValueBs: 43, globalReferenceRateBs: 65 },
      );
      expect(usdInvalidManual.isValid).toBe(false);
      expect(usdInvalidManual.errorCodes.rate).toBe('invalid-rate');
      expect(usdInvalidManual.effectiveRateBs).toBe(65);

      const usdMissingRef = resolveUndatedMonetaryAmount(
        { amount: 100, currency: 'USD' },
        { utValueBs: 43, globalReferenceRateBs: null },
      );
      expect(usdMissingRef.isValid).toBe(false);
      expect(usdMissingRef.rateSource).toBe('missing');
      expect(usdMissingRef.errorCodes.rate).toBe('missing-reference-rate');
    });
  });
});
