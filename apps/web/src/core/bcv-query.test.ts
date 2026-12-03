import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBcvRates } from './bcv-query';

describe('fetchBcvRates', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('merges live rates on top of local snapshot when online', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes('bcv-rates-snapshot.json')) {
          return new Response(
            JSON.stringify({
              updatedAt: '2026-03-01',
              rates: [
                { date: '2026-01-30', rateBs: 334.25 },
                { date: '2026-03-01', rateBs: 370 },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes('/historicos/')) {
          return new Response(JSON.stringify([{ fecha: '2026-03-01', promedio: 371.5 }]), {
            status: 200,
          });
        }
        return new Response(
          JSON.stringify({ promedio: 375.2, fechaActualizacion: '2026-03-06T18:00:00.000Z' }),
          { status: 200 },
        );
      }),
    );

    const data = await fetchBcvRates();

    expect(data.source).toBe('live');
    expect(data.liveError).toBe(false);
    expect(data.latest).toEqual({ date: '2026-03-06', rateBs: 375.2 });
    expect(data.rates.find((point) => point.date === '2026-03-01')?.rateBs).toBe(371.5);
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
              rates: [{ date: '2026-03-06', rateBs: 372.45 }],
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
    expect(data.latest).toEqual({ date: '2026-03-06', rateBs: 372.45 });
  });
});
