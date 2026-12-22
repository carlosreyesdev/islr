import { describe, expect, it } from 'vitest';
import {
  compareDeductionRegimes,
  evaluateHousingDeductionCap,
  evaluateItemizedDeductionTotals,
} from './deductions.js';
import { createDefaultFiscalParameters, OFFICIAL_FISCAL_PARAMETERS } from './fiscal-parameters.js';
import { utToBs } from './numeric.js';

const TEST_UT_BS = 1000;
const TEST_PARAMS = Object.freeze({
  ...createDefaultFiscalParameters(),
  utValueBs: TEST_UT_BS,
});
const ZERO_CREDITS = Object.freeze({ withholdingsBs: 0, advancesBs: 0, priorCreditsBs: 0 });

describe('deductions — reformed Art. 57', () => {
  describe('evaluateHousingDeductionCap', () => {
    it('returns zeroed totals when housingType is none', () => {
      expect(evaluateHousingDeductionCap('none', 999999, TEST_PARAMS)).toEqual({
        type: 'none',
        capUt: 0,
        capBs: 0,
        enteredBs: 0,
        enteredUt: 0,
        allowedBs: 0,
        allowedUt: 0,
        excessBs: 0,
        excessUt: 0,
        isCapped: false,
      });
    });

    it('enforces the unified 2.730 UT cap on mortgage interest or rent + condominium', () => {
      for (const housingType of ['mortgage', 'rent'] as const) {
        const capped = evaluateHousingDeductionCap(
          housingType,
          utToBs(3000, TEST_UT_BS),
          TEST_PARAMS,
        );
        expect(capped.isCapped).toBe(true);
        expect(capped.capUt).toBe(2730);
        expect(capped.allowedUt).toBe(2730);
        expect(capped.excessUt).toBe(270);

        const exact = evaluateHousingDeductionCap(
          housingType,
          utToBs(2730, TEST_UT_BS),
          TEST_PARAMS,
        );
        expect(exact.isCapped).toBe(false);
        expect(exact.allowedUt).toBe(2730);
        expect(exact.excessUt).toBe(0);
      }
    });

    it('respects custom housing caps including 0 UT cap', () => {
      const custom = createDefaultFiscalParameters();
      custom.utValueBs = TEST_UT_BS;
      custom.housingCapUt = 0;

      const capped = evaluateHousingDeductionCap('rent', utToBs(200, TEST_UT_BS), custom);
      expect(capped.isCapped).toBe(true);
      expect(capped.allowedUt).toBe(0);
      expect(capped.excessUt).toBe(200);
    });
  });

  describe('evaluateItemizedDeductionTotals', () => {
    it('applies per-category caps and the joint global cap', () => {
      const totals = evaluateItemizedDeductionTotals(
        {
          educationBs: utToBs(3000, TEST_UT_BS), // cap 2,730
          healthBs: utToBs(12000, TEST_UT_BS), // cap 10,920
          catastrophicHealth: false,
          housingType: 'rent',
          housingAmountBs: utToBs(3000, TEST_UT_BS), // cap 2,730
          foodBs: utToBs(3000, TEST_UT_BS), // cap 2,730
          clothingBs: utToBs(3000, TEST_UT_BS), // cap 2,730
        },
        TEST_PARAMS,
        utToBs(1_000_000, TEST_UT_BS), // gross high enough that 50% does not bind
        65,
      );

      expect(totals.education.allowedUt).toBe(2730);
      expect(totals.education.excessUt).toBe(270);
      expect(totals.health.allowedUt).toBe(10920);
      expect(totals.health.excessUt).toBe(1080);
      expect(totals.housing.allowedUt).toBe(2730);
      expect(totals.food.allowedUt).toBe(2730);
      expect(totals.clothing.allowedUt).toBe(2730);

      expect(totals.totalAllowedByCategoryUt).toBe(21840);
      expect(totals.globalCapUt).toBe(10920);
      expect(totals.globalCapApplied).toBe(true);
      expect(totals.totalAllowedUt).toBe(10920);
      expect(totals.globalExcessUt).toBe(10920);
      expect(totals.isGlobalCapLimitedByGrossIncome).toBe(false);
      expect(totals.totalAllowedUsd).toBeGreaterThan(0);
    });

    it('raises health and global caps under certified catastrophic disease expenses', () => {
      const totals = evaluateItemizedDeductionTotals(
        {
          educationBs: 0,
          healthBs: utToBs(30000, TEST_UT_BS), // cap 25,200 under catastrophic regime
          catastrophicHealth: true,
          housingType: 'none',
          housingAmountBs: 0,
          foodBs: 0,
          clothingBs: 0,
        },
        TEST_PARAMS,
        utToBs(1_000_000, TEST_UT_BS),
        65,
      );

      expect(totals.health.capUt).toBe(25200);
      expect(totals.health.allowedUt).toBe(25200);
      expect(totals.health.excessUt).toBe(4800);
      expect(totals.globalCapUt).toBe(25200);
      expect(totals.totalAllowedUt).toBe(25200);
    });

    it('caps the joint deduction at 50% of annual gross taxable income when lower', () => {
      const totals = evaluateItemizedDeductionTotals(
        {
          educationBs: utToBs(2000, TEST_UT_BS),
          healthBs: utToBs(8000, TEST_UT_BS),
          catastrophicHealth: false,
          housingType: 'none',
          housingAmountBs: 0,
          foodBs: 0,
          clothingBs: 0,
        },
        TEST_PARAMS,
        utToBs(10000, TEST_UT_BS), // 50% = 5,000 UT
        65,
      );

      expect(totals.totalAllowedByCategoryUt).toBe(10000);
      expect(totals.grossIncomeGlobalCapBs).toBe(utToBs(5000, TEST_UT_BS));
      expect(totals.isGlobalCapLimitedByGrossIncome).toBe(true);
      expect(totals.globalCapUt).toBe(5000);
      expect(totals.globalCapApplied).toBe(true);
      expect(totals.totalAllowedUt).toBe(5000);
      expect(totals.globalExcessUt).toBe(5000);
    });

    it('returns zero totals and reference USD when no deductions are entered', () => {
      const totals = evaluateItemizedDeductionTotals(
        {
          educationBs: 0,
          healthBs: 0,
          catastrophicHealth: false,
          housingType: 'none',
          housingAmountBs: 0,
          foodBs: 0,
          clothingBs: 0,
        },
        TEST_PARAMS,
        utToBs(20000, TEST_UT_BS),
        65,
      );

      expect(totals.hasAnyEnteredAmount).toBe(false);
      expect(totals.totalEnteredUt).toBe(0);
      expect(totals.totalAllowedUt).toBe(0);
      expect(totals.globalCapApplied).toBe(false);
      expect(totals.totalAllowedUsd).toBe(0);
    });
  });

  describe('compareDeductionRegimes', () => {
    it('recommends detailed deductions with exact savings when they reduce the tax', () => {
      const comparison = compareDeductionRegimes({
        fiscalParameters: TEST_PARAMS,
        annualNetEnrichmentBs: utToBs(20000, TEST_UT_BS),
        itemizedDeductions: { totalAllowedUt: 5000, totalAllowedBs: utToBs(5000, TEST_UT_BS) },
        regimeSelection: 'auto',
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });

      // Single: 20,000 * 14% - 1,736 = 1,064 UT
      // Detailed: (20,000 - 5,000) * 9% - 896 = 454 UT
      expect(comparison.singleResult.fiscalYearTaxUt).toBe(1064);
      expect(comparison.itemizedResult.fiscalYearTaxUt).toBe(454);
      expect(comparison.recommendation).toBe('itemized');
      expect(comparison.optimalRegime).toBe('itemized');
      expect(comparison.activeRegime).toBe('itemized');
      expect(comparison.isTie).toBe(false);
      expect(comparison.isSuboptimalManualSelection).toBe(false);
      expect(comparison.savingsUt).toBe(610);
      expect(comparison.savingsBs).toBe(610000);
    });

    it('flags a manual single selection as suboptimal when detailed deductions would save tax', () => {
      const comparison = compareDeductionRegimes({
        fiscalParameters: TEST_PARAMS,
        annualNetEnrichmentBs: utToBs(20000, TEST_UT_BS),
        itemizedDeductions: { totalAllowedUt: 5000, totalAllowedBs: utToBs(5000, TEST_UT_BS) },
        regimeSelection: 'single',
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });

      expect(comparison.optimalRegime).toBe('itemized');
      expect(comparison.activeRegime).toBe('single');
      expect(comparison.isSuboptimalManualSelection).toBe(true);
      expect(comparison.manualSelectionPenaltyBs).toBe(comparison.savingsBs);
      expect(comparison.manualSelectionPenaltyUt).toBe(comparison.savingsUt);
    });

    it('detects tie-zero-tax and tie-equal-tax accurately', () => {
      const zeroTie = compareDeductionRegimes({
        fiscalParameters: TEST_PARAMS,
        annualNetEnrichmentBs: utToBs(5000, TEST_UT_BS),
        itemizedDeductions: { totalAllowedUt: 1000, totalAllowedBs: utToBs(1000, TEST_UT_BS) },
        regimeSelection: 'auto',
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });
      expect(zeroTie.recommendation).toBe('tie-zero-tax');
      expect(zeroTie.isTie).toBe(true);
      expect(zeroTie.savingsBs).toBe(0);

      const equalTie = compareDeductionRegimes({
        fiscalParameters: TEST_PARAMS,
        annualNetEnrichmentBs: utToBs(20000, TEST_UT_BS),
        itemizedDeductions: { totalAllowedUt: 0, totalAllowedBs: 0 },
        regimeSelection: 'auto',
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });
      expect(equalTie.recommendation).toBe('tie-equal-tax');
      expect(equalTie.isTie).toBe(true);
      expect(equalTie.savingsBs).toBe(0);
      expect(equalTie.activeRegime).toBe('single');
    });

    it('uses the official UT-linked parameter defaults', () => {
      expect(OFFICIAL_FISCAL_PARAMETERS.globalDeductionCapUt).toBe(10920);
      expect(OFFICIAL_FISCAL_PARAMETERS.globalCatastrophicDeductionCapUt).toBe(25200);
      expect(OFFICIAL_FISCAL_PARAMETERS.globalDeductionGrossIncomeCapPercent).toBe(50);
    });
  });
});
