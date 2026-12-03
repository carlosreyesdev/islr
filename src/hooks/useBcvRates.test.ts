import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BcvRateSeries } from '../domain/bcv-rates';
import * as bcvService from '../services/bcv-rates';
import { useBcvRates } from './useBcvRates';

const SAMPLE_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-16T12:00:00.000Z',
  points: [
    { date: '2026-03-13', rateBs: 64.5 },
    { date: '2026-03-16', rateBs: 65.25 },
  ],
};

describe('useBcvRates', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps loaded rates usable when going offline and auto-refreshes when returning online', async () => {
    let online = true;
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);

    const loadSpy = vi
      .spyOn(bcvService, 'loadBcvRateSeries')
      .mockResolvedValueOnce({
        series: SAMPLE_SERIES,
        origin: 'network',
      })
      .mockResolvedValueOnce({
        series: {
          ...SAMPLE_SERIES,
          points: [...SAMPLE_SERIES.points, { date: '2026-03-17', rateBs: 66.0 }],
        },
        origin: 'network',
      });

    const { result } = renderHook(() => useBcvRates());

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });
    expect(result.current.isOnline).toBe(true);
    expect(result.current.latestRate?.rateBs).toBe(65.25);

    act(() => {
      online = false;
      window.dispatchEvent(new Event('offline'));
    });

    expect(result.current.isOnline).toBe(false);
    expect(result.current.status).toBe('stale');
    expect(result.current.series).toEqual(SAMPLE_SERIES);
    expect(result.current.noticeMessage).toMatch(/Sin conexión a internet/i);

    act(() => {
      online = true;
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });
    expect(loadSpy).toHaveBeenCalledTimes(2);
    expect(loadSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ forceRefresh: true, isOnline: true }),
    );
    expect(result.current.latestRate?.rateBs).toBe(66.0);
    expect(result.current.noticeMessage).toBeNull();
  });

  it('surfaces offline status when starting offline with no cache and recovers on reconnect', async () => {
    let online = false;
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);

    const loadSpy = vi
      .spyOn(bcvService, 'loadBcvRateSeries')
      .mockResolvedValueOnce({
        series: null,
        origin: 'unavailable',
        errorMessage: bcvService.BCV_OFFLINE_UNAVAILABLE_NOTICE,
      })
      .mockResolvedValueOnce({
        series: SAMPLE_SERIES,
        origin: 'network',
      });

    const { result } = renderHook(() => useBcvRates());

    await waitFor(() => {
      expect(result.current.status).toBe('offline');
    });
    expect(result.current.isOnline).toBe(false);
    expect(result.current.series).toBeNull();

    act(() => {
      online = true;
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });
    expect(loadSpy).toHaveBeenCalledTimes(2);
    expect(result.current.latestRate?.rateBs).toBe(65.25);
  });
});
