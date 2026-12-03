export function normalizeZero(value: number): number {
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

export function safeNonNegative(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return value;
}

export function safePositiveOrNull(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}

export function positiveRateOrNull(value: number | null | undefined): number | null {
  const safe = safePositiveOrNull(value);
  if (safe === null) {
    return null;
  }
  const rounded = roundRate(safe);
  return rounded > 0 ? rounded : null;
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

export function toReferenceUsd(amountBs: number, referenceRateBs: number | null): number | null {
  const safeRate = safePositiveOrNull(referenceRateBs);
  if (safeRate === null) {
    return null;
  }
  return bsToUsd(amountBs, safeRate);
}
