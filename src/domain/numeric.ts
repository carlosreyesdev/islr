import { normalizeZero, roundBs, roundRate, roundTo, roundUsd } from '../engine/numeric';

export {
  bsToUsd,
  bsToUt,
  parseInteger,
  parseLocaleNumber,
  parsePositiveRate,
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
} from '../engine/numeric';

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
