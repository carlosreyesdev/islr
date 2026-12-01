import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type BcvRatePoint, type BcvRateSeries, getLatestBcvRate } from '../domain/bcv-rates';
import { loadBcvRateSeries } from '../services/bcv-rates';

export type BcvSyncStatus = 'loading' | 'ready' | 'stale' | 'offline';

export interface UseBcvRatesResult {
  series: BcvRateSeries | null;
  status: BcvSyncStatus;
  latestRate: BcvRatePoint | null;
  noticeMessage: string | null;
  refresh: () => void;
}

export function useBcvRates(): UseBcvRatesResult {
  const [series, setSeries] = useState<BcvRateSeries | null>(null);
  const [status, setStatus] = useState<BcvSyncStatus>('loading');
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const runLoad = useCallback((forceRefresh: boolean) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setStatus('loading');

    void loadBcvRateSeries({
      forceRefresh,
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }

        setSeries(result.series);

        if (result.origin === 'cache-fresh' || result.origin === 'network') {
          setStatus('ready');
          setNoticeMessage(null);
        } else if (result.origin === 'cache-stale') {
          setStatus('stale');
          setNoticeMessage(result.errorMessage ?? null);
        } else {
          setStatus('offline');
          setNoticeMessage(result.errorMessage ?? null);
        }
      })
      .catch(() => {
        if (controller.signal.aborted) {
          return;
        }
        setStatus('offline');
        setNoticeMessage(
          'No se pudieron consultar las tasas oficiales del BCV en este momento. Puedes ingresar la tasa de cambio manualmente sin interrumpir el cálculo.',
        );
      });
  }, []);

  useEffect(() => {
    runLoad(false);
    return () => {
      controllerRef.current?.abort();
    };
  }, [runLoad]);

  const refresh = useCallback(() => {
    runLoad(true);
  }, [runLoad]);

  const latestRate = useMemo(() => getLatestBcvRate(series), [series]);

  return {
    series,
    status,
    latestRate,
    noticeMessage,
    refresh,
  };
}
