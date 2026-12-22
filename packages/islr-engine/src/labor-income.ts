import type { FiscalParameters } from './fiscal-parameters.js';
import { bsToUt, roundBs, roundUt, safeNonNegative, utToBs } from './numeric.js';

export const YEAR_END_BONUS_EXEMPT_PERCENT = 25;

export interface LaborIncomeAmountsBs {
  /** Regular and permanent personal-services income under an employment relationship (Art. 31). */
  regularPermanentBs: number;
  /** Accidental or non-permanent perceptions (Art. 31). */
  accidentalNonPermanentBs: number;
  /** Year-end bonuses / aguinaldos (Art. 31 Parágrafo Único num. 3). */
  yearEndBonusBs: number;
}

export interface LaborIncomeBreakdown {
  regularPermanentBs: number;
  regularPermanentUt: number;

  accidentalNonPermanentBs: number;
  accidentalNonPermanentUt: number;
  accidentalExemptLimitUt: number;
  accidentalExemptBs: number;
  accidentalExemptUt: number;
  accidentalTaxableBs: number;
  accidentalTaxableUt: number;

  yearEndBonusBs: number;
  yearEndBonusUt: number;
  yearEndBonusExemptPercent: number;
  yearEndBonusExemptLimitBs: number;
  yearEndBonusExemptBs: number;
  yearEndBonusExemptUt: number;
  yearEndBonusTaxableBs: number;
  yearEndBonusTaxableUt: number;

  totalLaborBs: number;
  totalLaborUt: number;
  taxableLaborBs: number;
  taxableLaborUt: number;
}

/**
 * Pure Art. 31 labor-income depuration for resident employees:
 * - Regular/permanent income is taxable net enrichment.
 * - Accidental/non-permanent perceptions are exempt only up to the remaining exempt-base room
 *   (8.400 UT minus regular income); the excess is taxable.
 * - Year-end bonuses/aguinaldos are excluded up to 25% of annual regular remuneration;
 *   the excess is taxable.
 */
export function calculateLaborIncome(
  amounts: LaborIncomeAmountsBs,
  fiscalParameters: Pick<FiscalParameters, 'utValueBs' | 'exemptBaseUt'>,
): LaborIncomeBreakdown {
  const utValueBs = safeNonNegative(fiscalParameters.utValueBs);

  const regularPermanentBs = roundBs(safeNonNegative(amounts.regularPermanentBs));
  const accidentalNonPermanentBs = roundBs(safeNonNegative(amounts.accidentalNonPermanentBs));
  const yearEndBonusBs = roundBs(safeNonNegative(amounts.yearEndBonusBs));

  const regularPermanentUt = bsToUt(regularPermanentBs, utValueBs);
  const accidentalNonPermanentUt = bsToUt(accidentalNonPermanentBs, utValueBs);
  const yearEndBonusUt = bsToUt(yearEndBonusBs, utValueBs);

  const accidentalExemptLimitUt = roundUt(safeNonNegative(fiscalParameters.exemptBaseUt));
  const remainingExemptRoomUt = roundUt(Math.max(0, accidentalExemptLimitUt - regularPermanentUt));
  const accidentalExemptUt = roundUt(Math.min(accidentalNonPermanentUt, remainingExemptRoomUt));
  const accidentalExemptBs =
    accidentalExemptUt >= accidentalNonPermanentUt
      ? accidentalNonPermanentBs
      : Math.min(accidentalNonPermanentBs, utToBs(accidentalExemptUt, utValueBs));
  const accidentalTaxableBs = roundBs(Math.max(0, accidentalNonPermanentBs - accidentalExemptBs));
  const accidentalTaxableUt = roundUt(Math.max(0, accidentalNonPermanentUt - accidentalExemptUt));

  const yearEndBonusExemptLimitBs = roundBs(
    regularPermanentBs * (YEAR_END_BONUS_EXEMPT_PERCENT / 100),
  );
  const yearEndBonusExemptBs = Math.min(yearEndBonusBs, yearEndBonusExemptLimitBs);
  const yearEndBonusTaxableBs = roundBs(Math.max(0, yearEndBonusBs - yearEndBonusExemptBs));
  const yearEndBonusExemptUt = bsToUt(yearEndBonusExemptBs, utValueBs);
  const yearEndBonusTaxableUt = bsToUt(yearEndBonusTaxableBs, utValueBs);

  const totalLaborBs = roundBs(regularPermanentBs + accidentalNonPermanentBs + yearEndBonusBs);
  const taxableLaborBs = roundBs(regularPermanentBs + accidentalTaxableBs + yearEndBonusTaxableBs);

  return {
    regularPermanentBs,
    regularPermanentUt,

    accidentalNonPermanentBs,
    accidentalNonPermanentUt,
    accidentalExemptLimitUt,
    accidentalExemptBs,
    accidentalExemptUt,
    accidentalTaxableBs,
    accidentalTaxableUt,

    yearEndBonusBs,
    yearEndBonusUt,
    yearEndBonusExemptPercent: YEAR_END_BONUS_EXEMPT_PERCENT,
    yearEndBonusExemptLimitBs,
    yearEndBonusExemptBs,
    yearEndBonusExemptUt,
    yearEndBonusTaxableBs,
    yearEndBonusTaxableUt,

    totalLaborBs,
    totalLaborUt: bsToUt(totalLaborBs, utValueBs),
    taxableLaborBs,
    taxableLaborUt: bsToUt(taxableLaborBs, utValueBs),
  };
}
