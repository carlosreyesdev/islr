export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'islr:theme';

const LIGHT_MEDIA_QUERY = '(prefers-color-scheme: light)';

function isTheme(value: unknown): value is Theme {
  return value === 'dark' || value === 'light';
}

function getDefaultStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readStoredTheme(storage?: Pick<Storage, 'getItem'> | null): Theme | null {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) {
    return null;
  }

  try {
    const stored = target.getItem(THEME_STORAGE_KEY);
    return isTheme(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function writeStoredTheme(theme: Theme, storage?: Pick<Storage, 'setItem'> | null): boolean {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) {
    return false;
  }

  try {
    target.setItem(THEME_STORAGE_KEY, theme);
    return true;
  } catch {
    return false;
  }
}

export function getSystemTheme(matchMediaFn?: typeof window.matchMedia): Theme {
  const matcher =
    matchMediaFn ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia.bind(window)
      : undefined);

  if (!matcher) {
    return 'dark';
  }

  try {
    return matcher(LIGHT_MEDIA_QUERY).matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function resolveInitialTheme(
  storage?: Pick<Storage, 'getItem'> | null,
  matchMediaFn?: typeof window.matchMedia,
): Theme {
  return readStoredTheme(storage) ?? getSystemTheme(matchMediaFn);
}

export function applyThemeToDocument(theme: Theme, root?: HTMLElement): void {
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : undefined);
  if (!target) {
    return;
  }

  target.dataset.theme = theme;
}

export function subscribeToSystemTheme(
  onChange: (theme: Theme) => void,
  matchMediaFn?: typeof window.matchMedia,
): () => void {
  const matcher =
    matchMediaFn ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia.bind(window)
      : undefined);

  if (!matcher) {
    return () => {};
  }

  let mediaQuery: MediaQueryList;
  try {
    mediaQuery = matcher(LIGHT_MEDIA_QUERY);
  } catch {
    return () => {};
  }

  const handleChange = (event: MediaQueryListEvent) => {
    onChange(event.matches ? 'light' : 'dark');
  };

  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }

  if (typeof mediaQuery.addListener === 'function') {
    mediaQuery.addListener(handleChange);
    return () => {
      mediaQuery.removeListener(handleChange);
    };
  }

  return () => {};
}
