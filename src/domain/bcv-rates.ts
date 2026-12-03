import {
  type BcvDateLookupResult,
  type BcvRatePoint,
  getLatestBcvRate as getLatestEngineBcvRate,
  type IsoDateString,
  isValidIsoDate,
  lookupBcvRateForDate as lookupEngineBcvRateForDate,
  mergeBcvRatePoints,
  normalizeBcvRatePoints,
} from '@carlosreyesdev/islr-engine';

export {
  type BcvDateLookupResult,
  type BcvLookupStatus,
  type BcvRatePoint,
  getCaracasTodayIsoDate,
  type IsoDateString,
  isValidIsoDate,
  MAX_VALID_YEAR,
  MIN_VALID_YEAR,
  mergeBcvRatePoints,
  normalizeBcvRatePoints,
} from '@carlosreyesdev/islr-engine';

export type BcvProviderId = 'bcv-today' | 'dolarapi';

export interface BcvRateSeries {
  provider: BcvProviderId;
  fetchedAt: string;
  /** Strictly ascending unique effective dates */
  points: readonly BcvRatePoint[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeProviderPayload(
  raw: unknown,
  extractDate: (item: Record<string, unknown>) => string,
  extractRate: (item: Record<string, unknown>) => unknown,
): BcvRatePoint[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const candidatePoints: BcvRatePoint[] = [];
  for (const item of raw) {
    if (!isRecord(item)) {
      continue;
    }

    const date = extractDate(item);
    const rateBs = extractRate(item);
    if (typeof rateBs !== 'number') {
      continue;
    }

    candidatePoints.push({ date, rateBs });
  }

  return normalizeBcvRatePoints(candidatePoints);
}

export function normalizeBcvTodayPayload(raw: unknown): BcvRatePoint[] {
  return normalizeProviderPayload(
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
  return normalizeProviderPayload(
    raw,
    (item) => (typeof item.fecha === 'string' ? item.fecha.trim() : ''),
    (item) => item.promedio,
  );
}

export function getLatestBcvRate(series: BcvRateSeries | null): BcvRatePoint | null {
  return getLatestEngineBcvRate(series?.points ?? null);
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

  const mergedPoints = mergeBcvRatePoints(liveSeries?.points ?? null, supplementalPoints);
  if (mergedPoints.length === 0) {
    return liveSeries;
  }

  return {
    provider: liveSeries?.provider ?? 'bcv-today',
    fetchedAt: liveSeries?.fetchedAt ?? '',
    points: mergedPoints,
  };
}

export function lookupBcvRateForDate(
  series: BcvRateSeries | null,
  requestedDate: IsoDateString,
): BcvDateLookupResult {
  return lookupEngineBcvRateForDate(series?.points ?? null, requestedDate);
}

/**
 * Formats an ISO `YYYY-MM-DD` date string as Venezuelan `DD/MM/YYYY` without timezone drift.
 */
export function formatDateEsVe(isoDate: IsoDateString): string {
  const trimmed = isoDate.trim();
  if (!isValidIsoDate(trimmed)) {
    return isoDate;
  }

  const [year, month, day] = trimmed.split('-');
  return `${day}/${month}/${year}`;
}
