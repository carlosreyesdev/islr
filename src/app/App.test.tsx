import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultFiscalParameters } from '../domain/fiscal-parameters';
import { consolidateIncome, createInitialIncomeState } from '../domain/income';
import {
  createInitialItemizedDeductionsDraft,
  resolveItemizedDeductions,
} from '../domain/itemized-deductions';
import { encodeSharePayload } from '../domain/share-codec';
import { buildSimulationSnapshot, SIMULATION_SCHEMA_VERSION } from '../domain/simulation';
import { createInitialTaxAdjustmentsDraft } from '../domain/tax-adjustments';
import {
  readDraftEnvelope,
  SIMULATION_DRAFT_STORAGE_KEY,
  SIMULATION_HISTORY_STORAGE_KEY,
  writeDraftEnvelope,
} from '../services/simulation-storage';
import { THEME_STORAGE_KEY } from '../services/theme';
import { App } from './App';
import { DEFAULT_FISCAL_YEAR } from './constants';

function dispatchDropdownSelect(container: HTMLElement, value: string) {
  const dropdown = container.querySelector('[data-testid="simulation-menu"]');
  expect(dropdown).not.toBeNull();
  act(() => {
    dropdown?.dispatchEvent(
      new CustomEvent('cr-select', { detail: { value }, bubbles: true, composed: true }),
    );
  });
}

describe('App shell', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('renders semantic landmarks, clean empty state, fiscal year trigger, and SENIAT disclaimer', () => {
    render(<App />);

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();

    expect(screen.getByRole('banner')).toHaveTextContent('Calculadora ISLR Venezuela');
    expect(screen.getByText('¿Cuánto ingresaste en el año?')).toBeInTheDocument();
    expect(screen.getByTestId('fiscal-params-trigger')).toHaveTextContent(
      String(DEFAULT_FISCAL_YEAR),
    );

    // Empty state hides heavy result card, breakdown panel, and mobile sticky bar
    expect(screen.getByTestId('empty-income-prompt')).toBeInTheDocument();
    expect(screen.queryByTestId('tax-result-summary-card')).toBeNull();
    expect(screen.queryByTestId('panel-breakdown')).toBeNull();
    expect(screen.queryByTestId('mobile-sticky-summary-bar')).toBeNull();

    // Optional cr-accordion-item panels start collapsed
    expect((screen.getByTestId('panel-deductions') as HTMLElement & { open?: boolean }).open).toBe(
      false,
    );
    expect((screen.getByTestId('panel-rebates') as HTMLElement & { open?: boolean }).open).toBe(
      false,
    );

    const disclaimer = screen.getByText(/portal del SENIAT/i);
    expect(disclaimer).toBeInTheDocument();
    expect(disclaimer.textContent).toMatch(/Tarifa N° 1/);
    expect(disclaimer.textContent).toMatch(/referencial/i);
  });

  it('defaults to light theme on first visit and toggles to dark while persisting to localStorage', () => {
    const { container } = render(<App />);

    const toggleButton = container.querySelector('cr-icon-button');
    expect(toggleButton).not.toBeNull();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(toggleButton?.getAttribute('label') ?? toggleButton?.label).toBe(
      'Cambiar a modo oscuro',
    );

    act(() => {
      toggleButton?.dispatchEvent(new CustomEvent('cr-click', { bubbles: true, composed: true }));
    });

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(toggleButton?.getAttribute('label') ?? toggleButton?.label).toBe('Cambiar a modo claro');
  });

  it('continues toggling in memory without throwing when localStorage fails', () => {
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });

    try {
      const { container } = render(<App />);
      const toggleButton = container.querySelector('cr-icon-button');
      expect(document.documentElement.dataset.theme).toBe('light');

      expect(() => {
        act(() => {
          toggleButton?.dispatchEvent(
            new CustomEvent('cr-click', { bubbles: true, composed: true }),
          );
        });
      }).not.toThrow();

      expect(document.documentElement.dataset.theme).toBe('dark');
    } finally {
      getItemSpy.mockRestore();
      setItemSpy.mockRestore();
    }
  });

  it('reveals result card on income input, expands collapsible deductions, and updates result reactively on regime switch', () => {
    const { container } = render(<App />);

    const lumpSumInput = Array.from(
      container.querySelectorAll<HTMLElement & { name?: string }>('cr-input'),
    ).find((el) => el.name === 'lumpSumAmount');
    expect(lumpSumInput).toBeDefined();

    act(() => {
      lumpSumInput?.dispatchEvent(
        new CustomEvent('cr-input', { detail: { value: '119.282,00' }, bubbles: true }),
      );
    });

    // Result card & breakdown panel appear
    const summaryCard = screen.getByTestId('tax-result-summary-card');
    expect(summaryCard).toHaveTextContent('Bs. 6.665,00');
    expect((screen.getByTestId('panel-breakdown') as HTMLElement & { open?: boolean }).open).toBe(
      false,
    );

    // Expand Gastos deducibles cr-accordion-item
    const deductionsPanel = screen.getByTestId('panel-deductions');
    act(() => {
      deductionsPanel.dispatchEvent(
        new CustomEvent('cr-toggle', { detail: { open: true }, bubbles: true, composed: true }),
      );
    });

    const educationInput = Array.from(
      container.querySelectorAll<HTMLElement & { name?: string }>('cr-input'),
    ).find((el) => el.name === 'education-amount');
    expect(educationInput).toBeDefined();

    // 1,274 UT = Bs. 54.782,00 -> Auto picks Itemized (tax Bs. 4.085,00)
    act(() => {
      educationInput?.dispatchEvent(
        new CustomEvent('cr-input', { detail: { value: '54.782,00' }, bubbles: true }),
      );
    });

    expect(summaryCard).toHaveTextContent('Gastos deducibles (detallado)');
    expect(summaryCard).toHaveTextContent('Bs. 4.085,00');

    // Switch regime selector manually to Single -> updates summary card immediately to Bs. 6.665,00
    const regimeControl = Array.from(
      container.querySelectorAll<HTMLElement & { label?: string }>('cr-segmented-control'),
    ).find((el) => el.label === 'Régimen de desgravamen');
    expect(regimeControl).toBeDefined();

    act(() => {
      regimeControl?.dispatchEvent(
        new CustomEvent('cr-change', { detail: { value: 'single' }, bubbles: true }),
      );
    });

    expect(summaryCard).toHaveTextContent('Desgravamen único');
    expect(summaryCard).toHaveTextContent('Bs. 6.665,00');

    // Clicking "Ver desglose completo" expands breakdown cr-accordion-item
    act(() => {
      screen
        .getByTestId('result-breakdown-link')
        .dispatchEvent(new CustomEvent('cr-click', { bubbles: true, composed: true }));
    });
    expect((screen.getByTestId('panel-breakdown') as HTMLElement & { open?: boolean }).open).toBe(
      true,
    );
    expect(screen.getByTestId('tax-breakdown-section')).toBeInTheDocument();
  });

  it('auto-saves active working draft and restores full calculator state on remount', () => {
    vi.useFakeTimers();
    try {
      const { container, unmount } = render(<App />);

      const lumpSumInput = Array.from(
        container.querySelectorAll<HTMLElement & { name?: string }>('cr-input'),
      ).find((el) => el.name === 'lumpSumAmount');
      expect(lumpSumInput).toBeDefined();

      act(() => {
        lumpSumInput?.dispatchEvent(
          new CustomEvent('cr-input', { detail: { value: '119.282,00' }, bubbles: true }),
        );
      });

      act(() => {
        vi.advanceTimersByTime(350);
      });

      expect(window.localStorage.getItem(SIMULATION_DRAFT_STORAGE_KEY)).not.toBeNull();
      unmount();

      // Remount App (simulates full page reload)
      render(<App />);
      const summaryCard = screen.getByTestId('tax-result-summary-card');
      expect(summaryCard).toHaveTextContent('Bs. 6.665,00');
    } finally {
      vi.useRealTimers();
    }
  });

  it('saves, loads, and resets simulations via header dropdown while preserving saved history', () => {
    const { container } = render(<App />);

    const findCrButton = (root: ParentNode, label: string) =>
      Array.from(root.querySelectorAll('cr-button')).find((el) => el.textContent?.trim() === label);

    const lumpSumInput = Array.from(
      container.querySelectorAll<HTMLElement & { name?: string }>('cr-input'),
    ).find((el) => el.name === 'lumpSumAmount');

    act(() => {
      lumpSumInput?.dispatchEvent(
        new CustomEvent('cr-input', { detail: { value: '119.282,00' }, bubbles: true }),
      );
    });

    // Open Save dialog via header menu & save with custom name
    dispatchDropdownSelect(container, 'save');

    const saveDialog = screen.getByTestId('save-simulation-dialog');
    const nameInput = saveDialog.querySelector('cr-input');
    act(() => {
      nameInput?.dispatchEvent(
        new CustomEvent('cr-input', { detail: { value: 'Mi Simulación 2026' }, bubbles: true }),
      );
    });
    act(() => {
      findCrButton(saveDialog, 'Guardar')?.dispatchEvent(
        new CustomEvent('cr-click', { bubbles: true, composed: true }),
      );
    });

    expect(screen.getByTestId('active-simulation-badge')).toHaveTextContent('Mi Simulación 2026');
    expect(screen.getByText('Historial (1)')).toBeInTheDocument();

    // Trigger Nueva simulación -> confirm in dialog -> clears active draft while preserving history
    dispatchDropdownSelect(container, 'reset');

    const resetDialog = screen.getByTestId('reset-simulation-dialog');
    act(() => {
      findCrButton(resetDialog, 'Limpiar simulación')?.dispatchEvent(
        new CustomEvent('cr-click', { bubbles: true, composed: true }),
      );
    });

    expect(screen.queryByTestId('tax-result-summary-card')).toBeNull();
    expect(screen.queryByTestId('active-simulation-badge')).toBeNull();
    expect(screen.getByText('Historial (1)')).toBeInTheDocument();

    // Open History drawer & load saved simulation back
    dispatchDropdownSelect(container, 'history');

    const drawer = screen.getByTestId('simulation-history-drawer');
    expect(drawer).toHaveTextContent('Mi Simulación 2026');
    act(() => {
      findCrButton(drawer, 'Cargar')?.dispatchEvent(
        new CustomEvent('cr-click', { bubbles: true, composed: true }),
      );
    });

    expect(screen.getByTestId('tax-result-summary-card')).toHaveTextContent('Bs. 6.665,00');
    expect(screen.getByTestId('active-simulation-badge')).toHaveTextContent('Mi Simulación 2026');
  });

  it('recovers cleanly with a Spanish warning notice when localStorage contains corrupted JSON', () => {
    window.localStorage.setItem(SIMULATION_DRAFT_STORAGE_KEY, '{invalid-json');
    window.localStorage.setItem(SIMULATION_HISTORY_STORAGE_KEY, '{also-invalid');

    render(<App />);

    const notice = screen.getByTestId('storage-recovery-notice');
    expect(notice).toBeInTheDocument();
    expect(notice).toHaveTextContent(/borrador local dañado/i);
    expect(notice).toHaveTextContent(/historial local/i);
  });

  it('hydrates a valid #s= shared URL in preview mode without overwriting prior draft and supports banner actions', () => {
    const makeSnapshot = (amountDraft: string) => {
      const fiscalParameters = createDefaultFiscalParameters();
      const income = createInitialIncomeState('2026-03-17');
      income.lumpSum.amountDraft = amountDraft;
      const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
      const adjustments = createInitialTaxAdjustmentsDraft();
      const incomeSummary = consolidateIncome(income, null, fiscalParameters);
      const resolvedDeductions = resolveItemizedDeductions(deductions, {
        bcvSeries: null,
        fiscalParameters,
        globalReferenceRateBs: null,
        globalReferenceRateDate: null,
      });
      return buildSimulationSnapshot({
        fiscalParameters,
        income,
        incomeSummary,
        deductions,
        resolvedDeductions,
        adjustments,
      });
    };

    // Seed prior personal local draft (Bs. 50.000,00)
    writeDraftEnvelope({
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      updatedAt: '2026-03-17T12:00:00Z',
      activeSimulationId: null,
      activeSimulationName: null,
      snapshot: makeSnapshot('50.000,00'),
    });

    // Navigate to shared URL (Bs. 119.282,00 -> Tax Bs. 6.665,00)
    const encoded = encodeSharePayload({
      snapshot: makeSnapshot('119.282,00'),
      name: 'Simulación Contador',
    });
    window.history.replaceState(null, '', `/${encoded.hash}`);

    render(<App />);

    const findCrButton = (root: ParentNode, label: string) =>
      Array.from(root.querySelectorAll('cr-button')).find((el) => el.textContent?.trim() === label);

    const banner = screen.getByTestId('shared-simulation-banner');
    expect(banner).toBeInTheDocument();
    expect(screen.getByTestId('active-simulation-badge')).toHaveTextContent('Simulación Contador');

    expect(screen.getByTestId('tax-result-summary-card')).toHaveTextContent('Bs. 6.665,00');

    // Prior local draft in localStorage must remain untouched
    expect(readDraftEnvelope().data?.snapshot.income.lumpSum.amountDraft).toBe('50.000,00');

    // Return to prior local draft
    act(() => {
      findCrButton(banner, 'Volver a mi borrador')?.dispatchEvent(
        new CustomEvent('cr-click', { bubbles: true, composed: true }),
      );
    });

    expect(screen.queryByTestId('shared-simulation-banner')).toBeNull();
    expect(window.location.hash).toBe('');
    expect(screen.getByTestId('tax-result-summary-card')).toHaveTextContent('Bs. 50.000,00');

    // Re-open shared URL via hashchange and adopt as local draft
    act(() => {
      window.location.hash = encoded.hash;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    const bannerAgain = screen.getByTestId('shared-simulation-banner');
    expect(bannerAgain).toBeInTheDocument();
    expect(screen.getByTestId('tax-result-summary-card')).toHaveTextContent('Bs. 6.665,00');

    act(() => {
      findCrButton(bannerAgain, 'Usar como mi borrador')?.dispatchEvent(
        new CustomEvent('cr-click', { bubbles: true, composed: true }),
      );
    });

    expect(screen.queryByTestId('shared-simulation-banner')).toBeNull();
    expect(window.location.hash).toBe('');
    expect(screen.getByTestId('simulation-feedback-notice')).toHaveTextContent(/adoptada/i);

    // Re-open shared URL and save to history
    act(() => {
      window.location.hash = encoded.hash;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    const bannerForSave = screen.getByTestId('shared-simulation-banner');
    act(() => {
      findCrButton(bannerForSave, 'Guardar en mi historial')?.dispatchEvent(
        new CustomEvent('cr-click', { bubbles: true, composed: true }),
      );
    });

    const saveDialog = screen.getByTestId('save-simulation-dialog');
    act(() => {
      findCrButton(saveDialog, 'Guardar')?.dispatchEvent(
        new CustomEvent('cr-click', { bubbles: true, composed: true }),
      );
    });

    expect(screen.queryByTestId('shared-simulation-banner')).toBeNull();
    expect(screen.getByText('Historial (1)')).toBeInTheDocument();
    expect(screen.getByTestId('active-simulation-badge')).toHaveTextContent('Simulación Contador');
  });

  it('recovers safely with a warning notice when opened with a malformed #s= hash', () => {
    window.history.replaceState(null, '', '/#s=1.corrupted!!!');

    render(<App />);

    expect(screen.queryByTestId('shared-simulation-banner')).toBeNull();
    const errorNotice = screen.getByTestId('share-error-notice');
    expect(errorNotice).toBeInTheDocument();
    expect(errorNotice).toHaveTextContent(/dañado|alterados|truncado/i);
    expect(window.location.hash).toBe('');
  });

  it('copies formatted summary to clipboard, opens ManualCopyDialog on permission denial, opens ShareSimulationDialog, and invokes window.print()', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window, 'isSecureContext', {
      writable: true,
      configurable: true,
      value: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      writable: true,
      configurable: true,
      value: { writeText },
    });
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    try {
      const { container } = render(<App />);

      // 1-click Copy summary success via header dropdown
      dispatchDropdownSelect(container, 'copy');

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('simulation-feedback-notice')).toHaveTextContent(
          'Resumen copiado al portapapeles.',
        );
      });
      expect(writeText.mock.calls[0]?.[0]).toContain(
        'RESUMEN DE CÁLCULO ISLR — VENEZUELA (TARIFA N° 1)',
      );

      // Permission denied -> opens ManualCopyDialog
      writeText.mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'));
      dispatchDropdownSelect(container, 'copy');

      await waitFor(() => {
        const manualDialog = screen.getByTestId('manual-copy-dialog') as HTMLElement & {
          open?: boolean;
        };
        expect(manualDialog.open).toBe(true);
      });

      // Open Share dialog -> generates #s=1. URL
      dispatchDropdownSelect(container, 'share');
      const shareDialog = screen.getByTestId('share-simulation-dialog') as HTMLElement & {
        open?: boolean;
      };
      expect(shareDialog.open).toBe(true);
      const shareTextarea = screen.getByTestId('share-url-textarea') as HTMLElement & {
        value?: string;
      };
      expect(shareTextarea.value).toContain('#s=1.');

      // Print / PDF invokes window.print()
      dispatchDropdownSelect(container, 'print');
      expect(printSpy).toHaveBeenCalledTimes(1);
    } finally {
      printSpy.mockRestore();
    }
  });

  it('provides focusable main landmark, live announcer, mobile sticky summary updates, and offline status indicator', () => {
    const onlineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);

    try {
      const { container } = render(<App />);

      const main = screen.getByRole('main');
      expect(main).toHaveAttribute('id', 'main-content');
      expect(main).toHaveAttribute('tabindex', '-1');

      const announcer = screen.getByTestId('live-announcer');
      expect(announcer).toHaveTextContent('');

      expect(screen.queryByTestId('offline-status-badge')).toBeNull();
      expect(screen.queryByTestId('mobile-sticky-summary-bar')).toBeNull();

      // Mobile sticky summary appears and updates reactively when income changes
      const lumpSumInput = Array.from(
        container.querySelectorAll<HTMLElement & { name?: string }>('cr-input'),
      ).find((el) => el.name === 'lumpSumAmount');

      act(() => {
        lumpSumInput?.dispatchEvent(
          new CustomEvent('cr-input', { detail: { value: '119.282,00' }, bubbles: true }),
        );
      });

      const mobileBar = screen.getByTestId('mobile-sticky-summary-bar');
      expect(mobileBar).toHaveTextContent('Bs. 6.665,00');

      // Browser transitions offline -> header badge and live announcer update without blocking
      act(() => {
        onlineSpy.mockReturnValue(false);
        window.dispatchEvent(new Event('offline'));
      });

      expect(screen.getByTestId('offline-status-badge')).toHaveTextContent('Sin conexión');
      expect(announcer.textContent).toMatch(/Sin conexión a internet/i);
    } finally {
      onlineSpy.mockRestore();
    }
  });
});
