import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { type BcvRateSeries, getLatestBcvRate } from '../domain/bcv-rates';
import { createDefaultFiscalParameters } from '../domain/fiscal-parameters';
import { createInitialIncomeState } from '../domain/income';
import type { BcvSyncStatus } from '../hooks/useBcvRates';
import { useIncomeEntries } from '../hooks/useIncomeEntries';
import { IncomeSection } from './IncomeSection';

const SAMPLE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-17T12:00:00.000Z',
  points: [
    { date: '2026-03-13', rateBs: 64.5 }, // Friday
    { date: '2026-03-17', rateBs: 65.0 }, // Tuesday
  ],
};

interface HarnessProps {
  bcvSeries?: BcvRateSeries | null;
  bcvStatus?: BcvSyncStatus;
  bcvNoticeMessage?: string | null;
  onRefreshBcv?: () => void;
}

function IncomeSectionHarness({
  bcvSeries = SAMPLE_BCV_SERIES,
  bcvStatus = 'ready',
  bcvNoticeMessage = null,
  onRefreshBcv = vi.fn(),
}: HarnessProps) {
  const fiscalParameters = createDefaultFiscalParameters();
  const income = useIncomeEntries(
    bcvSeries,
    fiscalParameters,
    createInitialIncomeState('2026-03-17'),
  );

  return (
    <IncomeSection
      fiscalParameters={fiscalParameters}
      bcvStatus={bcvStatus}
      latestBcvRate={getLatestBcvRate(bcvSeries)}
      bcvNoticeMessage={bcvNoticeMessage}
      onRefreshBcv={onRefreshBcv}
      incomeState={income.state}
      incomeSummary={income.summary}
      onChangeMode={income.setMode}
      onChangeGlobalRate={income.setGlobalReferenceRate}
      onRevertGlobalRate={income.revertGlobalReferenceRate}
      onUpdateLumpSum={income.updateLumpSum}
      onRevertLumpSumRate={income.revertLumpSumRate}
      onAddEntry={income.addEntry}
      onUpdateEntry={income.updateEntry}
      onRevertEntryRate={income.revertEntryRateToBcv}
      onDuplicateEntry={income.duplicateEntry}
      onRemoveEntry={income.removeEntry}
    />
  );
}

type CrInputElement = HTMLElement & {
  name?: string;
  value?: string;
  error?: string;
};

type CrSegmentedElement = HTMLElement & {
  label?: string;
  value?: string;
};

function findCrInput(container: HTMLElement, name: string): CrInputElement {
  const input = Array.from(container.querySelectorAll<CrInputElement>('cr-input')).find(
    (el) => el.name === name,
  );
  expect(input, `Expected cr-input[name="${name}"]`).toBeDefined();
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

function dispatchCrSegmentChange(container: HTMLElement, label: string, value: string) {
  const segment = Array.from(
    container.querySelectorAll<CrSegmentedElement>('cr-segmented-control'),
  ).find((el) => el.label === label || el.getAttribute('label') === label);
  expect(segment, `Expected cr-segmented-control[label="${label}"]`).toBeDefined();
  act(() => {
    segment?.dispatchEvent(
      new CustomEvent('cr-change', {
        detail: { value },
        bubbles: true,
        composed: true,
      }),
    );
  });
}

describe('IncomeSection', () => {
  it('renders Quick Lump-Sum mode, computes Bs/UT/USD KPIs, and supports USD manual override + revert', () => {
    const { container } = render(<IncomeSectionHarness />);

    expect(screen.getByText('¿Cuánto ingresaste en el año?')).toBeInTheDocument();
    expect(screen.getByText(/Tasa BCV:/)).toBeInTheDocument();
    expect(screen.getByText(/17\/03\/2026/)).toBeInTheDocument();

    // Empty state hides zero totals strip
    expect(screen.queryByTestId('income-total-bs')).toBeNull();

    // Enter lump-sum Bs amount
    dispatchCrInput(container, 'lumpSumAmount', '43.000,00');

    expect(screen.getByTestId('income-total-bs')).toHaveTextContent('Bs. 43.000,00');
    expect(screen.getByTestId('income-total-ut')).toHaveTextContent('1.000 UT');
    expect(screen.getByTestId('income-total-usd')).toHaveTextContent('USD 661,54');

    // Switch lump-sum currency to USD -> shows BCV rate and badge
    dispatchCrSegmentChange(container, 'Moneda del monto anual', 'USD');
    dispatchCrInput(container, 'lumpSumAmount', '100');
    expect(screen.getByText(/BCV oficial · 17\/03\/2026/)).toBeInTheDocument();
    expect(screen.getByTestId('income-total-bs')).toHaveTextContent('Bs. 6.500,00');

    // Override lump-sum rate manually -> shows Tasa manual badge and Revertir a BCV button
    dispatchCrInput(container, 'lumpSumRate', '70');
    expect(screen.getByText('Tasa manual')).toBeInTheDocument();
    expect(screen.getByTestId('income-total-bs')).toHaveTextContent('Bs. 7.000,00');

    const revertButton = screen.getByText('Revertir a BCV');
    act(() => {
      revertButton.dispatchEvent(new CustomEvent('cr-click', { bubbles: true, composed: true }));
    });
    expect(screen.getByTestId('income-total-bs')).toHaveTextContent('Bs. 6.500,00');
  });

  it('switches to Itemized mode, displays prior-business-day badge on weekends, and validates invalid inputs', () => {
    const { container } = render(<IncomeSectionHarness />);

    dispatchCrSegmentChange(container, 'Modo de carga de ingresos', 'itemized');

    // Switch entry 0 to USD on a Saturday (2026-03-14 -> prior Friday 2026-03-13 @ 64.5)
    dispatchCrSegmentChange(container, 'Moneda del ingreso 1', 'USD');
    const dateInput = container.querySelector<HTMLInputElement>('input[name="entry-0-date"]');
    expect(dateInput).not.toBeNull();
    if (dateInput) {
      fireEvent.change(dateInput, { target: { value: '2026-03-14' } });
    }
    dispatchCrInput(container, 'entry-0-amount', '200');

    expect(screen.getByText('BCV día hábil anterior · 13/03/2026')).toBeInTheDocument();
    expect(screen.getByTestId('income-total-bs')).toHaveTextContent('Bs. 12.900,00');

    // Negative amount shows inline error without breaking totals
    const amountInput = dispatchCrInput(container, 'entry-0-amount', '-50');
    expect(amountInput.error).toMatch(/negativo/i);
  });

  it('displays discreet non-blocking warning when BCV lookup is offline', () => {
    render(
      <IncomeSectionHarness
        bcvSeries={null}
        bcvStatus="offline"
        bcvNoticeMessage="No se pudieron consultar las tasas oficiales del BCV en este momento."
      />,
    );

    expect(screen.getByText('Sin conexión BCV')).toBeInTheDocument();
    expect(
      screen.getByText(/No se pudieron consultar las tasas oficiales del BCV/i),
    ).toBeInTheDocument();
  });
});
