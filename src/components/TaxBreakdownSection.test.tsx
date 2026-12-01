import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OFFICIAL_FISCAL_PARAMETERS } from '../domain/fiscal-parameters';
import { calculateIslr } from '../domain/islr';
import { utToBs } from '../domain/numeric';
import { TaxBreakdownSection } from './TaxBreakdownSection';

const ZERO_CREDITS = {
  withholdingsBs: 0,
  advancesBs: 0,
  priorCreditsBs: 0,
};

describe('TaxBreakdownSection', () => {
  it('renders 0,00% effective rate with no NaN and zero highlighted Tarifa N° 1 rows at 0 income', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: 0,
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    const { container } = render(
      <TaxBreakdownSection result={result} fiscalParameters={OFFICIAL_FISCAL_PARAMETERS} />,
    );

    expect(container.textContent).not.toContain('NaN');
    expect(within(screen.getByTestId('kpi-effective-rate')).getByText('0,00%')).toBeInTheDocument();
    expect(within(screen.getByTestId('kpi-marginal-rate')).getByText('0%')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('kpi-next-bracket-margin')).getByText('Exento'),
    ).toBeInTheDocument();

    const exemptAlert = screen.getByTestId('tarifa1-exempt-alert') as HTMLElement & {
      heading?: string;
    };
    expect(exemptAlert.heading ?? exemptAlert.getAttribute('heading')).toBe(
      'Exento / Sin enriquecimiento neto gravable (0 UT)',
    );

    const bracketsTable = screen.getByTestId('tarifa1-brackets-table');
    const activeRows = bracketsTable.querySelectorAll('tbody tr[data-active="true"]');
    const ariaCurrentRows = bracketsTable.querySelectorAll('tbody tr[aria-current="true"]');
    expect(activeRows).toHaveLength(0);
    expect(ariaCurrentRows).toHaveLength(0);
    expect(bracketsTable.querySelectorAll('tbody tr')).toHaveLength(8);
  });

  it('renders all 8 reconciled steps in Bs/UT/USD, Step 4 formula, and active Bracket 3 with 250 UT margin', () => {
    // 2,524 UT (Bs. 108,532.00) -> 1,750 UT taxable (Bracket 3: 12%, sub 75) -> 135 UT tariff
    // 2 dependents -> 30 UT rebates -> 105 UT fiscal tax (Bs. 4,515.00, 4.16% effective)
    // Bs. 1,000.00 withholdings -> Bs. 3,515.00 payable
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(2524, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      dependentCount: 2,
      credits: { withholdingsBs: 1000, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });

    render(<TaxBreakdownSection result={result} fiscalParameters={OFFICIAL_FISCAL_PARAMETERS} />);

    const stepsTable = screen.getByTestId('tax-step-breakdown-table');
    const stepRows = stepsTable.querySelectorAll('tbody tr');
    expect(stepRows).toHaveLength(8);

    const step1 = stepsTable.querySelector('tr[data-step-id="annual-net-enrichment"]');
    expect(step1).toHaveTextContent('Bs. 108.532,00');
    expect(step1).toHaveTextContent('2.524 UT');
    expect(step1).toHaveTextContent('USD 1.669,72');

    const step4 = stepsTable.querySelector('tr[data-step-id="tax-per-tariff"]');
    expect(step4).toHaveTextContent('1.750 UT × 12% − 75 UT = 135 UT');
    expect(step4).toHaveTextContent('Bs. 5.805,00');

    const step6 = stepsTable.querySelector('tr[data-step-id="fiscal-year-tax"]');
    expect(step6).toHaveTextContent('Bs. 4.515,00');
    expect(step6).toHaveTextContent('105 UT');

    const step8 = stepsTable.querySelector('tr[data-step-id="final-balance"]');
    expect(step8).toHaveTextContent('Impuesto a pagar');
    expect(step8).toHaveTextContent('Bs. 3.515,00');
    expect(step8).toHaveTextContent('81,74 UT');
    expect(step8).toHaveTextContent('USD 54,08');

    expect(within(screen.getByTestId('kpi-effective-rate')).getByText('4,16%')).toBeInTheDocument();
    expect(within(screen.getByTestId('kpi-marginal-rate')).getByText('12%')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('kpi-next-bracket-margin')).getByText('250 UT'),
    ).toBeInTheDocument();

    const bracketsTable = screen.getByTestId('tarifa1-brackets-table');
    const activeRows = bracketsTable.querySelectorAll('tbody tr[data-active="true"]');
    expect(activeRows).toHaveLength(1);
    expect(activeRows[0]?.getAttribute('data-bracket-id')).toBe('3');
    expect(activeRows[0]?.getAttribute('aria-current')).toBe('true');
  });

  it('highlights Bracket 8 and shows Tramo máximo when taxable enrichment exceeds 6,000 UT', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(7774, OFFICIAL_FISCAL_PARAMETERS.utValueBs), // 7,000 UT taxable
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 66,
    });

    render(<TaxBreakdownSection result={result} fiscalParameters={OFFICIAL_FISCAL_PARAMETERS} />);

    expect(within(screen.getByTestId('kpi-marginal-rate')).getByText('34%')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('kpi-next-bracket-margin')).getByText('Tramo máximo'),
    ).toBeInTheDocument();

    const bracketsTable = screen.getByTestId('tarifa1-brackets-table');
    const activeRows = bracketsTable.querySelectorAll('tbody tr[data-active="true"]');
    expect(activeRows).toHaveLength(1);
    expect(activeRows[0]?.getAttribute('data-bracket-id')).toBe('8');
    expect(screen.getByTestId('tarifa1-status-strip')).toHaveTextContent('Tramo máximo');
  });

  it('updates breakdown deduction, active bracket, margin, and effective rate reactively when switching Single to Itemized', () => {
    const singleResult = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(2774, OFFICIAL_FISCAL_PARAMETERS.utValueBs), // 2,000 UT taxable -> Bracket 3 (12%), 155 UT tax (5.59%)
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 66,
    });

    const itemizedResult = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(2774, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      deduction: {
        regime: 'itemized',
        amountUt: 1274,
        amountBs: utToBs(1274, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      }, // 1,500 UT taxable -> Bracket 2 (9%), 95 UT tax (3.42%)
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 66,
    });

    const { rerender } = render(
      <TaxBreakdownSection result={singleResult} fiscalParameters={OFFICIAL_FISCAL_PARAMETERS} />,
    );

    const stepsTable = screen.getByTestId('tax-step-breakdown-table');
    const bracketsTable = screen.getByTestId('tarifa1-brackets-table');

    expect(stepsTable.querySelector('tr[data-step-id="applied-deduction"]')).toHaveTextContent(
      'Desgravamen único',
    );
    expect(
      bracketsTable.querySelector('tbody tr[data-active="true"]')?.getAttribute('data-bracket-id'),
    ).toBe('3');
    expect(within(screen.getByTestId('kpi-marginal-rate')).getByText('12%')).toBeInTheDocument();
    expect(within(screen.getByTestId('kpi-effective-rate')).getByText('5,59%')).toBeInTheDocument();

    rerender(
      <TaxBreakdownSection result={itemizedResult} fiscalParameters={OFFICIAL_FISCAL_PARAMETERS} />,
    );

    expect(stepsTable.querySelector('tr[data-step-id="applied-deduction"]')).toHaveTextContent(
      'Desgravamen detallado',
    );
    expect(
      bracketsTable.querySelector('tbody tr[data-active="true"]')?.getAttribute('data-bracket-id'),
    ).toBe('2');
    expect(within(screen.getByTestId('kpi-marginal-rate')).getByText('9%')).toBeInTheDocument();
    expect(within(screen.getByTestId('kpi-effective-rate')).getByText('3,42%')).toBeInTheDocument();
  });
});
