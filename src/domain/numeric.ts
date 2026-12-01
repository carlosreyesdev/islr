const SINGLE_DECIMAL_PATTERN = /^[+-]?\d+([.,]\d+)?$/;
const ES_VE_THOUSANDS_PATTERN = /^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/;
const STRICT_INTEGER_PATTERN = /^[+-]?\d+$/;

const numberFormatCache = new Map<string, Intl.NumberFormat>();

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function shiftDecimal(value: number, exponentDelta: number): number {
  if (exponentDelta === 0 || value === 0) {
    return value;
  }

  const [mantissa, currentExponent] = value.toString().split('e');
  const nextExponent = (currentExponent ? Number.parseInt(currentExponent, 10) : 0) + exponentDelta;
  return Number(`${mantissa}e${nextExponent}`);
}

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

/**
 * Deterministic half-away-from-zero rounding with finite guards.
 * Avoids binary floating-point boundary drift (e.g. `1.005` -> `1.01`).
 */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  const safeDecimals = Number.isInteger(decimals) && decimals >= 0 && decimals <= 12 ? decimals : 0;
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);

  const shifted = shiftDecimal(abs, safeDecimals);
  if (!Number.isFinite(shifted)) {
    return normalizeZero(value);
  }

  const rounded = Math.floor(shifted + 0.5);
  const result = sign * shiftDecimal(rounded, -safeDecimals);
  return Number.isFinite(result) ? normalizeZero(result) : 0;
}

export function roundBs(value: number): number {
  return roundTo(value, 2);
}

export function roundUsd(value: number): number {
  return roundTo(value, 2);
}

export function roundUt(value: number): number {
  return roundTo(value, 4);
}

export function roundRate(value: number): number {
  return roundTo(value, 4);
}

export function bsToUt(amountBs: number, utValueBs: number): number {
  if (!Number.isFinite(amountBs) || !Number.isFinite(utValueBs) || utValueBs <= 0) {
    return 0;
  }
  return roundUt(amountBs / utValueBs);
}

export function utToBs(amountUt: number, utValueBs: number): number {
  if (!Number.isFinite(amountUt) || !Number.isFinite(utValueBs) || utValueBs <= 0) {
    return 0;
  }
  return roundBs(amountUt * utValueBs);
}

export function usdToBs(amountUsd: number, rateBsPerUsd: number): number {
  if (!Number.isFinite(amountUsd) || !Number.isFinite(rateBsPerUsd) || rateBsPerUsd <= 0) {
    return 0;
  }
  return roundBs(amountUsd * roundRate(rateBsPerUsd));
}

export function bsToUsd(amountBs: number, rateBsPerUsd: number): number | null {
  if (!Number.isFinite(amountBs) || !Number.isFinite(rateBsPerUsd) || rateBsPerUsd <= 0) {
    return null;
  }
  return roundUsd(amountBs / rateBsPerUsd);
}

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
