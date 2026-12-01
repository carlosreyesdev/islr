import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BcvRateSeries } from '../domain/bcv-rates';
import { createDefaultFiscalParameters } from '../domain/fiscal-parameters';
import {
  compareDeductionRegimes,
  createInitialItemizedDeductionsDraft,
} from '../domain/itemized-deductions';
import { utToBs } from '../domain/numeric';
import { useDeductions } from '../hooks/useDeductions';
import { DeductionsSection } from './DeductionsSection';

const SAMPLE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-10T12:00:00.000Z',
  points: [
    { date: '2026-03-06', rateBs: 65.0 },
    { date: '2026-03-09', rateBs: 65.5 },
    { date: '2026-03-10', rateBs: 66.0 },
  ],
};

function Harness({
  annualNetEnrichmentBs = utToBs(2774, 43),
  globalReferenceRateBs = 66 as number | null,
}) {
  const fiscalParameters = createDefaultFiscalParameters();
  const deductions = useDeductions(
    SAMPLE_BCV_SERIES,
    fiscalParameters,
    globalReferenceRateBs,
    globalReferenceRateBs !== null ? '2026-03-10' : null,
    createInitialItemizedDeductionsDraft('2026-03-06'),
  );

  const comparison = compareDeductionRegimes({
    fiscalParameters,
    annualNetEnrichmentBs,
    itemizedDeductions: deductions.resolved,
    regimeSelection: deductions.draft.regimeSelection,
    dependentCount: 0,
    credits: { withholdingsBs: 0, advancesBs: 0, priorCreditsBs: 0 },
    globalReferenceRateBs,
  });

  return (
    <DeductionsSection
      fiscalParameters={fiscalParameters}
      draft={deductions.draft}
      resolved={deductions.resolved}
      comparison={comparison}
      onChangeRegimeSelection={deductions.setRegimeSelection}
      onChangeHousingType={deductions.setHousingType}
      onUpdateField={deductions.updateField}
      onRevertFieldRate={deductions.revertFieldRateToBcv}
    />
  );
}

type CrInputEl = HTMLElement & { name?: string; value?: string; error?: string };
type CrSegmentedEl = HTMLElement & { label?: string; value?: string };
type CrRadioGroupEl = HTMLElement & { name?: string; value?: string };
type CrAlertEl = HTMLElement & { variant?: string; heading?: string };

function findCrInput(container: HTMLElement, name: string): CrInputEl | undefined {
  return Array.from(container.querySelectorAll<CrInputEl>('cr-input')).find(
    (item) => item.name === name,
  );
}

function dispatchCrInput(container: HTMLElement, name: string, value: string): CrInputEl {
  const el = findCrInput(container, name);
  expect(el, `Expected cr-input[name="${name}"]`).toBeDefined();
  act(() => {
    el?.dispatchEvent(new CustomEvent('cr-input', { detail: { value }, bubbles: true }));
  });
  return el as CrInputEl;
}

function selectHousingType(container: HTMLElement, value: 'none' | 'mortgage' | 'rent') {
  const group = Array.from(container.querySelectorAll<CrRadioGroupEl>('cr-radio-group')).find(
    (item) => item.name === 'housingType',
  );
  expect(group).toBeDefined();
  act(() => {
    group?.dispatchEvent(new CustomEvent('cr-change', { detail: { value }, bubbles: true }));
  });
}

function selectRegime(container: HTMLElement, value: 'auto' | 'single' | 'itemized') {
  const control = Array.from(
    container.querySelectorAll<CrSegmentedEl>('cr-segmented-control'),
  ).find((el) => el.label === 'Régimen de desgravamen');
  expect(control).toBeDefined();
  act(() => {
    control?.dispatchEvent(new CustomEvent('cr-change', { detail: { value }, bubbles: true }));
  });
}

describe('DeductionsSection', () => {
  it('displays documentation reminder for Art. 59 invoices vs. Art. 60 single deduction', () => {
    const { container } = render(<Harness />);

    expect(screen.getByText('Desgravámenes (Art. 59 y 60)')).toBeInTheDocument();
    const docAlert = Array.from(container.querySelectorAll<CrAlertEl>('cr-alert')).find((el) =>
      (el.heading ?? el.getAttribute('heading') ?? '').includes('Respaldo documental'),
    );
    expect(docAlert).toBeDefined();
    expect(docAlert?.textContent).toMatch(/facturas fiscales/i);
    expect(docAlert?.textContent).toMatch(/no requiere presentar ni resguardar comprobantes/i);
  });

  it('AC1, AC2 & AC3: enforces housing mutual exclusion and shows cap notices for 1,300 UT mortgage and 950 UT rent', () => {
    const { container } = render(<Harness />);

    // Initially neither mortgage nor rent input is rendered
    expect(findCrInput(container, 'mortgage-amount')).toBeUndefined();
    expect(findCrInput(container, 'rent-amount')).toBeUndefined();

    // Select mortgage -> mortgage input appears, rent remains absent
    selectHousingType(container, 'mortgage');
    expect(findCrInput(container, 'mortgage-amount')).toBeDefined();
    expect(findCrInput(container, 'rent-amount')).toBeUndefined();

    // Enter 1,300 UT (Bs. 55.900,00) -> capped at 1,000 UT (Bs. 43.000,00)
    dispatchCrInput(container, 'mortgage-amount', '55.900,00');
    const mortgageCapAlert = Array.from(container.querySelectorAll<CrAlertEl>('cr-alert')).find(
      (el) => (el.heading ?? el.getAttribute('heading') ?? '').includes('Tope legal aplicado'),
    );
    expect(mortgageCapAlert).toBeDefined();
    expect(mortgageCapAlert?.heading ?? mortgageCapAlert?.getAttribute('heading')).toContain(
      '1.000 UT',
    );
    expect(mortgageCapAlert?.textContent).toContain('1.300 UT');
    expect(mortgageCapAlert?.textContent).toContain('Bs. 43.000,00');
    expect(mortgageCapAlert?.textContent).toContain('300 UT');

    // Switch to rent -> mortgage unmounts, rent mounts
    selectHousingType(container, 'rent');
    expect(findCrInput(container, 'mortgage-amount')).toBeUndefined();
    expect(findCrInput(container, 'rent-amount')).toBeDefined();

    // Enter 950 UT (Bs. 40.850,00) -> capped at 800 UT (Bs. 34.400,00)
    dispatchCrInput(container, 'rent-amount', '40.850,00');
    const rentCapAlert = Array.from(container.querySelectorAll<CrAlertEl>('cr-alert')).find((el) =>
      (el.heading ?? el.getAttribute('heading') ?? '').includes('Tope legal aplicado'),
    );
    expect(rentCapAlert).toBeDefined();
    expect(rentCapAlert?.heading ?? rentCapAlert?.getAttribute('heading')).toContain('800 UT');
    expect(rentCapAlert?.textContent).toContain('950 UT');
    expect(rentCapAlert?.textContent).toContain('Bs. 34.400,00');
    expect(rentCapAlert?.textContent).toContain('150 UT');
  });

  it('AC4 & AC5: recommends Itemized with Bs/UT/USD savings and warns on suboptimal manual selection', () => {
    const { container } = render(<Harness annualNetEnrichmentBs={utToBs(2774, 43)} />);

    // Enter 1,000 UT mortgage + 274 UT medical = 1,274 UT (> 774 UT single)
    // Savings = 60 UT = Bs. 2.580,00 = USD 39,09 at 66 Bs/USD
    selectHousingType(container, 'mortgage');
    dispatchCrInput(container, 'mortgage-amount', '43.000,00');
    dispatchCrInput(container, 'medicalServices-amount', '11.782,00');

    expect(screen.getByText('Recomendado: Desgravamen detallado')).toBeInTheDocument();
    expect(screen.getByTestId('comparison-savings-bs')).toHaveTextContent('Bs. 2.580,00');
    expect(screen.getByTestId('comparison-savings-ut')).toHaveTextContent('60 UT');
    expect(screen.getByTestId('comparison-savings-usd')).toHaveTextContent('USD 39,09');

    // Manually pick Single -> suboptimal warning appears
    selectRegime(container, 'single');
    const warning = screen.getByTestId('suboptimal-regime-warning');
    expect(warning).toBeInTheDocument();
    expect(warning.textContent).toContain('Bs. 2.580,00');

    // Click "Usar automático" inside warning -> reverts back to auto
    const autoBtn = warning.querySelector('cr-button');
    expect(autoBtn).not.toBeNull();
    act(() => {
      autoBtn?.dispatchEvent(new CustomEvent('cr-click', { bubbles: true }));
    });
    expect(screen.queryByTestId('suboptimal-regime-warning')).not.toBeInTheDocument();
  });

  it('Edge Case 1: shows tie-zero-tax with Bs. 0,00 savings when income is low enough that both regimes yield 0 Bs tax', () => {
    const { container } = render(<Harness annualNetEnrichmentBs={utToBs(700, 43)} />);

    dispatchCrInput(container, 'education-amount', '60.000,00'); // > 774 UT

    expect(
      screen.getByText('Empate sin impuesto (Bs. 0,00 en ambos regímenes)'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('comparison-savings-bs')).toHaveTextContent('Bs. 0,00');
    expect(screen.getByTestId('comparison-savings-ut')).toHaveTextContent('0 UT');
    expect(screen.getByTestId('comparison-savings-usd')).toHaveTextContent('USD 0,00');
  });

  it('Edge Case 3: supports USD expenses with weekend prior-business-day BCV lookup and manual override revert', () => {
    const { container } = render(<Harness />);

    const educationCurrency = Array.from(
      container.querySelectorAll<CrSegmentedEl>('cr-segmented-control'),
    ).find((el) => el.label === 'Moneda para Institutos docentes en Venezuela');
    expect(educationCurrency).toBeDefined();
    act(() => {
      educationCurrency?.dispatchEvent(
        new CustomEvent('cr-change', { detail: { value: 'USD' }, bubbles: true }),
      );
    });

    const dateInput = container.querySelector<HTMLInputElement>('input[name="education-date"]');
    expect(dateInput).not.toBeNull();
    fireEvent.change(dateInput as HTMLInputElement, { target: { value: '2026-03-07' } });

    dispatchCrInput(container, 'education-amount', '100');
    const educationCard = container.querySelector('[data-deduction-field="education"]');
    expect(educationCard).not.toBeNull();

    // Weekend 2026-03-07 -> Friday 2026-03-06 @ 65.0 = Bs. 6.500,00
    expect(screen.getByText(/BCV día hábil anterior · 06\/03\/2026/)).toBeInTheDocument();
    expect(educationCard).toHaveTextContent('Bs. 6.500,00');

    // Override rate manually to 70 -> Bs. 7.000,00
    dispatchCrInput(container, 'education-rate', '70');
    expect(screen.getByText('Tasa manual')).toBeInTheDocument();
    expect(educationCard).toHaveTextContent('Bs. 7.000,00');

    // Revert to BCV -> back to Bs. 6.500,00
    const revertBtn = educationCard?.querySelector('cr-button');
    expect(revertBtn).not.toBeNull();
    act(() => {
      revertBtn?.dispatchEvent(new CustomEvent('cr-click', { bubbles: true }));
    });
    expect(educationCard).toHaveTextContent('Bs. 6.500,00');
  });
});
