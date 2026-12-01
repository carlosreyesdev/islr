import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BcvRateSeries } from '../domain/bcv-rates';
import { createDefaultFiscalParameters, type FiscalParameters } from '../domain/fiscal-parameters';
import { createInitialIncomeState } from '../domain/income';
import { useIncomeEntries } from './useIncomeEntries';

const SAMPLE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-17T12:00:00.000Z',
  points: [
    { date: '2026-03-12', rateBs: 64.1 },
    { date: '2026-03-13', rateBs: 64.5 },
    { date: '2026-03-17', rateBs: 65.0 },
  ],
};

describe('useIncomeEntries', () => {
  it('supports adding, updating, changing dates, manual override + revert, duplicating, and removing entries', () => {
    const fiscal = createDefaultFiscalParameters();
    const { result } = renderHook(() =>
      useIncomeEntries(SAMPLE_BCV_SERIES, fiscal, createInitialIncomeState('2026-03-17')),
    );

    // Switch to itemized -> seeds 1 entry
    act(() => {
      result.current.setMode('itemized');
    });
    expect(result.current.state.mode).toBe('itemized');
    expect(result.current.state.entries).toHaveLength(1);

    const firstId = result.current.state.entries[0]?.id ?? '';

    // Update first entry to USD on 2026-03-13
    act(() => {
      result.current.updateEntry(firstId, {
        description: 'Honorarios marzo',
        currency: 'USD',
        date: '2026-03-13',
        amountDraft: '100',
      });
    });

    expect(result.current.summary.activeEntries[0]?.rateSource).toBe('bcv-official');
    expect(result.current.summary.activeEntries[0]?.effectiveRateBs).toBe(64.5);
    expect(result.current.summary.totalIncomeBs).toBe(6450);

    // Changing date updates BCV rate automatically
    act(() => {
      result.current.updateEntry(firstId, { date: '2026-03-17' });
    });
    expect(result.current.summary.activeEntries[0]?.effectiveRateBs).toBe(65);
    expect(result.current.summary.totalIncomeBs).toBe(6500);

    // Manual override recalculates immediately
    act(() => {
      result.current.updateEntry(firstId, { rateDraft: '70' });
    });
    expect(result.current.summary.activeEntries[0]?.rateSource).toBe('manual');
    expect(result.current.summary.totalIncomeBs).toBe(7000);

    // Revert back to official BCV
    act(() => {
      result.current.revertEntryRateToBcv(firstId);
    });
    expect(result.current.summary.activeEntries[0]?.rateSource).toBe('bcv-official');
    expect(result.current.summary.activeEntries[0]?.effectiveRateBs).toBe(65);
    expect(result.current.summary.totalIncomeBs).toBe(6500);

    // Duplicate entry
    let duplicatedId: string | null = null;
    act(() => {
      duplicatedId = result.current.duplicateEntry(firstId);
    });
    expect(duplicatedId).not.toBeNull();
    expect(result.current.state.entries).toHaveLength(2);
    expect(result.current.summary.totalIncomeBs).toBe(13_000);

    // Add direct Bs entry
    let bsId = '';
    act(() => {
      bsId = result.current.addEntry({ currency: 'Bs', date: '2026-03-17' });
    });
    act(() => {
      result.current.updateEntry(bsId, { amountDraft: '1.500,50' });
    });
    expect(result.current.summary.totalIncomeBs).toBe(14_500.5);

    // Remove duplicated entry
    act(() => {
      if (duplicatedId) {
        result.current.removeEntry(duplicatedId);
      }
    });
    expect(result.current.state.entries).toHaveLength(2);
    expect(result.current.summary.totalIncomeBs).toBe(8000.5);
  });

  it('preserves drafts across mode switches and recalculates UT reactively when UT changes', () => {
    const initialFiscal = createDefaultFiscalParameters();
    const { result, rerender } = renderHook(
      ({ fiscal }: { fiscal: FiscalParameters }) =>
        useIncomeEntries(SAMPLE_BCV_SERIES, fiscal, createInitialIncomeState('2026-03-17')),
      { initialProps: { fiscal: initialFiscal } },
    );

    act(() => {
      result.current.updateLumpSum({ amountDraft: '43000' });
    });
    expect(result.current.summary.totalIncomeBs).toBe(43_000);
    expect(result.current.summary.totalIncomeUt).toBe(1000);

    // Switch to itemized and back -> lumpSum draft preserved
    act(() => {
      result.current.setMode('itemized');
    });
    act(() => {
      result.current.setMode('lump-sum');
    });
    expect(result.current.state.lumpSum.amountDraft).toBe('43000');
    expect(result.current.summary.totalIncomeBs).toBe(43_000);

    // Change UT from 43 to 50 -> UT total updates reactively without clearing inputs
    rerender({ fiscal: { ...initialFiscal, utValueBs: 50 } });
    expect(result.current.summary.totalIncomeBs).toBe(43_000);
    expect(result.current.summary.totalIncomeUt).toBe(860);
  });
});
