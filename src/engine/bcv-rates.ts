import { positiveRateOrNull, roundRate } from './numeric';

export type IsoDateString = string;
export type BcvProviderId = 'bcv-today' | 'dolarapi';

export interface BcvRatePoint {
  /** Official BCV validity / value date (Fecha Valor), YYYY-MM-DD */
  date: IsoDateString;
  /** Official USD/Bs exchange rate rounded to 4 decimals (> 0) */
  rateBs: number;
}

export interface BcvRateSeries {
  provider: BcvProviderId;
  fetchedAt: string;
  /** Strictly ascending unique effective dates */
  points: readonly BcvRatePoint[];
}

export type BcvLookupStatus =
  | 'exact'
  | 'prior-business-day'
  | 'latest-fallback'
  | 'before-history'
  | 'unavailable';

export interface BcvDateLookupResult {
  status: BcvLookupStatus;
  requestedDate: IsoDateString;
  effectiveDate: IsoDateString | null;
  rateBs: number | null;
}

export const MIN_VALID_YEAR = 1995;
export const MAX_VALID_YEAR = 2100;

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const caracasDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Caracas',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < MIN_VALID_YEAR || year > MAX_VALID_YEAR) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

export function getCaracasTodayIsoDate(now: Date = new Date()): IsoDateString {
  const safeDate = Number.isNaN(now.getTime()) ? new Date() : now;
  const parts = caracasDateFormatter.formatToParts(safeDate);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  if (year && month && day) {
    return `${year}-${month}-${day}`;
  }

  return safeDate.toISOString().slice(0, 10);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toSortedUniquePoints(entries: Map<IsoDateString, number>): BcvRatePoint[] {
  return Array.from(entries.entries())
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([date, rateBs]) => ({ date, rateBs }));
}

function normalizeRatePayload(
  raw: unknown,
  extractDate: (item: Record<string, unknown>) => string,
  extractRate: (item: Record<string, unknown>) => unknown,
): BcvRatePoint[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const byDate = new Map<IsoDateString, number>();

  for (const item of raw) {
    if (!isRecord(item)) {
      continue;
    }

    const date = extractDate(item);
    if (!isValidIsoDate(date)) {
      continue;
    }

    const rawRate = extractRate(item);
    if (typeof rawRate !== 'number' || !Number.isFinite(rawRate) || rawRate <= 0) {
      continue;
    }

    const rounded = roundRate(rawRate);
    if (rounded <= 0) {
      continue;
    }

    byDate.set(date, rounded);
  }

  return toSortedUniquePoints(byDate);
}

export function normalizeBcvTodayPayload(raw: unknown): BcvRatePoint[] {
  return normalizeRatePayload(
    raw,
    (item) => {
      const effectiveRaw =
        typeof item.effective_date === 'string' ? item.effective_date.trim() : '';
      const dateRaw = typeof item.date === 'string' ? item.date.trim() : '';
      return effectiveRaw.length > 0 ? effectiveRaw : dateRaw;
    },
    (item) => item.USD,
  );
}

export function normalizeDolarApiPayload(raw: unknown): BcvRatePoint[] {
  return normalizeRatePayload(
    raw,
    (item) => (typeof item.fecha === 'string' ? item.fecha.trim() : ''),
    (item) => item.promedio,
  );
}

export function getLatestBcvRate(series: BcvRateSeries | null): BcvRatePoint | null {
  if (!series || series.points.length === 0) {
    return null;
  }

  return series.points[series.points.length - 1] ?? null;
}

/**
 * Merges a live BCV rate series with supplemental historical points.
 * Live points always take precedence for overlapping dates.
 */
export function mergeBcvSeriesPoints(
  liveSeries: BcvRateSeries | null,
  supplementalPoints: readonly BcvRatePoint[],
): BcvRateSeries | null {
  if (supplementalPoints.length === 0) {
    return liveSeries;
  }

  const byDate = new Map<IsoDateString, number>();
  for (const point of supplementalPoints) {
    const validRate = positiveRateOrNull(point.rateBs);
    if (isValidIsoDate(point.date) && validRate !== null) {
      byDate.set(point.date, validRate);
    }
  }

  if (liveSeries) {
    for (const point of liveSeries.points) {
      const validRate = positiveRateOrNull(point.rateBs);
      if (isValidIsoDate(point.date) && validRate !== null) {
        byDate.set(point.date, validRate);
      }
    }
  }

  if (byDate.size === 0) {
    return liveSeries;
  }

  return {
    provider: liveSeries?.provider ?? 'bcv-today',
    fetchedAt: liveSeries?.fetchedAt ?? '',
    points: toSortedUniquePoints(byDate),
  };
}

export function lookupBcvRateForDate(
  series: BcvRateSeries | null,
  requestedDate: IsoDateString,
): BcvDateLookupResult {
  if (!series || series.points.length === 0 || !isValidIsoDate(requestedDate)) {
    return {
      status: 'unavailable',
      requestedDate,
      effectiveDate: null,
      rateBs: null,
    };
  }

  const { points } = series;
  const first = points[0];
  const last = points[points.length - 1];

  if (!first || !last) {
    return {
      status: 'unavailable',
      requestedDate,
      effectiveDate: null,
      rateBs: null,
    };
  }

  if (requestedDate < first.date) {
    return {
      status: 'before-history',
      requestedDate,
      effectiveDate: null,
      rateBs: null,
    };
  }

  if (requestedDate > last.date) {
    return {
      status: 'latest-fallback',
      requestedDate,
      effectiveDate: last.date,
      rateBs: last.rateBs,
    };
  }

  // Binary search for greatest index where points[i].date <= requestedDate
  let low = 0;
  let high = points.length - 1;
  let matchIndex = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const midPoint = points[mid];
    if (!midPoint) {
      break;
    }

    if (midPoint.date === requestedDate) {
      return {
        status: 'exact',
        requestedDate,
        effectiveDate: midPoint.date,
        rateBs: midPoint.rateBs,
      };
    }

    if (midPoint.date < requestedDate) {
      matchIndex = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  const prior = points[matchIndex];
  if (!prior) {
    return {
      status: 'unavailable',
      requestedDate,
      effectiveDate: null,
      rateBs: null,
    };
  }

  return {
    status: 'prior-business-day',
    requestedDate,
    effectiveDate: prior.date,
    rateBs: prior.rateBs,
  };
}
