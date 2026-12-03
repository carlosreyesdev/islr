import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BcvRateSeries } from '../domain/bcv-rates';
import {
  BCV_CACHE_STORAGE_KEY,
  BCV_CACHE_TTL_MS,
  BCV_TODAY_HISTORY_URL,
  DOLARAPI_HISTORY_URL,
  fetchBcvRateSeries,
  isBcvSeriesFresh,
  loadBcvRateSeries,
  readCachedBcvSeries,
  writeCachedBcvSeries,
} from './bcv-rates';

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SAMPLE_BCV_TODAY = [
  { date: '2026-03-13', effective_date: '2026-03-13', USD: 64.5678 },
  { date: '2026-03-16', effective_date: '2026-03-16', USD: 65.0012 },
];

const SAMPLE_DOLARAPI = [
  { fecha: '2026-03-13', promedio: 64.5678 },
  { fecha: '2026-03-16', promedio: 65.0012 },
];

describe('bcv-rates service', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('writes and reads compact schemaVersion=1 tuple cache safely', () => {
    const series: BcvRateSeries = {
      provider: 'bcv-today',
      fetchedAt: '2026-03-16T12:00:00.000Z',
      points: [
        { date: '2026-03-13', rateBs: 64.5678 },
        { date: '2026-03-16', rateBs: 65.0012 },
      ],
    };

    expect(writeCachedBcvSeries(series, window.localStorage)).toBe(true);

    const raw = window.localStorage.getItem(BCV_CACHE_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw ?? '{}');
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.points).toEqual([
      ['2026-03-13', 64.5678],
      ['2026-03-16', 65.0012],
    ]);

    expect(readCachedBcvSeries(window.localStorage)).toEqual(series);
  });

  it('discards corrupted cache and survives throwing storage without uncaught exceptions', () => {
    window.localStorage.setItem(BCV_CACHE_STORAGE_KEY, '{not-json');
    expect(readCachedBcvSeries(window.localStorage)).toBeNull();

    window.localStorage.setItem(
      BCV_CACHE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 99,
        provider: 'bcv-today',
        fetchedAt: '2026-03-16',
        points: [],
      }),
    );
    expect(readCachedBcvSeries(window.localStorage)).toBeNull();

    const throwingStorage = {
      getItem: vi.fn(() => {
        throw new DOMException('Blocked', 'SecurityError');
      }),
      setItem: vi.fn(() => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }),
    } as unknown as Storage;

    expect(readCachedBcvSeries(throwingStorage)).toBeNull();
    expect(
      writeCachedBcvSeries(
        {
          provider: 'bcv-today',
          fetchedAt: '2026-03-16T12:00:00.000Z',
          points: [{ date: '2026-03-16', rateBs: 65 }],
        },
        throwingStorage,
      ),
    ).toBe(false);
  });

  it('returns fresh cache immediately without calling fetch', async () => {
    const nowMs = Date.parse('2026-03-16T14:00:00.000Z');
    const cached: BcvRateSeries = {
      provider: 'bcv-today',
      fetchedAt: '2026-03-16T12:00:00.000Z',
      points: [{ date: '2026-03-16', rateBs: 65.0012 }],
    };
    writeCachedBcvSeries(cached, window.localStorage);

    expect(isBcvSeriesFresh(cached, nowMs, BCV_CACHE_TTL_MS)).toBe(true);

    const fetchFn = vi.fn();
    const result = await loadBcvRateSeries({
      storage: window.localStorage,
      fetchFn: fetchFn as unknown as typeof fetch,
      nowMs,
    });

    expect(fetchFn).not.toHaveBeenCalled();
    expect(result).toEqual({
      series: cached,
      origin: 'cache-fresh',
    });
  });

  it('fetches primary bcv.today on cache miss and persists compact cache', async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(BCV_TODAY_HISTORY_URL);
      return createJsonResponse(SAMPLE_BCV_TODAY);
    });

    const result = await loadBcvRateSeries({
      storage: window.localStorage,
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(result.origin).toBe('network');
    expect(result.series?.provider).toBe('bcv-today');
    expect(result.series?.points).toEqual([
      { date: '2026-03-13', rateBs: 64.5678 },
      { date: '2026-03-16', rateBs: 65.0012 },
    ]);
    expect(readCachedBcvSeries(window.localStorage)?.points).toHaveLength(2);
  });

  it('automatically fails over to ve.dolarapi.com when primary fails with HTTP 500 or malformed JSON', async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === BCV_TODAY_HISTORY_URL) {
        return createJsonResponse({ error: 'Internal Server Error' }, 500);
      }
      if (url === DOLARAPI_HISTORY_URL) {
        return createJsonResponse(SAMPLE_DOLARAPI, 200);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const series = await fetchBcvRateSeries({
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(series.provider).toBe('dolarapi');
    expect(series.points).toEqual([
      { date: '2026-03-13', rateBs: 64.5678 },
      { date: '2026-03-16', rateBs: 65.0012 },
    ]);
  });

  it('returns stale cache when both providers fail and stale cache exists', async () => {
    const stale: BcvRateSeries = {
      provider: 'bcv-today',
      fetchedAt: '2026-03-10T00:00:00.000Z',
      points: [{ date: '2026-03-10', rateBs: 63.5 }],
    };
    writeCachedBcvSeries(stale, window.localStorage);

    const fetchFn = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    const result = await loadBcvRateSeries({
      storage: window.localStorage,
      fetchFn: fetchFn as unknown as typeof fetch,
      nowMs: Date.parse('2026-03-16T12:00:00.000Z'),
    });

    expect(result.origin).toBe('cache-stale');
    expect(result.series).toEqual(stale);
    expect(result.errorMessage).toMatch(/caché local/i);
  });

  it('returns unavailable without throwing when both providers fail and cache is empty', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('Offline');
    });

    const result = await loadBcvRateSeries({
      storage: window.localStorage,
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(result.origin).toBe('unavailable');
    expect(result.series).toBeNull();
    expect(result.errorMessage).toMatch(/manualmente/i);
  });

  it('short-circuits without invoking fetch when offline and cache exists', async () => {
    const cached: BcvRateSeries = {
      provider: 'bcv-today',
      fetchedAt: '2026-03-16T12:00:00.000Z',
      points: [{ date: '2026-03-16', rateBs: 65.0012 }],
    };
    writeCachedBcvSeries(cached, window.localStorage);

    const fetchFn = vi.fn();
    const result = await loadBcvRateSeries({
      storage: window.localStorage,
      fetchFn: fetchFn as unknown as typeof fetch,
      forceRefresh: true,
      isOnline: false,
    });

    expect(fetchFn).not.toHaveBeenCalled();
    expect(result.origin).toBe('cache-stale');
    expect(result.series).toEqual(cached);
    expect(result.errorMessage).toMatch(/Sin conexión a internet/i);
  });

  it('short-circuits without invoking fetch when offline and cache is empty', async () => {
    const fetchFn = vi.fn();
    const result = await loadBcvRateSeries({
      storage: window.localStorage,
      fetchFn: fetchFn as unknown as typeof fetch,
      isOnline: false,
    });

    expect(fetchFn).not.toHaveBeenCalled();
    expect(result.origin).toBe('unavailable');
    expect(result.series).toBeNull();
    expect(result.errorMessage).toMatch(/Sin conexión a internet/i);
  });
});
