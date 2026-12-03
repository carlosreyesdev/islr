import { describe, expect, it } from 'vitest';
import {
  compareDeductionRegimes,
  evaluateHousingDeductionCap,
  evaluateItemizedDeductionTotals,
} from './deductions.js';
import { createDefaultFiscalParameters, OFFICIAL_FISCAL_PARAMETERS } from './fiscal-parameters.js';
import { utToBs } from './numeric.js';

const ut = OFFICIAL_FISCAL_PARAMETERS.utValueBs;
const ZERO_CREDITS = Object.freeze({ withholdingsBs: 0, advancesBs: 0, priorCreditsBs: 0 });

describe('deductions', () => {
  describe('evaluateHousingDeductionCap', () => {
    it('returns zeroed totals when housingType is none', () => {
      expect(evaluateHousingDeductionCap('none', 999999, OFFICIAL_FISCAL_PARAMETERS)).toEqual({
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

    it('enforces 1,000 UT cap on mortgage interest and 800 UT cap on primary residence rent', () => {
      const mortgageCapped = evaluateHousingDeductionCap(
        'mortgage',
        utToBs(1300, ut),
        OFFICIAL_FISCAL_PARAMETERS,
      );
      expect(mortgageCapped.isCapped).toBe(true);
      expect(mortgageCapped.allowedUt).toBe(1000);
      expect(mortgageCapped.excessUt).toBe(300);

      const mortgageExact = evaluateHousingDeductionCap(
        'mortgage',
        utToBs(1000, ut),
        OFFICIAL_FISCAL_PARAMETERS,
      );
      expect(mortgageExact.isCapped).toBe(false);
      expect(mortgageExact.allowedUt).toBe(1000);
      expect(mortgageExact.excessUt).toBe(0);

      const rentCapped = evaluateHousingDeductionCap(
        'rent',
        utToBs(950, ut),
        OFFICIAL_FISCAL_PARAMETERS,
      );
      expect(rentCapped.isCapped).toBe(true);
      expect(rentCapped.allowedUt).toBe(800);
      expect(rentCapped.excessUt).toBe(150);
    });

    it('respects custom housing caps including 0 UT cap', () => {
      const custom = createDefaultFiscalParameters();
      custom.rentCapUt = 0;

      const capped = evaluateHousingDeductionCap('rent', utToBs(200, ut), custom);
      expect(capped.isCapped).toBe(true);
      expect(capped.allowedUt).toBe(0);
      expect(capped.allowedBs).toBe(0);
      expect(capped.excessUt).toBe(200);
    });
  });

  describe('evaluateItemizedDeductionTotals', () => {
    it('aggregates uncapped categories + capped housing and computes reference USD', () => {
      const totals = evaluateItemizedDeductionTotals(
        {
          educationBs: utToBs(300, ut),
          hcmInsuranceBs: utToBs(200, ut),
          medicalServicesBs: utToBs(100, ut),
          housingType: 'rent',
          housingAmountBs: utToBs(1000, ut), // capped to 800 UT
        },
        OFFICIAL_FISCAL_PARAMETERS,
        65,
      );

      expect(totals.totalEnteredUt).toBe(1600);
      expect(totals.totalAllowedUt).toBe(1400);
      expect(totals.totalEnteredUsd).toBeGreaterThan(0);
      expect(totals.totalAllowedUsd).toBeGreaterThan(0);
      expect(totals.hasAnyEnteredAmount).toBe(true);
    });
  });

  describe('compareDeductionRegimes', () => {
    it('recommends itemized with exact savings when itemized > 774 UT', () => {
      const comparison = compareDeductionRegimes({
        fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
        annualNetEnrichmentBs: utToBs(2774, ut),
        itemizedDeductions: { totalAllowedUt: 1400, totalAllowedBs: utToBs(1400, ut) },
        regimeSelection: 'auto',
        dependentCount: 0,
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });

      expect(comparison.recommendation).toBe('itemized');
      expect(comparison.optimalRegime).toBe('itemized');
      expect(comparison.activeRegime).toBe('itemized');
      expect(comparison.isTie).toBe(false);
      expect(comparison.isSuboptimalManualSelection).toBe(false);
      expect(comparison.savingsUt).toBeGreaterThan(0);
      expect(comparison.savingsBs).toBeGreaterThan(0);
      expect(comparison.deductionDeltaUt).toBe(626);
    });

    it('recommends single when itemized < 774 UT and flags manual suboptimal penalty', () => {
      const comparison = compareDeductionRegimes({
        fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
        annualNetEnrichmentBs: utToBs(2500, ut),
        itemizedDeductions: { totalAllowedUt: 300, totalAllowedBs: utToBs(300, ut) },
        regimeSelection: 'itemized',
        dependentCount: 0,
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });

      expect(comparison.recommendation).toBe('single');
      expect(comparison.optimalRegime).toBe('single');
      expect(comparison.activeRegime).toBe('itemized');
      expect(comparison.isSuboptimalManualSelection).toBe(true);
      expect(comparison.manualSelectionPenaltyBs).toBe(comparison.savingsBs);
      expect(comparison.manualSelectionPenaltyUt).toBe(comparison.savingsUt);
    });

    it('detects tie-zero-tax and tie-equal-tax accurately', () => {
      const zeroTie = compareDeductionRegimes({
        fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
        annualNetEnrichmentBs: utToBs(500, ut),
        itemizedDeductions: { totalAllowedUt: 900, totalAllowedBs: utToBs(900, ut) },
        regimeSelection: 'auto',
        dependentCount: 0,
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });
      expect(zeroTie.recommendation).toBe('tie-zero-tax');
      expect(zeroTie.isTie).toBe(true);
      expect(zeroTie.savingsBs).toBe(0);

      const equalTie = compareDeductionRegimes({
        fiscalParameters: OFFICIAL_FISCAL_PARAMETERS,
        annualNetEnrichmentBs: utToBs(2500, ut),
        itemizedDeductions: { totalAllowedUt: 774, totalAllowedBs: utToBs(774, ut) },
        regimeSelection: 'auto',
        dependentCount: 0,
        credits: ZERO_CREDITS,
        globalReferenceRateBs: 65,
      });
      expect(equalTie.recommendation).toBe('tie-equal-tax');
      expect(equalTie.isTie).toBe(true);
      expect(equalTie.savingsBs).toBe(0);
    });
  });
});
