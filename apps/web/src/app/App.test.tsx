import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAgent } from '@ui-sdk/react/agent';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCalculatorStore } from '../core/store';
import { App } from './App';

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
}

describe('ISLR Calculator App (focused progressive disclosure)', () => {
  beforeEach(() => {
    localStorage.clear();
    useCalculatorStore.getState().resetDraft();
    useCalculatorStore.setState({ scenarios: [], theme: 'light' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes('bcv-rates-snapshot.json')) {
          return new Response(
            JSON.stringify({
              updatedAt: '2026-03-06',
              rates: [
                { date: '2026-01-30', currency: 'USD', rateBs: 334.25 },
                { date: '2026-03-06', currency: 'USD', rateBs: 372.45 },
                { date: '2026-03-06', currency: 'EUR', rateBs: 402.45 },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes('/historicos/')) {
          const isEuro = url.includes('/euros/');
          return new Response(
            JSON.stringify([{ fecha: '2026-03-06', promedio: isEuro ? 402.45 : 372.45 }]),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            promedio: url.includes('/euros/') ? 402.45 : 372.45,
            fechaActualizacion: '2026-03-06T18:00:00.000Z',
          }),
          { status: 200 },
        );
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts focused on income and reveals result, customization, and breakdown progressively', async () => {
    const user = userEvent.setup();
    renderApp();

    await waitFor(() => {
      expect(screen.getAllByText(/372,45/).length).toBeGreaterThan(0);
    });

    expect(screen.queryByTestId('final-outcome-bs')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ver cómo se calculó/i })).not.toBeInTheDocument();

    const incomeInput = screen.getByLabelText('Monto de ingreso anual');
    await user.type(incomeInput, '30000');
    expect(useCalculatorStore.getState().draft.lumpSumIncome.amount).toBe('30000');
    await user.tab();
    expect(incomeInput).toHaveValue('30.000');

    await waitFor(() => {
      expect(screen.getByTestId('final-outcome-bs')).toBeInTheDocument();
    });
    expect(screen.getByTestId('final-outcome-bs').textContent).not.toContain('0,00');
    expect(screen.getByText('Declaración obligatoria')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Ver cómo se calculó/i }));
    const stepsPanel = screen.getByRole('tabpanel');
    expect(within(stepsPanel).getByText('Ingreso neto')).toBeInTheDocument();
    expect(within(stepsPanel).getByText('Base gravable')).toBeInTheDocument();
    expect(within(stepsPanel).getByText('Saldo a pagar')).toBeInTheDocument();
    expect(within(stepsPanel).queryByText('Retenciones y créditos')).not.toBeInTheDocument();
    expect(within(stepsPanel).getAllByText(/Bs\./).length).toBeGreaterThan(0);

    await user.click(within(stepsPanel).getByRole('radio', { name: 'UT' }));
    expect(within(stepsPanel).getAllByText(/UT/).length).toBeGreaterThan(0);

    await user.click(within(stepsPanel).getByRole('radio', { name: 'USD' }));
    expect(within(stepsPanel).getAllByText(/\$/).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('tab', { name: 'Tarifa N° 1' }));
    expect(within(screen.getByRole('tabpanel')).getByText('Sustraendo')).toBeInTheDocument();
    expect(within(screen.getByRole('tabpanel')).getAllByRole('meter').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Personalizar y reducir impuesto/i }));
    expect(screen.getByRole('tab', { name: 'Créditos' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Desgravámenes' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Avanzado' })).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /Ajustar tasa BCV o ingresos brutos \(Art\. 57\)/i }),
    );

    const grossSwitch = screen.getByRole('switch', {
      name: 'Especificar ingresos brutos anuales distintos (Art. 57)',
    });
    grossSwitch.focus();
    await user.keyboard(' ');
    expect(grossSwitch).toHaveAttribute('aria-checked', 'true');
    const grossInput = screen.getByLabelText('Monto: Ingresos brutos anuales (Art. 57)');
    expect(grossInput).toBeInTheDocument();
    await user.type(grossInput, '12000');
    await user.tab();
    expect(grossInput).toHaveValue('12.000');
    expect(useCalculatorStore.getState().draft.annualGrossIncomeOverride.amount).toBe('12000');
  });

  it('supports Art. 31 dependent labor income mode with exclusions breakdown', async () => {
    const user = userEvent.setup();
    renderApp();

    await waitFor(() => {
      expect(screen.getAllByText(/372,45/).length).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('radio', { name: 'Sueldo' }));
    expect(useCalculatorStore.getState().draft.incomeMode).toBe('labor');

    const regularInput = screen.getByLabelText('Monto: Remuneración regular y permanente');
    await user.type(regularInput, '5000000');
    await user.type(
      screen.getByLabelText('Monto: Percepciones accidentales o no permanentes'),
      '2000000',
    );
    await user.type(
      screen.getByLabelText('Monto: Aguinaldos y bonificaciones de fin de año'),
      '1000000',
    );

    await waitFor(() => {
      expect(screen.getByTestId('final-outcome-bs')).toBeInTheDocument();
    });
    expect(screen.getByText('Enriquecimiento neto laboral')).toBeInTheDocument();
    expect(useCalculatorStore.getState().draft.laborIncome.regular.amount).toBe('5000000');
  });

  it('supports monthly quick presets, avoids duplicate income controls, and undoes scenario deletion', async () => {
    const user = userEvent.setup();
    renderApp();

    await waitFor(() => {
      expect(screen.getAllByText(/372,45/).length).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: '$800/mes' }));
    expect(useCalculatorStore.getState().draft.lumpSumIncome.amount).toBe('9600');
    expect(screen.getByTestId('final-outcome-bs')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Por pagos' }));
    await user.click(screen.getByRole('button', { name: /Personalizar y reducir impuesto/i }));
    expect(screen.queryByRole('tab', { name: 'Avanzado' })).not.toBeInTheDocument();
    expect(screen.getAllByLabelText('Monto del pago')).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: /Ingresos brutos distintos \(Art\. 57\)/i }),
    ).toBeInTheDocument();

    const entryAmountInput = screen.getByLabelText('Monto del pago');
    await user.type(entryAmountInput, '1500');
    await user.type(screen.getByLabelText('Concepto del pago'), 'Salario enero');
    expect(entryAmountInput).toHaveValue('1.500');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(screen.getByText('Salario enero')).toBeInTheDocument();
    expect(useCalculatorStore.getState().draft.incomeEntries).toHaveLength(1);
    expect(useCalculatorStore.getState().draft.incomeEntries[0]?.amount).toBe('1500');

    await user.click(screen.getByRole('button', { name: 'Duplicar Salario enero' }));
    expect(useCalculatorStore.getState().draft.incomeEntries).toHaveLength(2);

    const [firstEditButton] = screen.getAllByRole('button', { name: 'Editar Salario enero' });
    expect(firstEditButton).toBeDefined();
    if (firstEditButton) {
      await user.click(firstEditButton);
    }
    const editAmountInput = screen.getByLabelText('Monto del pago');
    await user.clear(editAmountInput);
    await user.type(editAmountInput, '650');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(useCalculatorStore.getState().draft.incomeEntries[0]?.amount).toBe('650');

    const deleteButtons = screen.getAllByRole('button', { name: 'Eliminar Salario enero' });
    const secondDeleteButton = deleteButtons[1];
    expect(secondDeleteButton).toBeDefined();
    if (secondDeleteButton) {
      await user.click(secondDeleteButton);
    }
    expect(useCalculatorStore.getState().draft.incomeEntries).toHaveLength(1);

    const undoEntryButton = await screen.findByRole('button', { name: 'Deshacer' });
    await user.click(undoEntryButton);
    expect(useCalculatorStore.getState().draft.incomeEntries).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Escenarios guardados' }));
    const nameInput = screen.getByLabelText('Nombre del escenario');
    await user.type(nameInput, 'Freelance 800');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByText('Freelance 800')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Eliminar escenario Freelance 800' }));
    expect(useCalculatorStore.getState().scenarios).toHaveLength(0);

    const undoScenarioButton = await screen.findByRole('button', { name: 'Deshacer' });
    await user.click(undoScenarioButton);
    expect(useCalculatorStore.getState().scenarios).toHaveLength(1);
    expect(useCalculatorStore.getState().scenarios[0]?.name).toBe('Freelance 800');

    await user.click(screen.getByRole('button', { name: 'Cerrar Escenarios guardados' }));
    await user.click(screen.getByRole('button', { name: 'Parámetros fiscales y tasa BCV' }));
    const globalRateInput = await screen.findByLabelText('Tasa global USD/Bs manual (opcional)');
    expect(
      screen.getByRole('button', { name: 'Aumentar Tasa global USD/Bs manual (opcional)' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Disminuir Tasa global USD/Bs manual (opcional)' }),
    ).toBeInTheDocument();
    await user.type(globalRateInput, 'abc410.1234');
    await user.tab();
    expect(useCalculatorStore.getState().draft.globalManualRate).toBe('410.1234');

    await user.clear(globalRateInput);
    await user.tab();
    expect(useCalculatorStore.getState().draft.globalManualRate).toBe('');

    const paramsDrawer = screen.getByRole('dialog', { name: 'Parámetros fiscales y tasa BCV' });
    expect(within(paramsDrawer).getByLabelText('Ejercicio fiscal')).toBeInTheDocument();
    const utInput = within(paramsDrawer).getByLabelText('Unidad Tributaria (Bs.)');
    expect(utInput).toBeInTheDocument();
    expect(
      within(paramsDrawer).queryByLabelText('Desgravamen único (Art. 60)'),
    ).not.toBeInTheDocument();

    const legalRefTrigger = within(paramsDrawer).getByRole('button', {
      name: /Base legal vigente/i,
    });
    expect(legalRefTrigger).toHaveAttribute('aria-expanded', 'false');

    await user.tripleClick(utInput);
    await user.keyboard('50');
    await user.tab();
    expect(useCalculatorStore.getState().draft.fiscalParameters?.utValueBs).toBe(50);

    await user.click(legalRefTrigger);
    expect(legalRefTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(
      within(paramsDrawer).getByText('Tramo exento / desgravamen único · Art. 58'),
    ).toBeInTheDocument();
    expect(within(paramsDrawer).getByText('Tope salud catastrófica · Art. 57')).toBeInTheDocument();
    expect(within(paramsDrawer).getAllByText(/420\.000,00/).length).toBeGreaterThan(0);
  });

  it('keeps every visible control named and allows agents to act through closed sections and confirm reset', async () => {
    let approveDestructive = false;
    const agent = createAgent({
      allow: (step) => !step.confirm || approveDestructive,
    });

    renderApp();

    await waitFor(() => {
      expect(screen.getAllByText(/372,45/).length).toBeGreaterThan(0);
    });

    const components = agent
      .snapshot()
      .filter(
        (entry) => !entry.offPage && entry.component !== 'more' && entry.component !== 'closed',
      );

    for (const entry of components) {
      expect(entry.label, `${entry.component} ${entry.ref} has no accessible name`).toBeTruthy();
    }

    const labels = components.map((entry) => entry.label);
    for (const expected of [
      'Monto de ingreso anual',
      'Moneda del ingreso anual',
      'Frecuencia del ingreso',
    ]) {
      expect(labels, `${expected} is missing from agent snapshot`).toContain(expected);
    }

    const updateResult = await agent.act({
      steps: [
        { ref: 'Monto de ingreso anual', action: 'setValue', args: ['2000'] },
        { ref: 'Régimen de desgravámenes', action: 'setValue', args: ['Único (Art. 58)'] },
      ],
    });
    expect(updateResult.ok, updateResult.error?.message).toBe(true);
    expect(useCalculatorStore.getState().draft.lumpSumIncome.amount).toBe('2000');
    expect(useCalculatorStore.getState().draft.deductions.regimeSelection).toBe('single');

    const resetSteps = {
      steps: [
        {
          ref: 'Reiniciar calculadora',
          action: 'press',
          args: ['Sí, reiniciar todo'],
        },
      ],
    };

    const refused = await agent.act(resetSteps);
    expect(refused.ok).toBe(false);
    expect(useCalculatorStore.getState().draft.lumpSumIncome.amount).toBe('2000');

    approveDestructive = true;
    const confirmed = await agent.act(resetSteps);
    expect(confirmed.ok, confirmed.error?.message).toBe(true);
    expect(useCalculatorStore.getState().draft.lumpSumIncome.amount).toBe('');

    const switchToEntries = await agent.act({
      steps: [{ ref: 'Frecuencia del ingreso', action: 'setValue', args: ['Por pagos'] }],
    });
    expect(switchToEntries.ok, switchToEntries.error?.message).toBe(true);
    const entriesComponents = agent
      .snapshot()
      .filter(
        (entry) => !entry.offPage && entry.component !== 'more' && entry.component !== 'closed',
      );
    for (const entry of entriesComponents) {
      expect(entry.label, `${entry.component} ${entry.ref} has no accessible name`).toBeTruthy();
    }
  });

  it('syncs monthly input on external draft changes, opens breakdown by default on desktop, and disables reset when empty', async () => {
    const originalMatchMedia = window.matchMedia;
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('min-width: 1024px'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );

    try {
      const user = userEvent.setup();
      renderApp();

      await waitFor(() => {
        expect(screen.getAllByText(/372,45/).length).toBeGreaterThan(0);
      });

      const resetButton = screen.getByRole('button', { name: 'Reiniciar calculadora' });
      expect(resetButton).toBeDisabled();

      await user.click(screen.getByRole('button', { name: '$800/mes' }));
      expect(resetButton).toBeEnabled();
      expect(screen.getByLabelText('Monto de ingreso anual')).toHaveValue('800');

      // Breakdown is open by default on desktop (>= 1024px)
      expect(screen.getByText('Ingreso neto')).toBeInTheDocument();

      // Save scenario, change income, then reload scenario while staying in monthly mode
      await user.click(screen.getByRole('button', { name: 'Escenarios guardados' }));
      await user.type(screen.getByLabelText('Nombre del escenario'), 'Base 800');
      await user.click(screen.getByRole('button', { name: 'Guardar' }));
      await user.click(screen.getByRole('button', { name: 'Cerrar Escenarios guardados' }));

      await user.click(screen.getByRole('button', { name: 'Limpiar monto de ingreso' }));
      expect(screen.getByLabelText('Monto de ingreso anual')).toHaveValue('');

      await user.click(screen.getByRole('button', { name: 'Escenarios guardados' }));
      await user.click(screen.getByRole('button', { name: 'Cargar' }));
      expect(screen.getByLabelText('Monto de ingreso anual')).toHaveValue('800');
    } finally {
      vi.stubGlobal('matchMedia', originalMatchMedia);
    }
  });
});
