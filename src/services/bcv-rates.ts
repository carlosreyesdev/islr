import {
  type BcvProviderId,
  type BcvRatePoint,
  type BcvRateSeries,
  type IsoDateString,
  isValidIsoDate,
  normalizeBcvTodayPayload,
  normalizeDolarApiPayload,
} from '../domain/bcv-rates';
import { roundRate } from '../domain/numeric';
import { getNavigatorOnlineStatus } from './network';

export const BCV_CACHE_STORAGE_KEY = 'islr:bcv-rates-v1';
export const BCV_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
export const BCV_FETCH_TIMEOUT_MS = 8000;
export const BCV_TODAY_HISTORY_URL = 'https://bcv.today/api/v1/history.json';
export const DOLARAPI_HISTORY_URL = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial';

export const BCV_OFFLINE_CACHED_NOTICE =
  'Sin conexión a internet. La calculadora sigue funcionando con las tasas BCV guardadas en caché local; también puedes editar la tasa manualmente.';
export const BCV_OFFLINE_UNAVAILABLE_NOTICE =
  'Sin conexión a internet y sin tasas BCV guardadas en caché local. Puedes ingresar la tasa de cambio manualmente sin interrumpir el cálculo.';

const BCV_CACHE_SCHEMA_VERSION = 1;

interface CompactBcvCachePayload {
  schemaVersion: number;
  provider: BcvProviderId;
  fetchedAt: string;
  points: [IsoDateString, number][];
}

export type BcvLoadOrigin = 'cache-fresh' | 'network' | 'cache-stale' | 'unavailable';

export interface LoadBcvRateSeriesResult {
  series: BcvRateSeries | null;
  origin: BcvLoadOrigin;
  errorMessage?: string;
}

export interface FetchBcvRateSeriesOptions {
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface LoadBcvRateSeriesOptions extends FetchBcvRateSeriesOptions {
  forceRefresh?: boolean;
  storage?: Storage;
  nowMs?: number;
  ttlMs?: number;
  isOnline?: boolean;
}

function getDefaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isProviderId(value: unknown): value is BcvProviderId {
  return value === 'bcv-today' || value === 'dolarapi';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readCachedBcvSeries(storage?: Storage): BcvRateSeries | null {
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) {
    return null;
  }

  try {
    const raw = targetStorage.getItem(BCV_CACHE_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return null;
    }

    if (
      parsed.schemaVersion !== BCV_CACHE_SCHEMA_VERSION ||
      !isProviderId(parsed.provider) ||
      typeof parsed.fetchedAt !== 'string' ||
      Number.isNaN(Date.parse(parsed.fetchedAt)) ||
      !Array.isArray(parsed.points)
    ) {
      return null;
    }

    const byDate = new Map<IsoDateString, number>();
    for (const tuple of parsed.points) {
      if (!Array.isArray(tuple) || tuple.length !== 2) {
        continue;
      }
      const [date, rate] = tuple;
      if (
        typeof date !== 'string' ||
        !isValidIsoDate(date) ||
        typeof rate !== 'number' ||
        !Number.isFinite(rate) ||
        rate <= 0
      ) {
        continue;
      }

      const rounded = roundRate(rate);
      if (rounded > 0) {
        byDate.set(date, rounded);
      }
    }

    if (byDate.size === 0) {
      return null;
    }

    const points: BcvRatePoint[] = Array.from(byDate.entries())
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .map(([date, rateBs]) => ({ date, rateBs }));

    return {
      provider: parsed.provider,
      fetchedAt: parsed.fetchedAt,
      points,
    };
  } catch {
    return null;
  }
}

export function writeCachedBcvSeries(series: BcvRateSeries, storage?: Storage): boolean {
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) {
    return false;
  }

  try {
    const payload: CompactBcvCachePayload = {
      schemaVersion: BCV_CACHE_SCHEMA_VERSION,
      provider: series.provider,
      fetchedAt: series.fetchedAt,
      points: series.points.map((point) => [point.date, point.rateBs]),
    };

    targetStorage.setItem(BCV_CACHE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function isBcvSeriesFresh(
  series: BcvRateSeries | null,
  nowMs: number = Date.now(),
  ttlMs: number = BCV_CACHE_TTL_MS,
): boolean {
  if (!series || series.points.length === 0) {
    return false;
  }

  const fetchedMs = Date.parse(series.fetchedAt);
  if (!Number.isFinite(fetchedMs)) {
    return false;
  }

  const ageMs = nowMs - fetchedMs;
  return ageMs >= 0 && ageMs < ttlMs;
}

async function fetchJsonWithTimeout(
  url: string,
  fetchFn: typeof fetch,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<unknown> {
  if (externalSignal?.aborted) {
    throw new DOMException('Request aborted', 'AbortError');
  }

  const controller = new AbortController();
  const handleExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', handleExternalAbort, { once: true });

  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetchFn(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${url}`);
    }

    return await response.json();
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', handleExternalAbort);
  }
}

interface ProviderDefinition {
  id: BcvProviderId;
  url: string;
  normalize: (raw: unknown) => BcvRatePoint[];
}

const PROVIDERS: readonly ProviderDefinition[] = [
  {
    id: 'bcv-today',
    url: BCV_TODAY_HISTORY_URL,
    normalize: normalizeBcvTodayPayload,
  },
  {
    id: 'dolarapi',
    url: DOLARAPI_HISTORY_URL,
    normalize: normalizeDolarApiPayload,
  },
];

export async function fetchBcvRateSeries(
  options: FetchBcvRateSeriesOptions = {},
): Promise<BcvRateSeries> {
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    throw new Error('Fetch API is unavailable in this environment.');
  }

  const timeoutMs = options.timeoutMs ?? BCV_FETCH_TIMEOUT_MS;
  const externalSignal = options.signal;
  let lastError: unknown = new Error('No BCV rate providers succeeded.');

  for (const provider of PROVIDERS) {
    if (externalSignal?.aborted) {
      throw new DOMException('Request aborted', 'AbortError');
    }

    try {
      const payload = await fetchJsonWithTimeout(provider.url, fetchFn, timeoutMs, externalSignal);
      const points = provider.normalize(payload);
      if (points.length === 0) {
        throw new Error(`Provider ${provider.id} returned no valid BCV rates.`);
      }

      return {
        provider: provider.id,
        fetchedAt: new Date().toISOString(),
        points,
      };
    } catch (error) {
      if (externalSignal?.aborted) {
        throw error;
      }
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to fetch official BCV exchange rates.');
}

export async function loadBcvRateSeries(
  options: LoadBcvRateSeriesOptions = {},
): Promise<LoadBcvRateSeriesResult> {
  const nowMs = options.nowMs ?? Date.now();
  const ttlMs = options.ttlMs ?? BCV_CACHE_TTL_MS;
  const isOnline = options.isOnline ?? getNavigatorOnlineStatus();
  const cached = readCachedBcvSeries(options.storage);

  if (!isOnline) {
    if (cached) {
      return {
        series: cached,
        origin: 'cache-stale',
        errorMessage: BCV_OFFLINE_CACHED_NOTICE,
      };
    }

    return {
      series: null,
      origin: 'unavailable',
      errorMessage: BCV_OFFLINE_UNAVAILABLE_NOTICE,
    };
  }

  if (!options.forceRefresh && isBcvSeriesFresh(cached, nowMs, ttlMs)) {
    return {
      series: cached,
      origin: 'cache-fresh',
    };
  }

  try {
    const freshSeries = await fetchBcvRateSeries({
      fetchFn: options.fetchFn,
      signal: options.signal,
      timeoutMs: options.timeoutMs,
    });

    writeCachedBcvSeries(freshSeries, options.storage);

    return {
      series: freshSeries,
      origin: 'network',
    };
  } catch (error) {
    if (options.signal?.aborted) {
      throw error;
    }

    if (cached) {
      return {
        series: cached,
        origin: 'cache-stale',
        errorMessage:
          'No se pudo actualizar la tasa BCV en línea. Se están usando las tasas oficiales guardadas en caché local; también puedes editar la tasa manualmente.',
      };
    }

    return {
      series: null,
      origin: 'unavailable',
      errorMessage:
        'No se pudieron consultar las tasas oficiales del BCV en este momento. Puedes ingresar la tasa de cambio manualmente sin interrumpir el cálculo.',
    };
  }
}
