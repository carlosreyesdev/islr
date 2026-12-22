import {
  type BcvRatePoint,
  createDefaultFiscalParameters,
  type FiscalParameters,
  lookupBcvRateForDate,
} from '@carlosreyesdev/islr-engine';

const BCV_EUR_UT_LAST_FISCAL_YEAR = 2028;

/**
 * Resolves the UT value for the fiscal year using the COT Art. 356 transitional rule:
 * until 2028-12-31, 1 UT equals the official BCV EUR/Bs rate (currency of highest value).
 * For future years before closure, falls back to the latest published EUR point; for 2029+
 * (INPC monthly regime) keeps the supplied fallback/manual value.
 */
export function resolveEffectiveFiscalParameters(
  customParameters: FiscalParameters | null,
  bcvRates: readonly BcvRatePoint[],
): FiscalParameters {
  const base = customParameters ?? createDefaultFiscalParameters();

  if (base.utReference.basis !== 'bcv-eur') {
    return base;
  }

  if (base.fiscalYear > BCV_EUR_UT_LAST_FISCAL_YEAR) {
    return base;
  }

  const closingDate = `${base.fiscalYear}-12-31`;
  const lookup = lookupBcvRateForDate(bcvRates, closingDate, 'EUR');
  if (lookup.rateBs === null || lookup.effectiveDate === null) {
    return base;
  }

  return {
    ...base,
    utValueBs: lookup.rateBs,
    utReference: {
      ...base.utReference,
      effectiveDate: lookup.effectiveDate,
    },
  };
}
