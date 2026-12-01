import { describe, expect, it, vi } from 'vitest';
import {
  applyThemeToDocument,
  getSystemTheme,
  readStoredTheme,
  resolveInitialTheme,
  subscribeToSystemTheme,
  THEME_STORAGE_KEY,
  writeStoredTheme,
} from './theme';

function createMockMatchMedia(initialLight: boolean) {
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

  const matchMediaFn = vi.fn(() => mediaQueryList) as unknown as typeof window.matchMedia;

  const emitChange = (nextLight: boolean) => {
    matches = nextLight;
    const event = { matches: nextLight, media: mediaQueryList.media } as MediaQueryListEvent;
    for (const listener of listeners) {
      listener(event);
    }
  };

  return { matchMediaFn, emitChange, mediaQueryList };
}

describe('theme service', () => {
  describe('readStoredTheme', () => {
    it('returns stored light or dark theme when valid', () => {
      const storage = {
        getItem: vi.fn<(key: string) => string | null>((key) =>
          key === THEME_STORAGE_KEY ? 'light' : null,
        ),
      };
      expect(readStoredTheme(storage)).toBe('light');

      storage.getItem.mockReturnValue('dark');
      expect(readStoredTheme(storage)).toBe('dark');
    });

    it('returns null when missing or corrupt', () => {
      const storage = {
        getItem: vi.fn<Storage['getItem']>().mockReturnValueOnce(null).mockReturnValueOnce('sepia'),
      };

      expect(readStoredTheme(storage)).toBeNull();
      expect(readStoredTheme(storage)).toBeNull();
    });

    it('returns null without throwing when storage throws SecurityError', () => {
      const storage = {
        getItem: vi.fn(() => {
          throw new DOMException('Access denied', 'SecurityError');
        }),
      };

      expect(() => readStoredTheme(storage)).not.toThrow();
      expect(readStoredTheme(storage)).toBeNull();
    });
  });

  describe('writeStoredTheme', () => {
    it('writes theme under THEME_STORAGE_KEY and returns true', () => {
      const storage = { setItem: vi.fn() };
      expect(writeStoredTheme('light', storage)).toBe(true);
      expect(storage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'light');
    });

    it('returns false without throwing when storage throws or is null', () => {
      const throwingStorage = {
        setItem: vi.fn(() => {
          throw new DOMException('Quota exceeded', 'SecurityError');
        }),
      };

      expect(writeStoredTheme('dark', throwingStorage)).toBe(false);
      expect(writeStoredTheme('dark', null)).toBe(false);
    });
  });

  describe('getSystemTheme & resolveInitialTheme', () => {
    it('detects prefers-color-scheme light and dark', () => {
      const lightMedia = createMockMatchMedia(true);
      const darkMedia = createMockMatchMedia(false);

      expect(getSystemTheme(lightMedia.matchMediaFn)).toBe('light');
      expect(getSystemTheme(darkMedia.matchMediaFn)).toBe('dark');
    });

    it('prefers valid stored theme over system theme', () => {
      const lightMedia = createMockMatchMedia(true);
      const storage = { getItem: vi.fn(() => 'dark') };

      expect(resolveInitialTheme(storage, lightMedia.matchMediaFn)).toBe('dark');
    });

    it('falls back to system theme when storage is empty or invalid', () => {
      const lightMedia = createMockMatchMedia(true);
      const storage = { getItem: vi.fn(() => 'invalid') };

      expect(resolveInitialTheme(storage, lightMedia.matchMediaFn)).toBe('light');
    });
  });

  describe('applyThemeToDocument', () => {
    it('updates dataset.theme on the target root element', () => {
      const root = document.createElement('html');
      applyThemeToDocument('light', root);
      expect(root.dataset.theme).toBe('light');

      applyThemeToDocument('dark', root);
      expect(root.dataset.theme).toBe('dark');
    });
  });

  describe('subscribeToSystemTheme', () => {
    it('notifies on OS color scheme changes and unsubscribes cleanly', () => {
      const { matchMediaFn, emitChange } = createMockMatchMedia(false);
      const onChange = vi.fn();

      const unsubscribe = subscribeToSystemTheme(onChange, matchMediaFn);
      emitChange(true);
      expect(onChange).toHaveBeenCalledWith('light');

      unsubscribe();
      emitChange(false);
      expect(onChange).toHaveBeenCalledTimes(1);
    });
  });
});
