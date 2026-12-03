import { type RefObject, useEffect, useState } from 'react';

export interface UseMobileStickyBarVisibilityOptions {
  summaryCardRef: RefObject<HTMLElement | null>;
  enabled?: boolean;
  keyboardHeightThresholdPx?: number;
}

export interface MobileStickyBarVisibilityState {
  isSummaryCardVisible: boolean;
  isVirtualKeyboardOpen: boolean;
  shouldShowBar: boolean;
}

const DEFAULT_KEYBOARD_THRESHOLD_PX = 150;

const EDITABLE_TAG_NAMES = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'CR-INPUT', 'CR-TEXTAREA']);

function isEditableElementFocused(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }

  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) {
    return false;
  }

  if (EDITABLE_TAG_NAMES.has(active.tagName.toUpperCase())) {
    return true;
  }

  return active.isContentEditable || active.getAttribute('contenteditable') === 'true';
}

export function useMobileStickyBarVisibility({
  summaryCardRef,
  enabled = true,
  keyboardHeightThresholdPx = DEFAULT_KEYBOARD_THRESHOLD_PX,
}: UseMobileStickyBarVisibilityOptions): MobileStickyBarVisibilityState {
  const [isSummaryCardVisible, setIsSummaryCardVisible] = useState(false);
  const [isVirtualKeyboardOpen, setIsVirtualKeyboardOpen] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setIsSummaryCardVisible(false);
      return;
    }

    const target = summaryCardRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      setIsSummaryCardVisible(false);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (entry) {
          setIsSummaryCardVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.25 },
    );

    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [summaryCardRef, enabled]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) {
      setIsVirtualKeyboardOpen(false);
      return;
    }

    const viewport = window.visualViewport;

    const evaluateKeyboardState = () => {
      const heightDelta = window.innerHeight - viewport.height;
      const keyboardLikelyOpen =
        heightDelta > keyboardHeightThresholdPx && isEditableElementFocused();
      setIsVirtualKeyboardOpen(keyboardLikelyOpen);
    };

    const handleFocusOut = () => {
      // Wait a microtask/frame so document.activeElement updates when moving between inputs
      queueMicrotask(() => {
        evaluateKeyboardState();
      });
    };

    viewport.addEventListener('resize', evaluateKeyboardState);
    window.addEventListener('focusin', evaluateKeyboardState);
    window.addEventListener('focusout', handleFocusOut);

    evaluateKeyboardState();

    return () => {
      viewport.removeEventListener('resize', evaluateKeyboardState);
      window.removeEventListener('focusin', evaluateKeyboardState);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, [keyboardHeightThresholdPx]);

  return {
    isSummaryCardVisible,
    isVirtualKeyboardOpen,
    shouldShowBar: enabled && !isSummaryCardVisible && !isVirtualKeyboardOpen,
  };
}
