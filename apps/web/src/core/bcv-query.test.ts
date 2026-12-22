import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBcvRates } from './bcv-query';

function isEuroUrl(url: string): boolean {
  return url.includes('/euros/');
}

function isHistoricalEuroUrl(url: string): boolean {
  return url.includes('/euros/') && url.includes('/historicos/');
}

describe('fetchBcvRates', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('merges live USD and EUR rates on top of local snapshot when online', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes('bcv-rates-snapshot.json')) {
          return new Response(
            JSON.stringify({
              updatedAt: '2026-03-01',
              rates: [
                { date: '2026-01-30', currency: 'USD', rateBs: 334.25 },
                { date: '2026-03-01', currency: 'USD', rateBs: 370 },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes('/historicos/')) {
          return new Response(
            JSON.stringify([
              {
                fecha: '2026-03-01',
                promedio: isHistoricalEuroUrl(url) ? 401.5 : 371.5,
              },
            ]),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            promedio: isEuroUrl(url) ? 405.2 : 375.2,
            fechaActualizacion: '2026-03-06T18:00:00.000Z',
          }),
          { status: 200 },
        );
      }),
    );

    const data = await fetchBcvRates();

    expect(data.source).toBe('live');
    expect(data.liveError).toBe(false);
    expect(data.latestUsd).toEqual({ date: '2026-03-06', currency: 'USD', rateBs: 375.2 });
    expect(data.latestEur).toEqual({ date: '2026-03-06', currency: 'EUR', rateBs: 405.2 });
    expect(
      data.rates.find((point) => point.date === '2026-03-01' && point.currency === 'USD')?.rateBs,
    ).toBe(371.5);
    expect(
      data.rates.find((point) => point.date === '2026-03-01' && point.currency === 'EUR')?.rateBs,
    ).toBe(401.5);
    expect(data.rates.find((point) => point.date === '2026-01-30')?.rateBs).toBe(334.25);
  });

  it('falls back cleanly to local snapshot when live endpoints fail', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes('bcv-rates-snapshot.json')) {
          return new Response(
            JSON.stringify({
              rates: [
                { date: '2026-03-06', currency: 'USD', rateBs: 372.45 },
                { date: '2026-03-06', currency: 'EUR', rateBs: 402.45 },
              ],
            }),
            { status: 200 },
          );
        }
        throw new Error('Network unavailable');
      }),
    );

    const data = await fetchBcvRates();

    expect(data.source).toBe('snapshot');
    expect(data.liveError).toBe(true);
    expect(data.latestUsd).toEqual({ date: '2026-03-06', currency: 'USD', rateBs: 372.45 });
    expect(data.latestEur).toEqual({ date: '2026-03-06', currency: 'EUR', rateBs: 402.45 });
  });
});
