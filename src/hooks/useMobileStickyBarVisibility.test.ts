import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMobileStickyBarVisibility } from './useMobileStickyBarVisibility';

describe('useMobileStickyBarVisibility', () => {
  const originalIntersectionObserver = globalThis.IntersectionObserver;
  const originalVisualViewport = window.visualViewport;
  const originalInnerHeight = window.innerHeight;

  let intersectionCallback: IntersectionObserverCallback | null = null;
  let observeMock: ReturnType<typeof vi.fn>;
  let disconnectMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    intersectionCallback = null;
    observeMock = vi.fn();
    disconnectMock = vi.fn();

    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        intersectionCallback = cb;
      }
      observe = observeMock;
      unobserve = vi.fn();
      disconnect = disconnectMock;
      takeRecords = vi.fn(() => []);
      root = null;
      rootMargin = '';
      thresholds = [0.25];
    }

    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    globalThis.IntersectionObserver = originalIntersectionObserver;
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: originalVisualViewport,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: originalInnerHeight,
    });
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('hides the bar when IntersectionObserver reports the full summary card is visible', () => {
    const summaryEl = document.createElement('div');
    document.body.appendChild(summaryEl);
    const ref = { current: summaryEl };

    const { result, unmount } = renderHook(() =>
      useMobileStickyBarVisibility({ summaryCardRef: ref }),
    );

    expect(observeMock).toHaveBeenCalledWith(summaryEl);
    expect(result.current.shouldShowBar).toBe(true);

    act(() => {
      intersectionCallback?.(
        [{ isIntersecting: true, intersectionRatio: 0.5 } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

    expect(result.current.isSummaryCardVisible).toBe(true);
    expect(result.current.shouldShowBar).toBe(false);

    act(() => {
      intersectionCallback?.(
        [{ isIntersecting: false, intersectionRatio: 0 } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

    expect(result.current.isSummaryCardVisible).toBe(false);
    expect(result.current.shouldShowBar).toBe(true);

    unmount();
    expect(disconnectMock).toHaveBeenCalledTimes(1);
  });

  it('hides the bar when virtual keyboard shrinks visualViewport while an input is focused and restores on blur', async () => {
    const summaryEl = document.createElement('div');
    const inputEl = document.createElement('input');
    document.body.append(summaryEl, inputEl);
    const ref = { current: summaryEl };

    const listeners = new Map<string, Set<EventListener>>();
    const mockViewport = {
      height: 800,
      addEventListener: vi.fn((type: string, listener: EventListener) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)?.add(listener);
      }),
      removeEventListener: vi.fn((type: string, listener: EventListener) => {
        listeners.get(type)?.delete(listener);
      }),
    };

    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: 800,
    });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: mockViewport,
    });

    const { result } = renderHook(() => useMobileStickyBarVisibility({ summaryCardRef: ref }));

    expect(result.current.shouldShowBar).toBe(true);

    // Viewport shrinks WITHOUT focused editable element -> should stay visible
    act(() => {
      mockViewport.height = 500;
      for (const listener of listeners.get('resize') ?? []) {
        listener(new Event('resize'));
      }
    });
    expect(result.current.isVirtualKeyboardOpen).toBe(false);
    expect(result.current.shouldShowBar).toBe(true);

    // Focusing input with shrunk viewport -> hides sticky bar
    act(() => {
      inputEl.focus();
      window.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    });
    expect(result.current.isVirtualKeyboardOpen).toBe(true);
    expect(result.current.shouldShowBar).toBe(false);

    // Blurring input -> restores sticky bar
    await act(async () => {
      inputEl.blur();
      window.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      await Promise.resolve();
    });
    expect(result.current.isVirtualKeyboardOpen).toBe(false);
    expect(result.current.shouldShowBar).toBe(true);
  });
});
