import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OFFICIAL_FISCAL_PARAMETERS } from '../domain/fiscal-parameters';
import {
  compareDeductionRegimes,
  createInitialItemizedDeductionsDraft,
  resolveItemizedDeductions,
} from '../domain/itemized-deductions';
import { MobileStickySummaryBar } from './MobileStickySummaryBar';

function makeComparison(opts: {
  incomeBs: number;
  itemizedEducationDraft?: string;
  withholdingsBs?: number;
  globalReferenceRateBs?: number | null;
}) {
  const deductionsDraft = createInitialItemizedDeductionsDraft('2026-03-17');
  if (opts.itemizedEducationDraft) {
    deductionsDraft.education.amountDraft = opts.itemizedEducationDraft;
  }
  const resolvedDeductions = resolveItemizedDeductions(deductionsDraft, {
    bcvSeries: null,
    fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
    globalReferenceRateBs: opts.globalReferenceRateBs ?? 65,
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
    globalReferenceRateBs:
      opts.globalReferenceRateBs === undefined ? 65 : opts.globalReferenceRateBs,
  });
}

describe('MobileStickySummaryBar', () => {
  it('returns null when visible is false', () => {
    const comparison = makeComparison({ incomeBs: 0 });

    const { container } = render(
      <MobileStickySummaryBar
        result={comparison.activeResult}
        comparison={comparison}
        visible={false}
        onNavigateToBreakdown={vi.fn()}
      />,
    );

    expect(container.firstChild).toBeNull();
  });

  it('renders tax payable, optimal itemized regime, and invokes breakdown callback', () => {
    const comparison = makeComparison({
      incomeBs: 200_000,
      itemizedEducationDraft: '60.000,00',
    });

    const onNavigate = vi.fn();

    render(
      <MobileStickySummaryBar
        result={comparison.activeResult}
        comparison={comparison}
        visible={true}
        onNavigateToBreakdown={onNavigate}
      />,
    );

    expect(screen.getByTestId('mobile-sticky-summary-bar')).toHaveAttribute(
      'data-outcome',
      'tax-payable',
    );
    expect(screen.getByText('Impuesto a pagar')).toBeInTheDocument();
    expect(screen.getByTestId('mobile-summary-regime').textContent).toMatch(/Óptimo: Detallado/i);

    const btn = screen.getByTestId('mobile-summary-breakdown-btn');
    btn.dispatchEvent(new CustomEvent('cr-click', { bubbles: true, composed: true }));
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('renders tax credit and zero-tax states clearly', () => {
    const creditComparison = makeComparison({
      incomeBs: 100_000,
      withholdingsBs: 50_000,
    });

    const { rerender } = render(
      <MobileStickySummaryBar
        result={creditComparison.activeResult}
        comparison={creditComparison}
        visible={true}
        onNavigateToBreakdown={vi.fn()}
      />,
    );

    expect(screen.getByTestId('mobile-sticky-summary-bar')).toHaveAttribute(
      'data-outcome',
      'tax-credit',
    );
    expect(screen.getByText('Saldo a favor')).toBeInTheDocument();

    const zeroComparison = makeComparison({
      incomeBs: 0,
      globalReferenceRateBs: null,
    });

    rerender(
      <MobileStickySummaryBar
        result={zeroComparison.activeResult}
        comparison={zeroComparison}
        visible={true}
        onNavigateToBreakdown={vi.fn()}
      />,
    );

    expect(screen.getByTestId('mobile-sticky-summary-bar')).toHaveAttribute('data-outcome', 'zero');
    expect(screen.getByText('Sin impuesto a pagar')).toBeInTheDocument();
  });
});
