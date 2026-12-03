import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BcvRateSeries } from '../domain/bcv-rates';
import { createDefaultFiscalParameters } from '../domain/fiscal-parameters';
import {
  consolidateIncome,
  createIncomeEntryDraft,
  createInitialIncomeState,
} from '../domain/income';
import {
  compareDeductionRegimes,
  createInitialItemizedDeductionsDraft,
  resolveItemizedDeductions,
} from '../domain/itemized-deductions';
import { createInitialTaxAdjustmentsDraft, resolveTaxAdjustments } from '../domain/tax-adjustments';
import { buildTaxBreakdownModel } from '../domain/tax-breakdown';
import { PrintableTaxReport } from './PrintableTaxReport';

const SAMPLE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-17T12:00:00Z',
  points: [{ date: '2026-03-17', rateBs: 66.0 }],
};

describe('src/components/PrintableTaxReport.tsx', () => {
  it('renders generation date, fiscal parameters, itemized entries & deductions, all 8 breakdown steps, all 8 Tarifa 1 brackets with active row, and reference disclaimer', () => {
    const fiscalParameters = createDefaultFiscalParameters();
    const incomeState = createInitialIncomeState('2026-03-17');
    incomeState.mode = 'itemized';
    incomeState.entries = [
      {
        ...createIncomeEntryDraft({
          id: 'e-1',
          date: '2026-03-17',
          currency: 'USD',
          description: 'Consultoría anual',
        }),
        amountDraft: '2500',
      },
    ];

    const deductionsDraft = createInitialItemizedDeductionsDraft('2026-03-17');
    deductionsDraft.education.amountDraft = '20.000,00';
    deductionsDraft.housingType = 'mortgage';
    deductionsDraft.mortgage.amountDraft = '50.000,00';

    const adjustmentsDraft = createInitialTaxAdjustmentsDraft();
    adjustmentsDraft.dependentCountDraft = '2';
    adjustmentsDraft.lastValidDependentCount = 2;
    adjustmentsDraft.withholdings.amountDraft = '1.500,00';

    const incomeSummary = consolidateIncome(incomeState, SAMPLE_BCV_SERIES, fiscalParameters);
    const resolvedDeductions = resolveItemizedDeductions(deductionsDraft, {
      bcvSeries: SAMPLE_BCV_SERIES,
      fiscalParameters,
      globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
      globalReferenceRateDate: incomeSummary.globalReferenceRateDate,
    });
    const resolvedAdjustments = resolveTaxAdjustments(adjustmentsDraft, {
      utValueBs: fiscalParameters.utValueBs,
      globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
    });
    const comparison = compareDeductionRegimes({
      fiscalParameters,
      annualNetEnrichmentBs: incomeSummary.totalIncomeBs,
      itemizedDeductions: resolvedDeductions,
      regimeSelection: deductionsDraft.regimeSelection,
      dependentCount: resolvedAdjustments.dependentCount,
      credits: {
        withholdingsBs: resolvedAdjustments.withholdings.amountBs,
        advancesBs: resolvedAdjustments.advances.amountBs,
        priorCreditsBs: resolvedAdjustments.priorCredits.amountBs,
      },
      globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
    });
    const breakdown = buildTaxBreakdownModel(comparison.activeResult, fiscalParameters);

    render(
      <PrintableTaxReport
        simulationName="Escenario Auditoría 2026"
        isSharedPreview={false}
        generatedAt={new Date('2026-03-17T14:15:00-04:00')}
        fiscalParameters={fiscalParameters}
        isFiscalCustomized={false}
        incomeState={incomeState}
        incomeSummary={incomeSummary}
        deductionsDraft={deductionsDraft}
        resolvedDeductions={resolvedDeductions}
        adjustmentsDraft={adjustmentsDraft}
        resolvedAdjustments={resolvedAdjustments}
        comparison={comparison}
        breakdown={breakdown}
      />,
    );

    const report = screen.getByTestId('printable-tax-report');
    expect(report).toBeInTheDocument();
    expect(report).toHaveTextContent(
      'Reporte de Cálculo ISLR — Persona Natural Residente (Tarifa N° 1)',
    );
    expect(report).toHaveTextContent('Escenario Auditoría 2026');
    expect(report).toHaveTextContent('17/03/2026 · 14:15 (America/Caracas)');
    expect(report).toHaveTextContent('Bs. 43,00');
    expect(report).toHaveTextContent('Valores oficiales');
    expect(report).toHaveTextContent('Consultoría anual');
    expect(report).toHaveTextContent('Intereses de crédito hipotecario');

    // All 8 steps in breakdown table
    const stepTable = within(report)
      .getAllByRole('table')
      .find((table) => table.textContent?.includes('Concepto y fórmula'));
    expect(stepTable).toBeDefined();
    expect(stepTable?.querySelectorAll('tbody tr')).toHaveLength(8);

    // All 8 brackets in Tarifa N° 1 table with 1 active row
    const bracketTable = within(report)
      .getAllByRole('table')
      .find((table) => table.textContent?.includes('Rango en UT'));
    expect(bracketTable).toBeDefined();
    expect(bracketTable?.querySelectorAll('tbody tr')).toHaveLength(8);
    expect(bracketTable?.querySelectorAll('tbody tr[data-active="true"]')).toHaveLength(1);

    // Legal disclaimer present and does not reuse top-level banner/main/contentinfo landmarks
    expect(screen.getByTestId('print-legal-disclaimer')).toHaveTextContent(/SENIAT/);
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('main')).toBeNull();
    expect(screen.queryByRole('contentinfo')).toBeNull();
  });
});
