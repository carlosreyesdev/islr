import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createInitialTaxAdjustmentsDraft, MAX_DEPENDENTS } from '../domain/tax-adjustments';
import { useTaxAdjustments } from './useTaxAdjustments';

describe('useTaxAdjustments', () => {
  it('increments and decrements dependents clamped to [0, 50] and preserves last valid value on error', () => {
    const { result } = renderHook(() => useTaxAdjustments(43, 65));

    expect(result.current.resolved.dependentCount).toBe(0);

    // Decrement at 0 stays at 0
    act(() => {
      result.current.decrementDependents();
    });
    expect(result.current.resolved.dependentCount).toBe(0);

    // Increment twice -> 2
    act(() => {
      result.current.incrementDependents();
      result.current.incrementDependents();
    });
    expect(result.current.resolved.dependentCount).toBe(2);
    expect(result.current.draft.dependentCountDraft).toBe('2');

    // Invalid decimal preserves lastValidDependentCount (2) and reports error
    act(() => {
      result.current.setDependentCountDraft('2.5');
    });
    expect(result.current.resolved.dependentCount).toBe(2);
    expect(result.current.resolved.dependentCountError).toMatch(/sin decimales/i);

    // Clamp at MAX_DEPENDENTS (50)
    act(() => {
      result.current.setDependentCountDraft(String(MAX_DEPENDENTS));
    });
    act(() => {
      result.current.incrementDependents();
    });
    expect(result.current.resolved.dependentCount).toBe(MAX_DEPENDENTS);
    expect(result.current.draft.dependentCountDraft).toBe(String(MAX_DEPENDENTS));
  });

  it('converts Bs/USD credit fields, supports manual rate override and revert, and reacts to UT changes', () => {
    const { result, rerender } = renderHook(
      ({ utValueBs, refRate }: { utValueBs: number; refRate: number | null }) =>
        useTaxAdjustments(utValueBs, refRate),
      { initialProps: { utValueBs: 43, refRate: 65 } },
    );

    // Direct Bs withholdings
    act(() => {
      result.current.updateCreditField('withholdings', { amountDraft: '2.150,00' });
    });
    expect(result.current.resolved.withholdings.amountBs).toBe(2150);
    expect(result.current.resolved.withholdings.amountUt).toBe(50);

    // USD advances using reference rate
    act(() => {
      result.current.updateCreditField('advances', { currency: 'USD', amountDraft: '100' });
    });
    expect(result.current.resolved.advances.rateSource).toBe('reference');
    expect(result.current.resolved.advances.amountBs).toBe(6500);
    expect(result.current.resolved.totalCreditsBs).toBe(8650);

    // Manual override on advances rate
    act(() => {
      result.current.updateCreditField('advances', { rateDraft: '70' });
    });
    expect(result.current.resolved.advances.rateSource).toBe('manual');
    expect(result.current.resolved.advances.amountBs).toBe(7000);
    expect(result.current.resolved.totalCreditsBs).toBe(9150);

    // Revert back to global reference rate
    act(() => {
      result.current.revertCreditFieldRate('advances');
    });
    expect(result.current.resolved.advances.rateSource).toBe('reference');
    expect(result.current.resolved.advances.amountBs).toBe(6500);

    // UT change recalculates UT totals reactively
    rerender({ utValueBs: 50, refRate: 65 });
    expect(result.current.resolved.withholdings.amountUt).toBe(43);
    expect(result.current.resolved.totalCreditsUt).toBe(173);
  });

  it('toggles gross income override, updates/reverts rate, and supports load/reset', () => {
    const { result } = renderHook(() => useTaxAdjustments(43, 65));

    expect(result.current.resolved.grossIncomeOverride.enabled).toBe(false);
    expect(result.current.resolved.grossIncomeOverride.resolved).toBeNull();

    act(() => {
      result.current.setGrossIncomeOverrideEnabled(true);
      result.current.updateGrossIncomeOverride({ currency: 'USD', amountDraft: '1000' });
    });
    expect(result.current.resolved.grossIncomeOverride.enabled).toBe(true);
    expect(result.current.resolved.grossIncomeOverride.resolved?.amountBs).toBe(65000);

    act(() => {
      result.current.updateGrossIncomeOverride({ rateDraft: '70' });
    });
    expect(result.current.resolved.grossIncomeOverride.resolved?.amountBs).toBe(70000);

    act(() => {
      result.current.revertGrossIncomeOverrideRate();
    });
    expect(result.current.resolved.grossIncomeOverride.resolved?.amountBs).toBe(65000);

    act(() => {
      result.current.resetAdjustments();
    });
    expect(result.current.draft).toEqual(createInitialTaxAdjustmentsDraft());

    const customDraft = createInitialTaxAdjustmentsDraft();
    customDraft.dependentCountDraft = '4';
    customDraft.lastValidDependentCount = 4;
    act(() => {
      result.current.loadAdjustmentsDraft(customDraft);
    });
    expect(result.current.resolved.dependentCount).toBe(4);
  });
});
