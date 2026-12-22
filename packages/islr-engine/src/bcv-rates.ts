import { positiveRateOrNull } from './numeric.js';

export type IsoDateString = string;

export type BcvCurrency = 'USD' | 'EUR';

export const BCV_CURRENCIES: readonly BcvCurrency[] = ['USD', 'EUR'];

export interface BcvRatePoint {
  /** Official BCV validity / value date (Fecha Valor), YYYY-MM-DD */
  date: IsoDateString;
  /** Currency quoted against Bolívares (USD for income conversion, EUR for UT reference) */
  currency: BcvCurrency;
  /** Official currency/Bs exchange rate rounded to 4 decimals (> 0) */
  rateBs: number;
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

function isBcvCurrency(value: unknown): value is BcvCurrency {
  return value === 'USD' || value === 'EUR';
}

function pointKey(point: Pick<BcvRatePoint, 'currency' | 'date'>): string {
  return `${point.currency}|${point.date}`;
}

function toSortedUniquePoints(entries: Map<string, BcvRatePoint>): BcvRatePoint[] {
  return Array.from(entries.values()).sort(
    (a, b) => a.date.localeCompare(b.date) || a.currency.localeCompare(b.currency),
  );
}

function collectValidPoints(
  target: Map<string, BcvRatePoint>,
  points: readonly BcvRatePoint[] | null | undefined,
): void {
  if (!points) {
    return;
  }
  for (const point of points) {
    const trimmedDate = typeof point.date === 'string' ? point.date.trim() : '';
    const validRate = positiveRateOrNull(point.rateBs);
    if (isValidIsoDate(trimmedDate) && isBcvCurrency(point.currency) && validRate !== null) {
      target.set(pointKey({ currency: point.currency, date: trimmedDate }), {
        date: trimmedDate,
        currency: point.currency,
        rateBs: validRate,
      });
    }
  }
}

/**
 * Validates, rounds (4 decimals), deduplicates by `(currency, date)` (last entry wins),
 * and sorts ascending by date then currency into a normalized list.
 */
export function normalizeBcvRatePoints(
  points: readonly BcvRatePoint[] | null | undefined,
): BcvRatePoint[] {
  if (!points || points.length === 0) {
    return [];
  }

  const byKey = new Map<string, BcvRatePoint>();
  collectValidPoints(byKey, points);
  return toSortedUniquePoints(byKey);
}

/**
 * Merges a primary BCV rate list with supplemental historical points.
 * Primary points always take precedence for overlapping `(currency, date)` keys.
 */
export function mergeBcvRatePoints(
  primaryPoints: readonly BcvRatePoint[] | null | undefined,
  supplementalPoints: readonly BcvRatePoint[] | null | undefined,
): BcvRatePoint[] {
  const byKey = new Map<string, BcvRatePoint>();
  collectValidPoints(byKey, supplementalPoints);
  collectValidPoints(byKey, primaryPoints);
  return toSortedUniquePoints(byKey);
}

/**
 * Returns the latest rate point for a currency from a normalized/sorted BCV rate list.
 */
export function getLatestBcvRate(
  points: readonly BcvRatePoint[] | null | undefined,
  currency: BcvCurrency = 'USD',
): BcvRatePoint | null {
  if (!points || points.length === 0) {
    return null;
  }

  let latest: BcvRatePoint | null = null;
  for (const point of points) {
    if (point.currency !== currency) {
      continue;
    }
    if (latest === null || point.date >= latest.date) {
      latest = point;
    }
  }
  return latest;
}

/**
 * Looks up the effective BCV rate for `requestedDate` and `currency` using binary search over
 * the filtered ascending unique list of `BcvRatePoint`s.
 */
export function lookupBcvRateForDate(
  points: readonly BcvRatePoint[] | null | undefined,
  requestedDate: IsoDateString,
  currency: BcvCurrency = 'USD',
): BcvDateLookupResult {
  if (!points || points.length === 0 || !isValidIsoDate(requestedDate)) {
    return {
      status: 'unavailable',
      requestedDate,
      effectiveDate: null,
      rateBs: null,
    };
  }

  const currencyPoints = points.filter((point) => point.currency === currency);
  const first = currencyPoints[0];
  const last = currencyPoints[currencyPoints.length - 1];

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
  let high = currencyPoints.length - 1;
  let matchIndex = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const midPoint = currencyPoints[mid];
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

  const prior = currencyPoints[matchIndex];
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
