import { type BcvRatePoint, createDefaultFiscalParameters } from '@carlosreyesdev/islr-engine';
import { describe, expect, it } from 'vitest';
import { resolveEffectiveFiscalParameters } from './ut';

const RATES: readonly BcvRatePoint[] = [
  { date: '2026-12-22', currency: 'EUR', rateBs: 1015.2072 },
  { date: '2027-12-31', currency: 'EUR', rateBs: 1200.5 },
  { date: '2026-12-22', currency: 'USD', rateBs: 948.4638 },
];

describe('resolveEffectiveFiscalParameters (COT Art. 356)', () => {
  it('derives 2027 UT from the EUR/BCV rate at fiscal-year close', () => {
    const resolved = resolveEffectiveFiscalParameters(null, RATES);
    expect(resolved.fiscalYear).toBe(2027);
    expect(resolved.utValueBs).toBe(1200.5);
    expect(resolved.utReference.basis).toBe('bcv-eur');
    expect(resolved.utReference.effectiveDate).toBe('2027-12-31');
  });

  it('uses the latest available EUR point for future closing dates not yet published', () => {
    const base = createDefaultFiscalParameters();
    base.fiscalYear = 2028;
    const resolved = resolveEffectiveFiscalParameters(base, RATES);
    expect(resolved.utValueBs).toBe(1200.5);
    expect(resolved.utReference.effectiveDate).toBe('2027-12-31');
  });

  it('keeps the fallback when no EUR series is provided', () => {
    const base = createDefaultFiscalParameters();
    const resolved = resolveEffectiveFiscalParameters(null, [
      { date: '2026-12-22', currency: 'USD', rateBs: 948.4638 },
    ]);
    expect(resolved.utValueBs).toBe(base.utValueBs);
  });

  it('respects manual UT overrides and 2029+ INPC/no-EUR regime', () => {
    const manual = createDefaultFiscalParameters();
    manual.utValueBs = 999;
    manual.utReference = { ...manual.utReference, basis: 'manual' };
    expect(resolveEffectiveFiscalParameters(manual, RATES).utValueBs).toBe(999);

    const future = createDefaultFiscalParameters();
    future.fiscalYear = 2029;
    future.utValueBs = 1500;
    const resolved = resolveEffectiveFiscalParameters(future, RATES);
    expect(resolved.utValueBs).toBe(1500);
  });
});
