import { useCallback, useEffect, useState } from 'react';
import {
  applyThemeToDocument,
  readStoredTheme,
  resolveInitialTheme,
  subscribeToSystemTheme,
  type Theme,
  writeStoredTheme,
} from '../services/theme';

export interface UseThemeResult {
  theme: Theme;
  setTheme: (nextTheme: Theme) => void;
  toggleTheme: () => void;
}

export function useTheme(): UseThemeResult {
  const [hasExplicitPreference, setHasExplicitPreference] = useState<boolean>(
    () => readStoredTheme() !== null,
  );
  const [theme, setThemeState] = useState<Theme>(() => resolveInitialTheme());

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    if (hasExplicitPreference) {
      return;
    }

    return subscribeToSystemTheme((systemTheme) => {
      setThemeState(systemTheme);
    });
  }, [hasExplicitPreference]);

  const setTheme = useCallback((nextTheme: Theme) => {
    setHasExplicitPreference(true);
    setThemeState(nextTheme);
    applyThemeToDocument(nextTheme);
    writeStoredTheme(nextTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setHasExplicitPreference(true);
    setThemeState((currentTheme) => {
      const nextTheme: Theme = currentTheme === 'dark' ? 'light' : 'dark';
      applyThemeToDocument(nextTheme);
      writeStoredTheme(nextTheme);
      return nextTheme;
    });
  }, []);

  return { theme, setTheme, toggleTheme };
}
