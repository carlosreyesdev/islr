import {
  type BcvCurrency,
  type BcvRatePoint,
  getCaracasTodayIsoDate,
  getLatestBcvRate,
  mergeBcvRatePoints,
  normalizeBcvRatePoints,
} from '@carlosreyesdev/islr-engine';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { z } from 'zod';

const BcvPointSchema = z.object({
  date: z.string(),
  currency: z.enum(['USD', 'EUR']),
  rateBs: z.number(),
});

const SnapshotSchema = z.object({
  updatedAt: z.string().optional(),
  rates: z.array(BcvPointSchema),
});

const DolarApiOfficialSchema = z.object({
  promedio: z.number().positive(),
  fechaActualizacion: z.string().optional(),
});

const DolarApiHistoricalSchema = z.array(
  z.object({
    fecha: z.string(),
    promedio: z.number().positive(),
  }),
);

export interface BcvRatesData {
  rates: BcvRatePoint[];
  latestUsd: BcvRatePoint | null;
  latestEur: BcvRatePoint | null;
  source: 'live' | 'snapshot' | 'empty';
  liveError: boolean;
}

const LIVE_OFFICIAL_URLS: Record<BcvCurrency, string> = {
  USD: 'https://ve.dolarapi.com/v1/dolares/oficial',
  EUR: 'https://ve.dolarapi.com/v1/euros/oficial',
};

const LIVE_HISTORICAL_URLS: Record<BcvCurrency, string> = {
  USD: 'https://ve.dolarapi.com/v1/historicos/dolares/oficial',
  EUR: 'https://ve.dolarapi.com/v1/historicos/euros/oficial',
};

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  outerSignal?: AbortSignal,
): Promise<unknown> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const onOuterAbort = () => controller.abort();
  outerSignal?.addEventListener('abort', onOuterAbort, { once: true });

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
    outerSignal?.removeEventListener('abort', onOuterAbort);
  }
}

function toIsoDateOnly(rawDate: string | undefined): string {
  if (!rawDate) {
    return getCaracasTodayIsoDate();
  }
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(rawDate.trim());
  return match?.[1] ?? getCaracasTodayIsoDate();
}

async function loadLocalSnapshot(signal?: AbortSignal): Promise<BcvRatePoint[]> {
  try {
    const base = import.meta.env.BASE_URL || '/';
    const url = `${base.endsWith('/') ? base : `${base}/`}bcv-rates-snapshot.json`;
    const json = await fetchJsonWithTimeout(url, 4000, signal);
    const parsed = SnapshotSchema.safeParse(json);
    return parsed.success ? normalizeBcvRatePoints(parsed.data.rates) : [];
  } catch {
    return [];
  }
}

async function loadLiveCurrencyRates(
  currency: BcvCurrency,
  signal?: AbortSignal,
): Promise<BcvRatePoint[]> {
  const [officialResult, historicalResult] = await Promise.allSettled([
    fetchJsonWithTimeout(LIVE_OFFICIAL_URLS[currency], 5000, signal),
    fetchJsonWithTimeout(LIVE_HISTORICAL_URLS[currency], 6000, signal),
  ]);

  const livePoints: BcvRatePoint[] = [];

  if (historicalResult.status === 'fulfilled') {
    const parsedHistory = DolarApiHistoricalSchema.safeParse(historicalResult.value);
    if (parsedHistory.success) {
      for (const item of parsedHistory.data) {
        livePoints.push({
          date: toIsoDateOnly(item.fecha),
          currency,
          rateBs: item.promedio,
        });
      }
    }
  }

  if (officialResult.status === 'fulfilled') {
    const parsedOfficial = DolarApiOfficialSchema.safeParse(officialResult.value);
    if (parsedOfficial.success) {
      livePoints.push({
        date: toIsoDateOnly(parsedOfficial.data.fechaActualizacion),
        currency,
        rateBs: parsedOfficial.data.promedio,
      });
    }
  }

  return normalizeBcvRatePoints(livePoints);
}

async function loadLiveRates(signal?: AbortSignal): Promise<BcvRatePoint[]> {
  const [usdPoints, eurPoints] = await Promise.all([
    loadLiveCurrencyRates('USD', signal),
    loadLiveCurrencyRates('EUR', signal),
  ]);
  return normalizeBcvRatePoints([...usdPoints, ...eurPoints]);
}

export async function fetchBcvRates(signal?: AbortSignal): Promise<BcvRatesData> {
  const [snapshotPoints, livePoints] = await Promise.all([
    loadLocalSnapshot(signal),
    loadLiveRates(signal),
  ]);

  const merged = mergeBcvRatePoints(livePoints, snapshotPoints);
  const hasLive = livePoints.length > 0;

  return {
    rates: merged,
    latestUsd: getLatestBcvRate(merged, 'USD'),
    latestEur: getLatestBcvRate(merged, 'EUR'),
    source: hasLive ? 'live' : merged.length > 0 ? 'snapshot' : 'empty',
    liveError: !hasLive,
  };
}

export function bcvRatesQueryOptions() {
  return queryOptions({
    queryKey: ['bcv-rates', getCaracasTodayIsoDate()],
    queryFn: ({ signal }) => fetchBcvRates(signal),
    staleTime: 1000 * 60 * 30,
    gcTime: 1000 * 60 * 60 * 24,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  });
}

export function useBcvRates() {
  return useQuery(bcvRatesQueryOptions());
}
