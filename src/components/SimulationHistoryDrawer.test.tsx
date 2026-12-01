import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultFiscalParameters } from '../domain/fiscal-parameters';
import { consolidateIncome, createInitialIncomeState } from '../domain/income';
import {
  compareDeductionRegimes,
  createInitialItemizedDeductionsDraft,
  resolveItemizedDeductions,
} from '../domain/itemized-deductions';
import {
  buildSavedSimulationSummary,
  buildSimulationSnapshot,
  type SavedSimulation,
} from '../domain/simulation';
import { createInitialTaxAdjustmentsDraft } from '../domain/tax-adjustments';
import { SimulationHistoryDrawer } from './SimulationHistoryDrawer';

function makeSavedItem(overrides?: Partial<SavedSimulation>): SavedSimulation {
  const fiscalParameters = createDefaultFiscalParameters();
  const income = createInitialIncomeState('2026-03-17');
  income.lumpSum.amountDraft = '119282';
  const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
  const adjustments = createInitialTaxAdjustmentsDraft();

  const incomeSummary = consolidateIncome(income, null, fiscalParameters);
  const resolvedDeductions = resolveItemizedDeductions(deductions, {
    bcvSeries: null,
    fiscalParameters,
    globalReferenceRateBs: 66,
    globalReferenceRateDate: '2026-03-17',
  });
  const comparison = compareDeductionRegimes({
    fiscalParameters,
    annualNetEnrichmentBs: incomeSummary.totalIncomeBs,
    itemizedDeductions: resolvedDeductions,
    regimeSelection: deductions.regimeSelection,
    dependentCount: 0,
    credits: { withholdingsBs: 0, advancesBs: 0, priorCreditsBs: 0 },
    globalReferenceRateBs: 66,
  });

  const snapshot = buildSimulationSnapshot({
    fiscalParameters,
    income,
    incomeSummary,
    deductions,
    resolvedDeductions,
    adjustments,
  });
  const summary = buildSavedSimulationSummary(comparison.activeResult, incomeSummary);

  return {
    id: 'sim-1',
    name: 'Escenario Fiscal Base',
    createdAt: '2026-12-01T18:30:00.000Z',
    updatedAt: '2026-12-01T18:30:00.000Z',
    snapshot,
    summary,
    ...overrides,
  };
}

function clickCrButton(container: HTMLElement, text: string) {
  const button = Array.from(container.querySelectorAll('cr-button')).find(
    (el) => el.textContent?.trim() === text,
  );
  expect(button, `Expected cr-button "${text}"`).toBeDefined();
  act(() => {
    button?.dispatchEvent(new CustomEvent('cr-click', { bubbles: true, composed: true }));
  });
}

describe('SimulationHistoryDrawer', () => {
  it('renders local privacy notice and empty state CTA when no simulations exist', () => {
    const onRequestSave = vi.fn();
    const { container } = render(
      <SimulationHistoryDrawer
        open
        items={[]}
        activeSimulationId={null}
        onClose={vi.fn()}
        onRequestSave={onRequestSave}
        onLoad={vi.fn()}
        onRename={vi.fn(() => true)}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByTestId('history-privacy-notice')).toHaveTextContent(/localStorage/i);
    expect(screen.getByTestId('history-privacy-notice')).toHaveTextContent(/servidores externos/i);
    expect(screen.getByTestId('history-empty-state')).toBeInTheDocument();

    clickCrButton(container, 'Guardar simulación actual');
    expect(onRequestSave).toHaveBeenCalledTimes(1);
  });

  it('renders simulation cards and supports Load, inline Rename, Duplicate, and two-step Delete confirmation', () => {
    const itemPayable = makeSavedItem({ id: 'sim-1', name: 'Escenario A' });
    const itemCredit = makeSavedItem({
      id: 'sim-2',
      name: 'Escenario B',
      summary: {
        ...itemPayable.summary,
        outcome: 'tax-credit',
        taxPayableBs: 0,
        taxCreditBs: 1200,
        finalBalanceUsd: 18.18,
      },
    });

    const onLoad = vi.fn();
    const onRename = vi.fn(() => true);
    const onDuplicate = vi.fn();
    const onDelete = vi.fn();

    render(
      <SimulationHistoryDrawer
        open
        items={[itemPayable, itemCredit]}
        activeSimulationId="sim-1"
        onClose={vi.fn()}
        onRequestSave={vi.fn()}
        onLoad={onLoad}
        onRename={onRename}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
      />,
    );

    const cards = screen.getAllByTestId('history-item-card');
    expect(cards).toHaveLength(2);

    const [firstCard, secondCard] = cards;
    expect(firstCard).toBeDefined();
    expect(secondCard).toBeDefined();
    if (!firstCard || !secondCard) {
      return;
    }

    expect(firstCard).toHaveTextContent('Escenario A');
    expect(firstCard).toHaveTextContent('Activa');
    expect(firstCard).toHaveTextContent('01/12/2026 · 14:30');
    expect(firstCard).toHaveTextContent('Impuesto a pagar');
    expect(firstCard).toHaveTextContent('Bs. 6.665,00');

    expect(secondCard).toHaveTextContent('Escenario B');
    expect(secondCard).toHaveTextContent('Saldo a favor');
    expect(secondCard).toHaveTextContent('Bs. 1.200,00');

    // Load
    clickCrButton(firstCard, 'Cargar');
    expect(onLoad).toHaveBeenCalledWith('sim-1');

    // Duplicate
    clickCrButton(firstCard, 'Duplicar');
    expect(onDuplicate).toHaveBeenCalledWith('sim-1');

    // Inline Rename with validation & save
    clickCrButton(firstCard, 'Renombrar');
    const renameInput = firstCard.querySelector('cr-input') as
      | (HTMLElement & { name?: string; value?: string; label?: string })
      | null;
    expect(renameInput).not.toBeNull();
    expect(renameInput?.name).toBe('renameSimulation');
    expect(renameInput?.label).toBe('Nuevo nombre');

    act(() => {
      renameInput?.dispatchEvent(
        new CustomEvent('cr-input', {
          detail: { value: 'Escenario A Actualizado' },
          bubbles: true,
        }),
      );
    });
    clickCrButton(firstCard, 'Guardar nombre');
    expect(onRename).toHaveBeenCalledWith('sim-1', 'Escenario A Actualizado');

    // Two-step inline Delete confirmation
    clickCrButton(secondCard, 'Eliminar');
    expect(secondCard).toHaveTextContent('¿Eliminar esta simulación del historial?');
    expect(onDelete).not.toHaveBeenCalled();

    clickCrButton(secondCard, 'Confirmar eliminación');
    expect(onDelete).toHaveBeenCalledWith('sim-2');
  });
});
