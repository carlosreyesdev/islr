import { describe, expect, it } from 'vitest';
import {
  formatBs,
  formatDraftNumber,
  formatNumberEsVe,
  formatPercent,
  formatRate,
  formatUsd,
  formatUt,
  parseInteger,
  parseLocaleNumber,
  parsePositiveRate,
} from './numeric';

describe('numeric domain helpers (es-VE parsing & formatting)', () => {
  describe('parseLocaleNumber, parseInteger, and parsePositiveRate', () => {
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
      expect(parsePositiveRate('65,12346')).toBe(65.1235);
      expect(parsePositiveRate('0')).toBeNull();
      expect(parsePositiveRate('-5')).toBeNull();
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

      expect(formatUsd(1250)).toBe('USD 1.250,00');
      expect(formatUsd(123.455)).toBe('USD 123,46');
      expect(formatUsd(Number.NaN)).toBe('USD 0,00');

      expect(formatRate(930.0032)).toBe('Bs. 930,0032');
      expect(formatRate(43)).toBe('Bs. 43,00');
      expect(formatRate(45.5)).toBe('Bs. 45,50');
      expect(formatRate(Number.NaN)).toBe('Bs. 0,00');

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
