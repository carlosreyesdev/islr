import { describe, expect, it } from 'vitest';
import type { BcvRateSeries } from './bcv-rates';
import { createDefaultFiscalParameters } from './fiscal-parameters';
import { consolidateIncome, createInitialIncomeState } from './income';
import {
  compareDeductionRegimes,
  createInitialItemizedDeductionsDraft,
  resolveItemizedDeductions,
} from './itemized-deductions';
import { formatSimulationSummaryText } from './share-summary';
import { buildTaxBreakdownModel } from './tax-breakdown';

const SAMPLE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-17T12:00:00Z',
  points: [{ date: '2026-03-17', rateBs: 66.0 }],
};

describe('src/domain/share-summary.ts', () => {
  it('formats a complete tax-payable simulation with itemized savings, BCV reference, and disclaimer', () => {
    const fiscalParameters = createDefaultFiscalParameters();
    const income = createInitialIncomeState('2026-03-17');
    income.lumpSum.amountDraft = '119.282,00'; // 2,774 UT

    const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
    deductions.education.amountDraft = '54.782,00'; // 1,274 UT -> itemized wins

    const incomeSummary = consolidateIncome(income, SAMPLE_BCV_SERIES, fiscalParameters);
    const resolvedDeductions = resolveItemizedDeductions(deductions, {
      bcvSeries: SAMPLE_BCV_SERIES,
      fiscalParameters,
      globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
      globalReferenceRateDate: incomeSummary.globalReferenceRateDate,
    });
    const comparison = compareDeductionRegimes({
      fiscalParameters,
      annualNetEnrichmentBs: incomeSummary.totalIncomeBs,
      annualGrossIncomeBs: 140_000,
      itemizedDeductions: resolvedDeductions,
      regimeSelection: 'auto',
      dependentCount: 2,
      credits: { withholdingsBs: 1_000, advancesBs: 250, priorCreditsBs: 0 },
      globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
    });
    const breakdown = buildTaxBreakdownModel(comparison.activeResult, fiscalParameters);

    const text = formatSimulationSummaryText({
      simulationName: 'Cierre Fiscal 2026',
      fiscalParameters,
      isFiscalCustomized: false,
      incomeSummary,
      comparison,
      breakdown,
      generatedAt: new Date('2026-03-17T15:30:00-04:00'),
    });

    expect(text).toContain('RESUMEN DE CÁLCULO ISLR — VENEZUELA (TARIFA N° 1)');
    expect(text).toContain('Simulación: Cierre Fiscal 2026');
    expect(text).toContain('Ejercicio fiscal: 2026');
    expect(text).toContain('17/03/2026 · 15:30 (America/Caracas)');
    expect(text).toContain('Valor de la UT: Bs. 43,00');
    expect(text).toContain('Tasa BCV de referencia: Bs. 66,00 / USD (BCV 17/03/2026)');
    expect(text).toContain('Enriquecimiento neto anual: Bs. 119.282,00 | 2.774 UT');
    expect(text).toContain('Ingresos brutos anuales (Art. 77): Bs. 140.000,00');
    expect(text).toContain('Desgravamen detallado');
    expect(text).toContain('Ahorro vs. desgravamen único');
    expect(text).toContain('Personal + 2 cargas familiares');
    expect(text).toContain('Retenciones: Bs. 1.000,00 · Anticipos: Bs. 250,00');
    expect(text).toContain('Obligación de declarar (Art. 77): Obligado a declarar');
    expect(text).toContain('IMPUESTO A PAGAR:');
    expect(text).toContain('SENIAT');
    expect(text).not.toContain('NaN');
    expect(text).not.toContain('undefined');
  });

  it('formats a tax-credit (saldo a favor) outcome accurately', () => {
    const fiscalParameters = createDefaultFiscalParameters();
    const income = createInitialIncomeState('2026-03-17');
    income.lumpSum.amountDraft = '119.282,00';

    const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
    const incomeSummary = consolidateIncome(income, SAMPLE_BCV_SERIES, fiscalParameters);
    const resolvedDeductions = resolveItemizedDeductions(deductions, {
      bcvSeries: SAMPLE_BCV_SERIES,
      fiscalParameters,
      globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
      globalReferenceRateDate: incomeSummary.globalReferenceRateDate,
    });
    const comparison = compareDeductionRegimes({
      fiscalParameters,
      annualNetEnrichmentBs: incomeSummary.totalIncomeBs,
      itemizedDeductions: resolvedDeductions,
      regimeSelection: 'single',
      dependentCount: 0,
      credits: { withholdingsBs: 10_000, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
    });
    const breakdown = buildTaxBreakdownModel(comparison.activeResult, fiscalParameters);

    const text = formatSimulationSummaryText({
      simulationName: null,
      fiscalParameters,
      isFiscalCustomized: true,
      incomeSummary,
      comparison,
      breakdown,
      generatedAt: new Date('2026-03-17T18:00:00Z'),
    });

    expect(text).not.toContain('Simulación:');
    expect(text).toContain('(Parámetros personalizados)');
    expect(text).toContain('SALDO A FAVOR (CRÉDITO FISCAL): Bs. 3.335,00');
    expect(text).toContain('USD');
  });

  it('formats a zero-tax outcome cleanly when BCV reference rate is unavailable', () => {
    const fiscalParameters = createDefaultFiscalParameters();
    const income = createInitialIncomeState('2026-03-17');
    income.lumpSum.amountDraft = '20.000,00'; // Below single deduction

    const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
    const incomeSummary = consolidateIncome(income, null, fiscalParameters);
    const resolvedDeductions = resolveItemizedDeductions(deductions, {
      bcvSeries: null,
      fiscalParameters,
      globalReferenceRateBs: null,
      globalReferenceRateDate: null,
    });
    const comparison = compareDeductionRegimes({
      fiscalParameters,
      annualNetEnrichmentBs: incomeSummary.totalIncomeBs,
      itemizedDeductions: resolvedDeductions,
      regimeSelection: 'auto',
      dependentCount: 1,
      credits: { withholdingsBs: 0, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: null,
    });
    const breakdown = buildTaxBreakdownModel(comparison.activeResult, fiscalParameters);

    const text = formatSimulationSummaryText({
      simulationName: null,
      fiscalParameters,
      isFiscalCustomized: false,
      incomeSummary,
      comparison,
      breakdown,
      generatedAt: new Date('2026-03-17T18:00:00Z'),
    });

    expect(text).toContain('Tasa BCV de referencia: No disponible');
    expect(text).toContain('Personal + 1 carga familiar');
    expect(text).toContain('Por debajo del umbral obligatorio');
    expect(text).toContain('RESULTADO FINAL: Sin impuesto a pagar (Bs. 0,00 | 0 UT)');
    expect(text).not.toContain('USD ');
    expect(text).not.toContain('NaN');
    expect(text).not.toContain('undefined');
  });
});
