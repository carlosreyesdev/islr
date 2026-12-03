import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createDefaultFiscalParameters } from '../domain/fiscal-parameters';
import { useTaxAdjustments } from '../hooks/useTaxAdjustments';
import { RebatesAndCreditsSection } from './RebatesAndCreditsSection';

function Harness({ annualNetEnrichmentBs = 100000, globalReferenceRateBs = 65 as number | null }) {
  const fiscalParameters = createDefaultFiscalParameters();
  const adjustments = useTaxAdjustments(fiscalParameters.utValueBs, globalReferenceRateBs);

  return (
    <RebatesAndCreditsSection
      fiscalParameters={fiscalParameters}
      annualNetEnrichmentBs={annualNetEnrichmentBs}
      globalReferenceRateBs={globalReferenceRateBs}
      draft={adjustments.draft}
      resolved={adjustments.resolved}
      onChangeDependentCount={adjustments.setDependentCountDraft}
      onIncrementDependents={adjustments.incrementDependents}
      onDecrementDependents={adjustments.decrementDependents}
      onUpdateCreditField={adjustments.updateCreditField}
      onRevertCreditFieldRate={adjustments.revertCreditFieldRate}
      onToggleGrossIncomeOverride={adjustments.setGrossIncomeOverrideEnabled}
      onUpdateGrossIncomeOverride={adjustments.updateGrossIncomeOverride}
      onRevertGrossIncomeOverrideRate={adjustments.revertGrossIncomeOverrideRate}
    />
  );
}

type CrInputEl = HTMLElement & { name?: string; value?: string; error?: string };
type CrSegmentedEl = HTMLElement & { label?: string; value?: string };
type CrIconButtonEl = HTMLElement & { label?: string };
type CrSwitchEl = HTMLElement & { name?: string; checked?: boolean };

function findCrInput(container: HTMLElement, name: string): CrInputEl {
  const el = Array.from(container.querySelectorAll<CrInputEl>('cr-input')).find(
    (item) => item.name === name,
  );
  expect(el, `Expected cr-input[name="${name}"]`).toBeDefined();
  return el as CrInputEl;
}

function dispatchCrInput(container: HTMLElement, name: string, value: string): CrInputEl {
  const el = findCrInput(container, name);
  act(() => {
    el.dispatchEvent(new CustomEvent('cr-input', { detail: { value }, bubbles: true }));
  });
  return el;
}

describe('RebatesAndCreditsSection', () => {
  it('displays personal rebate, validates dependent count errors, and updates steppers', () => {
    const { container } = render(<Harness />);

    expect(screen.getByText('Rebajas personales y cargas familiares')).toBeInTheDocument();
    expect(screen.getByText('10 UT · Bs. 430,00')).toBeInTheDocument();

    // Decimal dependent count -> inline Spanish error
    const depInput = dispatchCrInput(container, 'dependentCount', '1.5');
    expect(depInput.error).toMatch(/sin decimales/i);

    // Negative dependent count -> inline Spanish error
    dispatchCrInput(container, 'dependentCount', '-2');
    expect(depInput.error).toMatch(/negativa/i);

    // Click increment stepper -> clears error and increments to 1
    const incrementBtn = Array.from(
      container.querySelectorAll<CrIconButtonEl>('cr-icon-button'),
    ).find((btn) => btn.label === 'Agregar carga familiar');
    expect(incrementBtn).toBeDefined();
    act(() => {
      incrementBtn?.dispatchEvent(new CustomEvent('cr-click', { bubbles: true }));
    });
    expect(depInput.value).toBe('1');
    expect(depInput.error).toBe('');
    expect(screen.getByText(/Total rebajas: 20 UT · Bs\. 860,00/)).toBeInTheDocument();
  });

  it('supports Bs and USD credit inputs and sums total applicable credits', () => {
    const { container } = render(<Harness />);

    // Enter direct Bs withholdings
    dispatchCrInput(container, 'withholdings-amount', '2.000,00');

    // Switch advances to USD and enter 10 USD (650 Bs at 65 Bs/USD)
    const advancesCurrency = Array.from(
      container.querySelectorAll<CrSegmentedEl>('cr-segmented-control'),
    ).find((el) => el.label === 'Moneda para Anticipos pagados / declaración estimada');
    expect(advancesCurrency).toBeDefined();
    act(() => {
      advancesCurrency?.dispatchEvent(
        new CustomEvent('cr-change', { detail: { value: 'USD' }, bubbles: true }),
      );
    });

    dispatchCrInput(container, 'advances-amount', '10');
    expect(screen.getByText(/Bs\. 2\.650,00/)).toBeInTheDocument();
  });

  it('reveals optional gross income field via cr-switch and warns when gross < net', () => {
    const { container } = render(<Harness annualNetEnrichmentBs={100000} />);

    expect(
      Array.from(container.querySelectorAll<CrInputEl>('cr-input')).find(
        (el) => el.name === 'grossIncomeOverride-amount',
      ),
    ).toBeUndefined();

    const toggle = container.querySelector<CrSwitchEl>('cr-switch');
    expect(toggle).not.toBeNull();
    act(() => {
      toggle?.dispatchEvent(
        new CustomEvent('cr-change', { detail: { checked: true }, bubbles: true }),
      );
    });

    dispatchCrInput(container, 'grossIncomeOverride-amount', '50000');
    expect(screen.getByText(/es inferior al enriquecimiento neto anual/i)).toBeInTheDocument();
  });
});
