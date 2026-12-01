import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useFiscalParameters } from '../hooks/useFiscalParameters';
import { FiscalParametersDrawer } from './FiscalParametersDrawer';
import { FiscalSummaryBar } from './FiscalSummaryBar';

function TestHarness() {
  const {
    parameters,
    draft,
    errors,
    hasErrors,
    isCustomized,
    setScalarField,
    setBracketField,
    restoreDefaults,
  } = useFiscalParameters();

  return (
    <div>
      <FiscalSummaryBar
        parameters={parameters}
        isCustomized={isCustomized}
        hasErrors={hasErrors}
        onOpenDrawer={() => {}}
        onRestoreDefaults={restoreDefaults}
      />
      <FiscalParametersDrawer
        open
        parameters={parameters}
        draft={draft}
        errors={errors}
        hasErrors={hasErrors}
        isCustomized={isCustomized}
        onClose={() => {}}
        onChangeScalar={setScalarField}
        onChangeBracket={setBracketField}
        onRestoreDefaults={restoreDefaults}
      />
    </div>
  );
}

type CrInputElement = HTMLElement & {
  name?: string;
  value?: string;
  error?: string;
  hint?: string;
};

function findCrInput(container: HTMLElement, name: string): CrInputElement {
  const input = Array.from(container.querySelectorAll<CrInputElement>('cr-input')).find(
    (el) => el.name === name,
  );
  expect(input, `Expected cr-input with name="${name}" to exist`).toBeDefined();
  return input as CrInputElement;
}

function dispatchCrInput(container: HTMLElement, name: string, value: string): CrInputElement {
  const input = findCrInput(container, name);
  act(() => {
    input.dispatchEvent(
      new CustomEvent('cr-input', {
        detail: { value },
        bubbles: true,
        composed: true,
      }),
    );
  });
  return input;
}

describe('FiscalParametersDrawer', () => {
  it('renders official Gazette reference, preloaded scalars, and all 8 Tarifa N° 1 brackets', () => {
    const { container } = render(<TestHarness />);

    expect(screen.getAllByText(/Gaceta Oficial N° 43\.140/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/02\/06\/2025/).length).toBeGreaterThan(0);
    expect(screen.getByText('Bs. 43,00')).toBeInTheDocument();
    expect(screen.getByText('774 UT · Bs. 33.282,00')).toBeInTheDocument();

    const utInput = findCrInput(container, 'utValueBs');
    const singleDeductionInput = findCrInput(container, 'singleDeductionUt');
    expect(utInput.value).toBe('43');
    expect(singleDeductionInput.value).toBe('774');

    for (let id = 1; id <= 8; id++) {
      expect(screen.getByText(`Tramo ${id}`)).toBeInTheDocument();
    }
    expect(screen.getByText('En adelante')).toBeInTheDocument();
  });

  it('reactively updates Bs equivalents and shows custom parameters indicator on valid edits', () => {
    const { container } = render(<TestHarness />);

    dispatchCrInput(container, 'utValueBs', '50');

    expect(screen.getByText('Bs. 50,00')).toBeInTheDocument();
    expect(screen.getByText('774 UT · Bs. 38.700,00')).toBeInTheDocument();
    expect(screen.getByText('Parámetros personalizados')).toBeInTheDocument();
  });

  it('displays inline validation errors without emitting NaN or Infinity', () => {
    const { container } = render(<TestHarness />);

    const utInput = dispatchCrInput(container, 'utValueBs', '0');
    expect(utInput.error).toMatch(/mayor a 0/i);

    const rateInput = dispatchCrInput(container, 'bracket-1-rate', '120');
    expect(rateInput.error).toMatch(/entre 0% y 100%/i);

    const upperInput = dispatchCrInput(container, 'bracket-2-upper', '800');
    expect(upperInput.error).toMatch(/mayor al límite inferior/i);

    expect(screen.getByText('Valores con error')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN|Infinity/);
    expect(screen.getByText('Bs. 43,00')).toBeInTheDocument();
  });

  it('restores official defaults and clears custom indicator and errors', () => {
    const { container } = render(<TestHarness />);

    dispatchCrInput(container, 'utValueBs', '50');
    expect(screen.getByText('Bs. 50,00')).toBeInTheDocument();
    expect(screen.getByText('Parámetros personalizados')).toBeInTheDocument();

    const restoreBtn = screen.getByText('Restaurar valores oficiales').closest('cr-button');
    expect(restoreBtn).not.toBeNull();
    act(() => {
      restoreBtn?.dispatchEvent(new CustomEvent('cr-click', { bubbles: true, composed: true }));
    });

    expect(screen.getByText('Bs. 43,00')).toBeInTheDocument();
    expect(screen.getByText('774 UT · Bs. 33.282,00')).toBeInTheDocument();
    expect(screen.getByText('Valores oficiales')).toBeInTheDocument();
    expect(screen.queryByText('Parámetros personalizados')).not.toBeInTheDocument();
  });
});
