import { describe, expect, it } from 'vitest';
import { createDefaultFiscalParameters } from './fiscal-parameters.js';
import { calculateLaborIncome } from './labor-income.js';
import { utToBs } from './numeric.js';

const TEST_PARAMS = Object.freeze({
  ...createDefaultFiscalParameters(),
  utValueBs: 1000,
});

describe('calculateLaborIncome (Art. 31)', () => {
  it('taxes regular permanent income and keeps accidental income exempt while combined <= 8.400 UT', () => {
    const result = calculateLaborIncome(
      {
        regularPermanentBs: utToBs(5000, 1000),
        accidentalNonPermanentBs: utToBs(2000, 1000),
        yearEndBonusBs: 0,
      },
      TEST_PARAMS,
    );

    expect(result.regularPermanentUt).toBe(5000);
    expect(result.accidentalExemptUt).toBe(2000);
    expect(result.accidentalTaxableUt).toBe(0);
    expect(result.accidentalTaxableBs).toBe(0);
    expect(result.taxableLaborUt).toBe(5000);
    expect(result.taxableLaborBs).toBe(utToBs(5000, 1000));
    expect(result.totalLaborUt).toBe(7000);
  });

  it('taxes only the excess of accidental income over the remaining 8.400 UT room', () => {
    const result = calculateLaborIncome(
      {
        regularPermanentBs: utToBs(5000, 1000),
        accidentalNonPermanentBs: utToBs(5000, 1000),
        yearEndBonusBs: 0,
      },
      TEST_PARAMS,
    );

    expect(result.accidentalExemptLimitUt).toBe(8400);
    expect(result.accidentalExemptUt).toBe(3400);
    expect(result.accidentalExemptBs).toBe(utToBs(3400, 1000));
    expect(result.accidentalTaxableUt).toBe(1600);
    expect(result.accidentalTaxableBs).toBe(utToBs(1600, 1000));
    expect(result.taxableLaborUt).toBe(6600);
  });

  it('fully taxes accidental income when regular income already exhausts the 8.400 UT limit', () => {
    const result = calculateLaborIncome(
      {
        regularPermanentBs: utToBs(9000, 1000),
        accidentalNonPermanentBs: utToBs(1000, 1000),
        yearEndBonusBs: 0,
      },
      TEST_PARAMS,
    );

    expect(result.accidentalExemptUt).toBe(0);
    expect(result.accidentalTaxableUt).toBe(1000);
    expect(result.taxableLaborUt).toBe(10000);
  });

  it('excludes year-end bonuses up to 25% of annual regular remuneration and taxes the excess', () => {
    const result = calculateLaborIncome(
      {
        regularPermanentBs: utToBs(4000, 1000),
        accidentalNonPermanentBs: 0,
        yearEndBonusBs: utToBs(1500, 1000),
      },
      TEST_PARAMS,
    );

    expect(result.yearEndBonusExemptPercent).toBe(25);
    expect(result.yearEndBonusExemptLimitBs).toBe(utToBs(1000, 1000));
    expect(result.yearEndBonusExemptUt).toBe(1000);
    expect(result.yearEndBonusTaxableUt).toBe(500);
    expect(result.yearEndBonusTaxableBs).toBe(utToBs(500, 1000));
    expect(result.taxableLaborUt).toBe(4500);
  });

  it('combines regular, accidental excess, and bonus excess in the taxable labor base', () => {
    const result = calculateLaborIncome(
      {
        regularPermanentBs: utToBs(5000, 1000),
        accidentalNonPermanentBs: utToBs(4000, 1000),
        yearEndBonusBs: utToBs(2000, 1000),
      },
      TEST_PARAMS,
    );

    expect(result.accidentalExemptUt).toBe(3400);
    expect(result.accidentalTaxableUt).toBe(600);
    expect(result.yearEndBonusExemptUt).toBe(1250);
    expect(result.yearEndBonusTaxableUt).toBe(750);
    expect(result.taxableLaborUt).toBe(6350);
    expect(result.taxableLaborBs).toBe(utToBs(6350, 1000));
  });

  it('returns zeros when no labor income is entered', () => {
    const result = calculateLaborIncome(
      { regularPermanentBs: 0, accidentalNonPermanentBs: 0, yearEndBonusBs: 0 },
      TEST_PARAMS,
    );

    expect(result.totalLaborUt).toBe(0);
    expect(result.taxableLaborUt).toBe(0);
  });
});
