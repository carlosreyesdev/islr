import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BcvRateSeries } from '../domain/bcv-rates';
import { OFFICIAL_FISCAL_PARAMETERS } from '../domain/fiscal-parameters';
import { createInitialItemizedDeductionsDraft } from '../domain/itemized-deductions';
import { useDeductions } from './useDeductions';

const SAMPLE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-10T12:00:00.000Z',
  points: [
    { date: '2026-03-06', rateBs: 65.0 },
    { date: '2026-03-10', rateBs: 66.0 },
  ],
};

describe('useDeductions', () => {
  it('initializes with auto regime, none housing type, and zero totals', () => {
    const { result } = renderHook(() =>
      useDeductions(SAMPLE_BCV_SERIES, OFFICIAL_FISCAL_PARAMETERS, 66, '2026-03-10'),
    );

    expect(result.current.draft.regimeSelection).toBe('auto');
    expect(result.current.draft.housingType).toBe('none');
    expect(result.current.resolved.totalAllowedBs).toBe(0);
    expect(result.current.resolved.hasErrors).toBe(false);
  });

  it('switches regime selection and preserves housing drafts across mutual-exclusion toggles', () => {
    const initial = createInitialItemizedDeductionsDraft('2026-03-06');
    const { result } = renderHook(() =>
      useDeductions(SAMPLE_BCV_SERIES, OFFICIAL_FISCAL_PARAMETERS, 66, '2026-03-10', initial),
    );

    act(() => {
      result.current.setRegimeSelection('itemized');
      result.current.setHousingType('mortgage');
      result.current.updateField('mortgage', { amountDraft: '55900' }); // 1,300 UT -> capped at 1,000 UT
    });

    expect(result.current.draft.regimeSelection).toBe('itemized');
    expect(result.current.resolved.housing.isCapped).toBe(true);
    expect(result.current.resolved.housing.allowedUt).toBe(1000);

    // Switch to rent: mortgage draft stays preserved in state, only rent counts
    act(() => {
      result.current.setHousingType('rent');
      result.current.updateField('rent', { amountDraft: '40850' }); // 950 UT -> capped at 800 UT
    });

    expect(result.current.draft.mortgage.amountDraft).toBe('55900');
    expect(result.current.resolved.housing.type).toBe('rent');
    expect(result.current.resolved.housing.allowedUt).toBe(800);
    expect(result.current.resolved.totalAllowedUt).toBe(800);

    // Switch back to mortgage: preserved draft resumes immediately
    act(() => {
      result.current.setHousingType('mortgage');
    });

    expect(result.current.resolved.housing.type).toBe('mortgage');
    expect(result.current.resolved.housing.allowedUt).toBe(1000);
  });

  it('handles USD manual rate override and revert to BCV', () => {
    const initial = createInitialItemizedDeductionsDraft('2026-03-06');
    const { result } = renderHook(() =>
      useDeductions(SAMPLE_BCV_SERIES, OFFICIAL_FISCAL_PARAMETERS, 66, '2026-03-10', initial),
    );

    act(() => {
      result.current.updateField('education', {
        currency: 'USD',
        date: '2026-03-06',
        amountDraft: '100',
      });
    });

    expect(result.current.resolved.education.rateSource).toBe('bcv-official');
    expect(result.current.resolved.education.amountBs).toBe(6500);

    act(() => {
      result.current.updateField('education', { rateDraft: '75' });
    });

    expect(result.current.draft.education.isManualRate).toBe(true);
    expect(result.current.draft.education.lastValidManualRateBs).toBe(75);
    expect(result.current.resolved.education.rateSource).toBe('manual');
    expect(result.current.resolved.education.amountBs).toBe(7500);

    act(() => {
      result.current.revertFieldRateToBcv('education');
    });

    expect(result.current.draft.education.isManualRate).toBe(false);
    expect(result.current.draft.education.rateDraft).toBe('');
    expect(result.current.resolved.education.rateSource).toBe('bcv-official');
    expect(result.current.resolved.education.amountBs).toBe(6500);
  });

  it('supports loadDeductionsDraft and resetDeductions', () => {
    const { result } = renderHook(() =>
      useDeductions(SAMPLE_BCV_SERIES, OFFICIAL_FISCAL_PARAMETERS, 66, '2026-03-10'),
    );

    const loaded = createInitialItemizedDeductionsDraft('2026-03-06');
    loaded.regimeSelection = 'single';
    loaded.hcmInsurance.amountDraft = '10000';

    act(() => {
      result.current.loadDeductionsDraft(loaded);
    });

    expect(result.current.draft.regimeSelection).toBe('single');
    expect(result.current.resolved.hcmInsurance.amountBs).toBe(10000);

    act(() => {
      result.current.resetDeductions();
    });

    expect(result.current.draft.regimeSelection).toBe('auto');
    expect(result.current.resolved.totalAllowedBs).toBe(0);
  });
});
