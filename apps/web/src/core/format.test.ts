import { describe, expect, it } from 'vitest';
import {
  formatBs,
  formatIsoDate,
  formatPercent,
  formatRate,
  formatUsd,
  formatUt,
  parseDraftNumber,
  parseOptionalPositiveRate,
} from './format';

describe('format and parsing helpers', () => {
  it('parses empty, es-VE, and dot-decimal numbers cleanly', () => {
    expect(parseDraftNumber('')).toEqual({ value: 0, isEmpty: true, isInvalid: false });
    expect(parseDraftNumber('1.250,50')).toEqual({
      value: 1250.5,
      isEmpty: false,
      isInvalid: false,
    });
    expect(parseDraftNumber('1250.50')).toEqual({
      value: 1250.5,
      isEmpty: false,
      isInvalid: false,
    });
    expect(parseDraftNumber('2500,75')).toEqual({
      value: 2500.75,
      isEmpty: false,
      isInvalid: false,
    });
    expect(parseDraftNumber('1.250.000')).toEqual({
      value: 1250000,
      isEmpty: false,
      isInvalid: false,
    });
    expect(parseDraftNumber('abc').isInvalid).toBe(true);
  });

  it('parses optional positive rates', () => {
    expect(parseOptionalPositiveRate('')).toEqual({ value: null, isInvalid: false });
    expect(parseOptionalPositiveRate('65,4321')).toEqual({ value: 65.4321, isInvalid: false });
    expect(parseOptionalPositiveRate('0').isInvalid).toBe(true);
    expect(parseOptionalPositiveRate('-10').isInvalid).toBe(true);
  });

  it('formats Bs, USD, UT, rates, percentages, and ISO dates', () => {
    expect(formatBs(1234.5)).toContain('Bs.');
    expect(formatUsd(null)).toBe('—');
    expect(formatUsd(250)).toContain('$');
    expect(formatUt(774)).toContain('UT');
    expect(formatRate(null)).toBe('—');
    expect(formatRate(65.5)).toContain('/ USD');
    expect(formatPercent(12.34)).toContain('%');
    expect(formatIsoDate('2026-03-06')).toContain('2026');
    expect(formatIsoDate(null)).toBe('—');
  });
});
