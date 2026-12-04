import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useEffect, useState } from 'react';
import { decodeDraftFromHash } from '../core/share';
import { type ThemePreference, useCalculatorStore } from '../core/store';

function resolveTheme(preference: ThemePreference): 'light' | 'dark' {
  if (preference !== 'system') {
    return preference;
  }
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
          },
        },
      }),
  );

  const theme = useCalculatorStore((state) => state.theme);
  const replaceDraft = useCalculatorStore((state) => state.replaceDraft);

  useEffect(() => {
    const applyTheme = () => {
      const resolved = resolveTheme(theme);
      document.documentElement.dataset.theme = resolved;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', resolved === 'dark' ? '#0c1013' : '#f2f5f4');
      }
    };
    applyTheme();

    if (theme !== 'system' || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [theme]);

  useEffect(() => {
    const shared = decodeDraftFromHash(window.location.hash);
    if (shared) {
      replaceDraft(shared, { fromSharedUrl: true });
    }
  }, [replaceDraft]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
