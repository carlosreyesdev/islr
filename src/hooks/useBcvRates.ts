import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type BcvRatePoint, type BcvRateSeries, getLatestBcvRate } from '../domain/bcv-rates';
import {
  BCV_OFFLINE_CACHED_NOTICE,
  BCV_OFFLINE_UNAVAILABLE_NOTICE,
  loadBcvRateSeries,
} from '../services/bcv-rates';
import { useOnlineStatus } from './useOnlineStatus';

export type BcvSyncStatus = 'loading' | 'ready' | 'stale' | 'offline';

export interface UseBcvRatesResult {
  series: BcvRateSeries | null;
  status: BcvSyncStatus;
  latestRate: BcvRatePoint | null;
  noticeMessage: string | null;
  isOnline: boolean;
  refresh: () => void;
}

export function useBcvRates(): UseBcvRatesResult {
  const { isOnline } = useOnlineStatus();
  const [series, setSeries] = useState<BcvRateSeries | null>(null);
  const [status, setStatus] = useState<BcvSyncStatus>('loading');
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const seriesRef = useRef<BcvRateSeries | null>(null);
  const statusRef = useRef<BcvSyncStatus>('loading');
  const prevOnlineRef = useRef<boolean>(isOnline);

  seriesRef.current = series;
  statusRef.current = status;

  const runLoad = useCallback((forceRefresh: boolean, onlineOverride?: boolean) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setStatus('loading');

    void loadBcvRateSeries({
      forceRefresh,
      signal: controller.signal,
      isOnline: onlineOverride,
    })
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }

        if (result.series) {
          setSeries(result.series);
        } else if (!seriesRef.current) {
          setSeries(null);
        }

        if (result.origin === 'cache-fresh' || result.origin === 'network') {
          setStatus('ready');
          setNoticeMessage(null);
        } else if (result.origin === 'cache-stale' || seriesRef.current) {
          setStatus('stale');
          setNoticeMessage(result.errorMessage ?? BCV_OFFLINE_CACHED_NOTICE);
        } else {
          setStatus('offline');
          setNoticeMessage(result.errorMessage ?? BCV_OFFLINE_UNAVAILABLE_NOTICE);
        }
      })
      .catch(() => {
        if (controller.signal.aborted) {
          return;
        }
        if (seriesRef.current) {
          setStatus('stale');
          setNoticeMessage(
            'No se pudo actualizar la tasa BCV en línea. Se están usando las tasas oficiales guardadas en caché local; también puedes editar la tasa manualmente.',
          );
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

  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;

    if (wasOnline === isOnline) {
      return;
    }

    if (!isOnline) {
      controllerRef.current?.abort();
      if (seriesRef.current) {
        setStatus('stale');
        setNoticeMessage(BCV_OFFLINE_CACHED_NOTICE);
      } else {
        setStatus('offline');
        setNoticeMessage(BCV_OFFLINE_UNAVAILABLE_NOTICE);
      }
      return;
    }

    if (statusRef.current === 'offline' || statusRef.current === 'stale') {
      runLoad(true, true);
    }
  }, [isOnline, runLoad]);

  const refresh = useCallback(() => {
    runLoad(true, isOnline);
  }, [isOnline, runLoad]);

  const latestRate = useMemo(() => getLatestBcvRate(series), [series]);

  return {
    series,
    status,
    latestRate,
    noticeMessage,
    isOnline,
    refresh,
  };
}
