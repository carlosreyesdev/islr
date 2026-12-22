import { type BcvRatePoint, OFFICIAL_FISCAL_PARAMETERS } from '@carlosreyesdev/islr-engine';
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
  { date: '2026-01-30', currency: 'USD', rateBs: 334.25 },
  { date: '2026-03-06', currency: 'USD', rateBs: 372.45 },
];

describe('engine draft adapter', () => {
  it('evaluates lump-sum USD income with official BCV lookup', () => {
    const draft = createInitialDraft('2026-03-06');
    draft.lumpSumIncome = {
      amount: '25000',
      currency: 'USD',
      date: '2026-03-06',
      manualRate: '',
    };

    const output = evaluateDraft(draft, SAMPLE_RATES);

    expect(output.income.totalBs).toBe(25000 * 372.45);
    expect(output.referenceRate.rateBs).toBe(372.45);
    expect(output.result.filingObligation.isMandatory).toBe(true);
    expect(output.result.outcome).toBe('tax-payable');
    expect(output.result.taxPayableBs).toBeGreaterThan(0);
  });

  it('evaluates entries income mode and the Art. 57 housing cap', () => {
    const draft = createInitialDraft('2026-03-06');
    draft.incomeMode = 'entries';
    draft.incomeEntries = [
      {
        id: 'e1',
        description: 'Enero',
        amount: '5000',
        currency: 'USD',
        date: '2026-01-30',
        manualRate: '',
      },
      {
        id: 'e2',
        description: 'Marzo',
        amount: '500000',
        currency: 'Bs',
        date: '2026-03-06',
        manualRate: '',
      },
    ];
    draft.deductions.housingType = 'rent';
    draft.deductions.housing = {
      amount: '5000000',
      currency: 'Bs',
      date: '2026-03-06',
      manualRate: '',
    };

    const output = evaluateDraft(draft, SAMPLE_RATES);

    expect(output.income.entries).toHaveLength(2);
    expect(output.income.totalBs).toBe(5000 * 334.25 + 500000);
    expect(output.deductions.totals.housing.isCapped).toBe(true);
    expect(output.deductions.totals.housing.capUt).toBe(2730);
  });

  it('evaluates Art. 31 labor mode and derives UT from EUR/BCV when available', () => {
    const draft = createInitialDraft('2026-03-06');
    draft.incomeMode = 'labor';
    draft.fiscalParameters = {
      ...OFFICIAL_FISCAL_PARAMETERS,
      utValueBs: 1000,
    };
    draft.laborIncome = {
      regular: { amount: '9000000', currency: 'Bs', manualRate: '' },
      accidental: { amount: '1000000', currency: 'Bs', manualRate: '' },
      bonus: { amount: '3000000', currency: 'Bs', manualRate: '' },
    };

    const output = evaluateDraft(draft, SAMPLE_RATES);

    expect(output.labor.hasEnteredAmount).toBe(true);
    expect(output.labor.breakdown.accidentalTaxableUt).toBe(1000);
    expect(output.labor.breakdown.yearEndBonusExemptUt).toBe(2250);
    expect(output.labor.breakdown.yearEndBonusTaxableUt).toBe(750);
    expect(output.labor.totalTaxableUt).toBe(10750);
    expect(output.result.annualNetEnrichmentUt).toBe(10750);
    expect(output.result.taxPerTariffUt).toBe(94);

    // With EUR series available, the official UT resolves from EUR at fiscal-year close
    const withEur = evaluateDraft(createInitialDraft('2026-03-06'), [
      ...SAMPLE_RATES,
      { date: '2026-03-06', currency: 'EUR', rateBs: 402.45 },
    ]);
    expect(withEur.fiscalParameters.utValueBs).toBe(402.45);
    expect(withEur.fiscalParameters.utReference.basis).toBe('bcv-eur');
  });

  it('maps error codes, rate sources, warnings, and filing reasons to Spanish copy', () => {
    expect(getMonetaryErrorMessage('missing-bcv-rate')).toContain('tasa BCV');
    expect(getRateSourceLabel('bcv-prior-business-day')).toBe('BCV día hábil anterior');
    expect(getWarningMessage({ code: 'suboptimal-manual-regime', detail: 'single' })).toContain(
      'desgravamen único',
    );
    expect(getFilingObligationCopy('mandatory-net').title).toBe('Declaración obligatoria');
    expect(getFilingObligationCopy('below-threshold').description).toContain('8.400 UT');
  });
});
