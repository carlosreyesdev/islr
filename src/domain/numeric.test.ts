import { describe, expect, it } from 'vitest';
import {
  bsToUt,
  formatBs,
  formatDraftNumber,
  formatNumberEsVe,
  formatPercent,
  formatUt,
  parseInteger,
  parseLocaleNumber,
  roundBs,
  roundTo,
  roundUsd,
  roundUt,
  utToBs,
} from './numeric';

describe('numeric domain helpers', () => {
  describe('roundTo / roundBs / roundUsd / roundUt', () => {
    it('rounds half-away-from-zero without IEEE-754 boundary drift', () => {
      expect(roundTo(1.005, 2)).toBe(1.01);
      expect(roundTo(-1.005, 2)).toBe(-1.01);
      expect(roundTo(0.145, 2)).toBe(0.15);
      expect(roundTo(35.855, 2)).toBe(35.86);
      expect(roundBs(999_999_999.995)).toBe(1_000_000_000);
      expect(roundUsd(123.455)).toBe(123.46);
      expect(roundUt(10.12345)).toBe(10.1235);
    });

    it('normalizes -0 to 0 and guards non-finite inputs', () => {
      expect(Object.is(roundTo(-0, 2), 0)).toBe(true);
      expect(Object.is(roundTo(-0.0001, 2), 0)).toBe(true);
      expect(roundTo(Number.NaN, 2)).toBe(0);
      expect(roundTo(Number.POSITIVE_INFINITY, 2)).toBe(0);
      expect(roundTo(Number.NEGATIVE_INFINITY, 2)).toBe(0);
    });
  });

  describe('bsToUt and utToBs', () => {
    it('supports decimal UT values and large Bs figures without precision artifacts', () => {
      expect(utToBs(774, 43)).toBe(33_282);
      expect(utToBs(774, 43.5)).toBe(33_669);
      expect(utToBs(1000, 0.4)).toBe(400);
      expect(utToBs(10_000_000, 43.25)).toBe(432_500_000);

      expect(bsToUt(33_282, 43)).toBe(774);
      expect(bsToUt(33_669, 43.5)).toBe(774);
      expect(bsToUt(400, 0.4)).toBe(1000);
      expect(bsToUt(1_000_000_000, 43)).toBe(23_255_813.9535);
    });

    it('returns 0 instead of NaN or Infinity when UT is <= 0 or non-finite', () => {
      expect(bsToUt(1000, 0)).toBe(0);
      expect(bsToUt(1000, -43)).toBe(0);
      expect(bsToUt(Number.NaN, 43)).toBe(0);
      expect(bsToUt(1000, Number.POSITIVE_INFINITY)).toBe(0);

      expect(utToBs(774, 0)).toBe(0);
      expect(utToBs(774, -5)).toBe(0);
      expect(utToBs(Number.POSITIVE_INFINITY, 43)).toBe(0);
    });
  });

  describe('parseLocaleNumber and parseInteger', () => {
    it('parses valid Venezuelan and plain decimal strings', () => {
      expect(parseLocaleNumber('43')).toBe(43);
      expect(parseLocaleNumber(' 43,50 ')).toBe(43.5);
      expect(parseLocaleNumber('43.50')).toBe(43.5);
      expect(parseLocaleNumber('0.125')).toBe(0.125);
      expect(parseLocaleNumber('1.500,25')).toBe(1500.25);
      expect(parseLocaleNumber('1.000.000')).toBe(1_000_000);
      expect(parseLocaleNumber('1.000.000,75')).toBe(1_000_000.75);
      expect(parseLocaleNumber('-12,5')).toBe(-12.5);
      expect(Object.is(parseLocaleNumber('-0'), 0)).toBe(true);
    });

    it('rejects empty, malformed, scientific, and non-finite strings', () => {
      for (const invalid of [
        '',
        '   ',
        'abc',
        '1.2.3',
        '12,3,4',
        '1,234.56',
        '1e5',
        'NaN',
        'Infinity',
        '-Infinity',
        '43,',
        '.5',
      ]) {
        expect(parseLocaleNumber(invalid), `Expected "${invalid}" to be rejected`).toBeNull();
      }
    });

    it('parses strict safe integers only', () => {
      expect(parseInteger('2026')).toBe(2026);
      expect(parseInteger(' 0 ')).toBe(0);
      expect(parseInteger('-10')).toBe(-10);
      expect(parseInteger('2026.5')).toBeNull();
      expect(parseInteger('2026,0')).toBeNull();
      expect(parseInteger('abc')).toBeNull();
      expect(parseInteger('')).toBeNull();
      expect(parseInteger('99999999999999999999')).toBeNull();
    });
  });

  describe('es-VE formatting helpers', () => {
    it('formats numbers, Bolívares, UT, percentages, and editable draft strings consistently', () => {
      expect(formatNumberEsVe(1500.25)).toBe('1.500,25');
      expect(formatBs(43)).toBe('Bs. 43,00');
      expect(formatBs(33_282)).toBe('Bs. 33.282,00');
      expect(formatBs(Number.NaN)).toBe('Bs. 0,00');

      expect(formatUt(774)).toBe('774 UT');
      expect(formatUt(1000)).toBe('1.000 UT');
      expect(formatUt(1000.5, { minDecimals: 2, maxDecimals: 2 })).toBe('1.000,50 UT');

      expect(formatPercent(6)).toBe('6%');
      expect(formatPercent(6, 2)).toBe('6,00%');
      expect(formatPercent(12.5)).toBe('12,5%');

      expect(formatDraftNumber(43)).toBe('43');
      expect(formatDraftNumber(43.5)).toBe('43,5');
      expect(formatDraftNumber(1000)).toBe('1000');
      expect(formatDraftNumber(-0)).toBe('0');
      expect(formatDraftNumber(Number.NaN)).toBe('0');
    });
  });
});
