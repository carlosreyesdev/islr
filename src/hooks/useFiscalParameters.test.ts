import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createDefaultFiscalParameters } from '../domain/fiscal-parameters';
import { useFiscalParameters } from './useFiscalParameters';

describe('useFiscalParameters', () => {
  it('initializes with official Venezuelan ISLR defaults and non-customized status', () => {
    const { result } = renderHook(() => useFiscalParameters());

    expect(result.current.parameters.fiscalYear).toBe(2026);
    expect(result.current.parameters.utValueBs).toBe(43);
    expect(result.current.parameters.singleDeductionUt).toBe(774);
    expect(result.current.parameters.brackets).toHaveLength(8);
    expect(result.current.isCustomized).toBe(false);
    expect(result.current.hasErrors).toBe(false);
  });

  it('reactively applies valid edits and marks parameters as customized', () => {
    const { result } = renderHook(() => useFiscalParameters());

    act(() => {
      result.current.setScalarField('utValueBs', '43,5');
    });

    expect(result.current.parameters.utValueBs).toBe(43.5);
    expect(result.current.draft.utValueBs).toBe('43,5');
    expect(result.current.hasErrors).toBe(false);
    expect(result.current.isCustomized).toBe(true);

    act(() => {
      result.current.setBracketField(0, 'ratePercent', '7');
    });

    expect(result.current.parameters.brackets[0]?.ratePercent).toBe(7);
    expect(result.current.hasErrors).toBe(false);
    expect(result.current.isCustomized).toBe(true);
  });

  it('retains last valid effectiveParameters and avoids NaN/Infinity on invalid input', () => {
    const { result } = renderHook(() => useFiscalParameters());

    act(() => {
      result.current.setScalarField('utValueBs', '50');
    });
    expect(result.current.parameters.utValueBs).toBe(50);

    act(() => {
      result.current.setScalarField('utValueBs', '0');
    });

    expect(result.current.hasErrors).toBe(true);
    expect(result.current.errors.fields.utValueBs).toBeTruthy();
    expect(result.current.draft.utValueBs).toBe('0');
    expect(result.current.parameters.utValueBs).toBe(50);
    expect(Number.isFinite(result.current.parameters.utValueBs)).toBe(true);

    // Invalid bracket bound preserves valid 8-bracket table atomically
    act(() => {
      result.current.setBracketField(1, 'upperBoundUt', '800');
    });
    expect(result.current.errors.brackets[1]?.upperBoundUt).toBeTruthy();
    expect(result.current.parameters.brackets[1]?.upperBoundUt).toBe(1500);
  });

  it('restores official defaults and clears errors and customized status', () => {
    const { result } = renderHook(() => useFiscalParameters());

    act(() => {
      result.current.setScalarField('utValueBs', '0');
      result.current.setScalarField('singleDeductionUt', '900');
      result.current.setBracketField(0, 'ratePercent', '120');
    });

    expect(result.current.hasErrors).toBe(true);
    expect(result.current.isCustomized).toBe(true);

    act(() => {
      result.current.restoreDefaults();
    });

    expect(result.current.parameters.utValueBs).toBe(43);
    expect(result.current.parameters.singleDeductionUt).toBe(774);
    expect(result.current.parameters.brackets[0]?.ratePercent).toBe(6);
    expect(result.current.draft.utValueBs).toBe('43');
    expect(result.current.hasErrors).toBe(false);
    expect(result.current.isCustomized).toBe(false);
  });

  it('loads valid external parameters via loadParameters and ignores invalid payloads', () => {
    const { result } = renderHook(() => useFiscalParameters());
    const custom = { ...createDefaultFiscalParameters(), fiscalYear: 2025, utValueBs: 9 };

    act(() => {
      result.current.loadParameters(custom);
    });

    expect(result.current.parameters.fiscalYear).toBe(2025);
    expect(result.current.parameters.utValueBs).toBe(9);
    expect(result.current.draft.utValueBs).toBe('9');
    expect(result.current.isCustomized).toBe(true);

    act(() => {
      result.current.loadParameters({ ...custom, utValueBs: -1 });
    });

    // Invalid payload is ignored safely
    expect(result.current.parameters.utValueBs).toBe(9);
  });
});
