import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OFFICIAL_FISCAL_PARAMETERS } from '../domain/fiscal-parameters';
import { calculateIslr } from '../domain/islr';
import { utToBs } from '../domain/numeric';
import { TaxResultSummaryCard } from './TaxResultSummaryCard';

const ZERO_CREDITS = {
  withholdingsBs: 0,
  advancesBs: 0,
  priorCreditsBs: 0,
};

describe('TaxResultSummaryCard', () => {
  it('renders below-threshold informational alert and zero outcome when net enrichment <= 774 UT', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(700, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      dependentCount: 0,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: 65,
    });

    const { container } = render(<TaxResultSummaryCard result={result} />);

    const alert = container.querySelector('cr-alert') as
      | (HTMLElement & { variant?: string; heading?: string })
      | null;
    expect(alert).not.toBeNull();
    expect(alert?.variant ?? alert?.getAttribute('variant')).toBe('info');
    expect(alert?.heading ?? alert?.getAttribute('heading')).toMatch(
      /Por debajo del umbral obligatorio/i,
    );

    expect(screen.getByText('Sin impuesto a pagar')).toBeInTheDocument();
    expect(screen.getByText(/El desgravamen cubre por completo/i)).toBeInTheDocument();
    expect(screen.getByText('Sin impuesto')).toBeInTheDocument();
  });

  it('renders mandatory filing warning and Tax Payable hero in Bs, UT, and USD', () => {
    // 2,774 UT net -> 2,000 UT taxable -> Bracket 3 (12%) -> 165 UT tariff - 10 UT personal = 155 UT = Bs. 6,665.00
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(2774, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      dependentCount: 0,
      credits: { withholdingsBs: 2000, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });

    const { container } = render(<TaxResultSummaryCard result={result} />);

    const alert = container.querySelector('cr-alert') as
      | (HTMLElement & { variant?: string; heading?: string })
      | null;
    expect(alert?.variant ?? alert?.getAttribute('variant')).toBe('warning');
    expect(alert?.heading ?? alert?.getAttribute('heading')).toMatch(/Obligado a declarar ISLR/i);

    expect(screen.getByText('Impuesto a pagar')).toBeInTheDocument();
    expect(screen.getByText('Bs. 4.665,00')).toBeInTheDocument();
    expect(screen.getByText('108,49 UT')).toBeInTheDocument();
    expect(screen.getByText('USD 71,77')).toBeInTheDocument();
    expect(screen.getByText(/Tramo 3 · 12%/)).toBeInTheDocument();
  });

  it('renders Saldo a favor hero when withholdings/credits exceed fiscal year tax', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(2774, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      dependentCount: 2, // fiscalYearTax = 135 UT = Bs. 5,805.00
      credits: { withholdingsBs: 6805, advancesBs: 0, priorCreditsBs: 0 },
      globalReferenceRateBs: 65,
    });

    render(<TaxResultSummaryCard result={result} />);

    expect(screen.getByText('Saldo a favor')).toBeInTheDocument();
    expect(screen.getByText('Crédito fiscal')).toBeInTheDocument();
    expect(screen.getByText('Bs. 1.000,00')).toBeInTheDocument();
    expect(screen.getByText('23,26 UT')).toBeInTheDocument();
    expect(screen.getByText('USD 15,38')).toBeInTheDocument();
  });

  it('explains non-refundable unused rebates when rebates exceed tax per tariff', () => {
    const result = calculateIslr({
      fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
      annualNetEnrichmentBs: utToBs(1000, OFFICIAL_FISCAL_PARAMETERS.utValueBs),
      dependentCount: 2,
      credits: ZERO_CREDITS,
      globalReferenceRateBs: null,
    });

    render(<TaxResultSummaryCard result={result} />);

    expect(screen.getByText('Sin impuesto a pagar')).toBeInTheDocument();
    expect(screen.getByText(/no genera saldo a favor/i)).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
