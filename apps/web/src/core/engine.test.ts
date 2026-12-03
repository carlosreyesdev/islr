import type { BcvRatePoint } from '@carlosreyesdev/islr-engine';
import { describe, expect, it } from 'vitest';
import {
  createInitialDraft,
  evaluateDraft,
  getFilingObligationCopy,
  getMonetaryErrorMessage,
  getRateSourceLabel,
  getWarningMessage,
} from './engine';

const SAMPLE_RATES: BcvRatePoint[] = [
  { date: '2026-01-30', rateBs: 334.25 },
  { date: '2026-03-06', rateBs: 372.45 },
];

describe('engine draft adapter', () => {
  it('evaluates lump-sum USD income with official BCV lookup and deductions', () => {
    const draft = createInitialDraft('2026-03-06');
    draft.lumpSumIncome = {
      amount: '1.200,00',
      currency: 'USD',
      date: '2026-03-06',
      manualRate: '',
    };
    draft.dependentCount = 2;

    const output = evaluateDraft(draft, SAMPLE_RATES);

    expect(output.income.totalBs).toBe(446940);
    expect(output.referenceRate.rateBs).toBe(372.45);
    expect(output.result.dependentCount).toBe(2);
    expect(output.result.outcome).toBe('tax-payable');
    expect(output.result.taxPayableBs).toBeGreaterThan(0);
  });

  it('evaluates entries income mode and itemized housing cap', () => {
    const draft = createInitialDraft('2026-03-06');
    draft.incomeMode = 'entries';
    draft.incomeEntries = [
      {
        id: 'e1',
        description: 'Enero',
        amount: '500',
        currency: 'USD',
        date: '2026-01-30',
        manualRate: '',
      },
      {
        id: 'e2',
        description: 'Marzo',
        amount: '50000',
        currency: 'Bs',
        date: '2026-03-06',
        manualRate: '',
      },
    ];
    draft.deductions.housingType = 'rent';
    draft.deductions.housing = {
      amount: '60000',
      currency: 'Bs',
      date: '2026-03-06',
      manualRate: '',
    };

    const output = evaluateDraft(draft, SAMPLE_RATES);

    expect(output.income.entries).toHaveLength(2);
    expect(output.income.totalBs).toBe(500 * 334.25 + 50000);
    expect(output.deductions.totals.housing.isCapped).toBe(true);
    expect(output.deductions.totals.housing.capUt).toBe(800);
  });

  it('maps error codes, rate sources, warnings, and filing reasons to Spanish copy', () => {
    expect(getMonetaryErrorMessage('missing-bcv-rate')).toContain('tasa BCV');
    expect(getRateSourceLabel('bcv-prior-business-day')).toBe('BCV día hábil anterior');
    expect(getWarningMessage({ code: 'suboptimal-manual-regime', detail: 'single' })).toContain(
      'desgravamen único',
    );
    expect(getFilingObligationCopy('mandatory-net').title).toBe('Declaración obligatoria');
  });
});
