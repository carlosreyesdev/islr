import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OFFICIAL_FISCAL_PARAMETERS } from '../domain/fiscal-parameters';
import {
  compareDeductionRegimes,
  createInitialItemizedDeductionsDraft,
  resolveItemizedDeductions,
} from '../domain/itemized-deductions';
import { useCalculationAnnouncements } from './useCalculationAnnouncements';

function makeComparison(opts: {
  incomeBs: number;
  itemizedEducationDraft?: string;
  withholdingsBs?: number;
}) {
  const deductionsDraft = createInitialItemizedDeductionsDraft('2026-03-17');
  if (opts.itemizedEducationDraft) {
    deductionsDraft.education.amountDraft = opts.itemizedEducationDraft;
  }
  const resolvedDeductions = resolveItemizedDeductions(deductionsDraft, {
    bcvSeries: null,
    fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
    globalReferenceRateBs: 65,
    globalReferenceRateDate: '2026-03-17',
  });

  return compareDeductionRegimes({
    fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
    annualNetEnrichmentBs: opts.incomeBs,
    annualGrossIncomeBs: null,
    itemizedDeductions: resolvedDeductions,
    regimeSelection: 'auto',
    dependentCount: 0,
    credits: {
      withholdingsBs: opts.withholdingsBs ?? 0,
      advancesBs: 0,
      priorCreditsBs: 0,
    },
    globalReferenceRateBs: 65,
  });
}

describe('useCalculationAnnouncements', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('produces no announcement on initial mount and ignores numeric changes within the same state', () => {
    const { result, rerender } = renderHook(
      ({ incomeBs, isOnline }) =>
        useCalculationAnnouncements({
          comparison: makeComparison({ incomeBs }),
          isOnline,
        }),
      { initialProps: { incomeBs: 100_000, isOnline: true } },
    );

    expect(result.current).toBe('');

    // Changing income from 100,000 to 120,000 keeps same outcome (tax-payable),
    // same mandatory status (true), and same recommended regime (single)
    rerender({ incomeBs: 120_000, isOnline: true });
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current).toBe('');
  });

  it('announces discrete regime, mandatory filing, debounced outcome, and connectivity transitions', () => {
    const { result, rerender } = renderHook(
      ({ incomeBs, itemizedEducationDraft, withholdingsBs, isOnline }) =>
        useCalculationAnnouncements({
          comparison: makeComparison({ incomeBs, itemizedEducationDraft, withholdingsBs }),
          isOnline,
        }),
      {
        initialProps: {
          incomeBs: 0,
          itemizedEducationDraft: '',
          withholdingsBs: 0,
          isOnline: true,
        },
      },
    );

    expect(result.current).toBe('');

    // Cross Art. 77 mandatory threshold and recommended regime becomes single (income > 1,000 UT = Bs. 43,000)
    rerender({
      incomeBs: 120_000,
      itemizedEducationDraft: '',
      withholdingsBs: 0,
      isOnline: true,
    });
    expect(result.current).toContain('Régimen recomendado actualizado: Desgravamen único.');
    expect(result.current).toContain('Obligado a declarar ISLR.');

    // Debounced outcome transition fires after 700ms
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(result.current).toBe('Resultado actualizado: Impuesto a pagar.');

    // Recommended regime switches to itemized
    rerender({
      incomeBs: 120_000,
      itemizedEducationDraft: '55.000,00',
      withholdingsBs: 0,
      isOnline: true,
    });
    expect(result.current).toBe('Régimen recomendado actualizado: Desgravamen detallado.');

    // Withholdings exceed tax -> debounced outcome switches to tax-credit
    rerender({
      incomeBs: 120_000,
      itemizedEducationDraft: '55.000,00',
      withholdingsBs: 50_000,
      isOnline: true,
    });
    expect(result.current).toBe('Régimen recomendado actualizado: Desgravamen detallado.');
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(result.current).toBe('Resultado actualizado: Saldo a favor.');

    // Offline and reconnect transitions
    rerender({
      incomeBs: 120_000,
      itemizedEducationDraft: '55.000,00',
      withholdingsBs: 50_000,
      isOnline: false,
    });
    expect(result.current).toContain('Sin conexión a internet');

    rerender({
      incomeBs: 120_000,
      itemizedEducationDraft: '55.000,00',
      withholdingsBs: 50_000,
      isOnline: true,
    });
    expect(result.current).toBe('Conexión restablecida.');
  });
});
