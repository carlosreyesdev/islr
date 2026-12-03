import {
  normalizeZero,
  positiveRateOrNull,
  roundBs,
  roundRate,
  roundTo,
  roundUsd,
} from '@carlosreyesdev/islr-engine';

export {
  bsToUsd,
  bsToUt,
  normalizeZero,
  positiveRateOrNull,
  roundBs,
  roundRate,
  roundTo,
  roundUsd,
  roundUt,
  safeNonNegative,
  safePositiveOrNull,
  toReferenceUsd,
  usdToBs,
  utToBs,
} from '@carlosreyesdev/islr-engine';

const SINGLE_DECIMAL_PATTERN = /^[+-]?\d+([.,]\d+)?$/;
const ES_VE_THOUSANDS_PATTERN = /^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/;
const STRICT_INTEGER_PATTERN = /^[+-]?\d+$/;

/**
 * Parses Venezuelan (`es-VE`) and plain decimal numeric strings without ambiguity.
 * Accepts `"43"`, `"43,50"`, `"43.50"`, `"1.500,25"`, `"1.000.000"`.
 * Rejects empty strings, scientific notation, `"NaN"`, `"Infinity"`, and malformed separators.
 */
export function parseLocaleNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }

  let normalized: string;
  if (SINGLE_DECIMAL_PATTERN.test(trimmed)) {
    normalized = trimmed.replace(',', '.');
  } else if (ES_VE_THOUSANDS_PATTERN.test(trimmed)) {
    normalized = trimmed.replaceAll('.', '').replace(',', '.');
  } else {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  return normalizeZero(parsed);
}

export function parseInteger(raw: string): number | null {
  const trimmed = raw.trim();
  if (!STRICT_INTEGER_PATTERN.test(trimmed)) {
    return null;
  }

  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) {
    return null;
  }

  return normalizeZero(parsed);
}

export function parsePositiveRate(raw: string): number | null {
  const parsed = parseLocaleNumber(raw);
  return parsed !== null ? positiveRateOrNull(parsed) : null;
}

const numberFormatCache = new Map<string, Intl.NumberFormat>();

function getNumberFormatter(minDecimals: number, maxDecimals: number): Intl.NumberFormat {
  const key = `${minDecimals}:${maxDecimals}`;
  let formatter = numberFormatCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat('es-VE', {
      minimumFractionDigits: minDecimals,
      maximumFractionDigits: maxDecimals,
      useGrouping: true,
    });
    numberFormatCache.set(key, formatter);
  }
  return formatter;
}

export interface NumberFormatOptions {
  minDecimals?: number;
  maxDecimals?: number;
}

export function formatNumberEsVe(value: number, options?: NumberFormatOptions): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  const minDecimals = Math.max(0, options?.minDecimals ?? 0);
  const maxDecimals = Math.max(minDecimals, options?.maxDecimals ?? Math.max(minDecimals, 2));
  const rounded = roundTo(safeValue, maxDecimals);

  return getNumberFormatter(minDecimals, maxDecimals).format(normalizeZero(rounded));
}

export function formatBs(value: number): string {
  return `Bs. ${formatNumberEsVe(roundBs(value), { minDecimals: 2, maxDecimals: 2 })}`;
}

export function formatUsd(value: number): string {
  return `USD ${formatNumberEsVe(roundUsd(value), { minDecimals: 2, maxDecimals: 2 })}`;
}

export function formatRate(value: number): string {
  return `Bs. ${formatNumberEsVe(roundRate(value), { minDecimals: 2, maxDecimals: 4 })}`;
}

export function formatUt(value: number, options?: NumberFormatOptions): string {
  return `${formatNumberEsVe(value, options)} UT`;
}

export function formatPercent(value: number, decimals?: number): string {
  if (typeof decimals === 'number') {
    const safeDecimals = Math.max(0, decimals);
    return `${formatNumberEsVe(value, { minDecimals: safeDecimals, maxDecimals: safeDecimals })}%`;
  }
  return `${formatNumberEsVe(value, { minDecimals: 0, maxDecimals: 2 })}%`;
}

/**
 * Formats numbers for editable form controls without thousands separators,
 * using `,` for decimals per `es-VE` conventions.
 */
export function formatDraftNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  const normalized = normalizeZero(value);
  return String(normalized).replace('.', ',');
}
