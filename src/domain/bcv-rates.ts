import { type IsoDateString, isValidIsoDate } from '../engine/bcv-rates';

export {
  type BcvDateLookupResult,
  type BcvLookupStatus,
  type BcvProviderId,
  type BcvRatePoint,
  type BcvRateSeries,
  getCaracasTodayIsoDate,
  getLatestBcvRate,
  type IsoDateString,
  isValidIsoDate,
  lookupBcvRateForDate,
  MAX_VALID_YEAR,
  MIN_VALID_YEAR,
  mergeBcvSeriesPoints,
  normalizeBcvTodayPayload,
  normalizeDolarApiPayload,
} from '../engine/bcv-rates';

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
