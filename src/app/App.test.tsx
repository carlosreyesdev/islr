import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_STORAGE_KEY } from '../services/theme';
import { App } from './App';
import { DEFAULT_FISCAL_YEAR } from './constants';

function installMatchMedia(initialLight: boolean) {
  let matches = initialLight;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();

  const mediaQueryList = {
    get matches() {
      return matches;
    },
    media: '(prefers-color-scheme: light)',
    onchange: null,
    addEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
      if (type === 'change' && typeof listener === 'function') {
        listeners.add(listener as (event: MediaQueryListEvent) => void);
      }
    }),
    removeEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
      if (type === 'change' && typeof listener === 'function') {
        listeners.delete(listener as (event: MediaQueryListEvent) => void);
      }
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList;

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn(() => mediaQueryList),
  });

  return {
    emitChange(nextLight: boolean) {
      matches = nextLight;
      const event = { matches: nextLight, media: mediaQueryList.media } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(event);
      }
    },
  };
}

describe('App shell', () => {
  beforeEach(() => {
    window.localStorage.clear();
    installMatchMedia(false);
  });

  it('renders semantic landmarks, Spanish title, fiscal year badge, and SENIAT disclaimer', () => {
    render(<App />);

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();

    expect(screen.getByText('Calculadora ISLR Venezuela')).toBeInTheDocument();
    expect(screen.getByText(`Ejercicio fiscal ${DEFAULT_FISCAL_YEAR}`)).toBeInTheDocument();

    const disclaimer = screen.getByText(/portal del SENIAT/i);
    expect(disclaimer).toBeInTheDocument();
    expect(disclaimer.textContent).toMatch(/Tarifa N° 1/);
    expect(disclaimer.textContent).toMatch(/referencial/i);
  });

  it('respects prefers-color-scheme on first visit and syncs OS changes until user toggles', () => {
    const media = installMatchMedia(true);

    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('light');

    act(() => {
      media.emitChange(false);
    });
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('toggles theme on cr-click, updates accessible label, and persists to localStorage', () => {
    const { container } = render(<App />);

    const toggleButton = container.querySelector('cr-icon-button');
    expect(toggleButton).not.toBeNull();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(toggleButton?.getAttribute('label') ?? toggleButton?.label).toBe('Cambiar a modo claro');

    act(() => {
      toggleButton?.dispatchEvent(new CustomEvent('cr-click', { bubbles: true, composed: true }));
    });

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(toggleButton?.getAttribute('label') ?? toggleButton?.label).toBe(
      'Cambiar a modo oscuro',
    );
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
      expect(document.documentElement.dataset.theme).toBe('dark');

      expect(() => {
        act(() => {
          toggleButton?.dispatchEvent(
            new CustomEvent('cr-click', { bubbles: true, composed: true }),
          );
        });
      }).not.toThrow();

      expect(document.documentElement.dataset.theme).toBe('light');
    } finally {
      getItemSpy.mockRestore();
      setItemSpy.mockRestore();
    }
  });

  it('mounts DeductionsSection between Income and Rebates and updates TaxResultSummaryCard reactively on regime switch', () => {
    const { container } = render(<App />);

    expect(screen.getByText('Desgravámenes (Art. 59 y 60)')).toBeInTheDocument();

    const lumpSumInput = Array.from(
      container.querySelectorAll<HTMLElement & { name?: string }>('cr-input'),
    ).find((el) => el.name === 'lumpSumAmount');
    expect(lumpSumInput).toBeDefined();

    act(() => {
      lumpSumInput?.dispatchEvent(
        new CustomEvent('cr-input', { detail: { value: '119.282,00' }, bubbles: true }),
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

    const summaryAside = screen.getByRole('complementary', {
      name: 'Resumen del cálculo de ISLR',
    });
    expect(summaryAside).toHaveTextContent('Desgravamen detallado (1.274 UT)');
    expect(summaryAside).toHaveTextContent('Bs. 4.085,00');

    // Switch regime selector manually to Single -> updates sticky summary card immediately to Bs. 6.665,00
    const regimeControl = Array.from(
      container.querySelectorAll<HTMLElement & { label?: string }>('cr-segmented-control'),
    ).find((el) => el.label === 'Régimen de desgravamen');
    expect(regimeControl).toBeDefined();

    act(() => {
      regimeControl?.dispatchEvent(
        new CustomEvent('cr-change', { detail: { value: 'single' }, bubbles: true }),
      );
    });

    expect(summaryAside).toHaveTextContent('Desgravamen único (774 UT)');
    expect(summaryAside).toHaveTextContent('Bs. 6.665,00');
  });
});
