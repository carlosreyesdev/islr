import {
  type BcvRatePoint,
  getLatestBcvRate,
  type IsoDateString,
  normalizeBcvRatePoints,
} from './bcv-rates.js';
import { buildTaxBreakdown, type TaxBreakdown } from './breakdown.js';
import {
  compareDeductionRegimes,
  type DeductionComparisonResult,
  type DeductionRegimeSelection,
  evaluateItemizedDeductionTotals,
  type HousingDeductionType,
  type ItemizedDeductionTotals,
} from './deductions.js';
import { type FiscalParameters, resolveFiscalParameters } from './fiscal-parameters.js';
import type { IslrCalculationResult } from './islr.js';
import { calculateLaborIncome, type LaborIncomeBreakdown } from './labor-income.js';
import {
  type DatedMonetaryInput,
  type DatedMonetaryResolutionContext,
  type ResolvedDatedMonetary,
  type ResolvedUndatedMonetary,
  resolveDatedMonetaryAmount,
  resolveUndatedMonetaryAmount,
  type UndatedMonetaryInput,
  type UndatedMonetaryResolutionContext,
} from './monetary.js';
import { bsToUsd, bsToUt, positiveRateOrNull, roundBs, roundUsd } from './numeric.js';

export interface SimulationIncomeEntryInput extends DatedMonetaryInput {
  id?: string;
  description?: string;
}

export type SimulationIncomeInput =
  | DatedMonetaryInput
  | { entries: readonly SimulationIncomeEntryInput[] };

export type SimulationHousingDeductionInput =
  | { type: 'none' }
  | ({ type: Exclude<HousingDeductionType, 'none'> } & DatedMonetaryInput);

export interface SimulationDeductionsInput {
  regimeSelection?: DeductionRegimeSelection;
  education?: DatedMonetaryInput | null;
  health?: DatedMonetaryInput | null;
  /** Certified catastrophic, rare, orphan or highly complex disease expenses (Art. 57 num. 2). */
  catastrophicHealth?: boolean;
  housing?: SimulationHousingDeductionInput | null;
  food?: DatedMonetaryInput | null;
  clothing?: DatedMonetaryInput | null;
}

export interface SimulationCreditsInput {
  withholdings?: UndatedMonetaryInput | null;
  advances?: UndatedMonetaryInput | null;
  priorCredits?: UndatedMonetaryInput | null;
}

export interface SimulationLaborIncomeInput {
  /** Regular and permanent personal-services income under an employment relationship (Art. 31). */
  regularPermanent?: UndatedMonetaryInput | null;
  /** Accidental or non-permanent perceptions (Art. 31). */
  accidentalNonPermanent?: UndatedMonetaryInput | null;
  /** Year-end bonuses / aguinaldos (Art. 31 Parágrafo Único num. 3). */
  yearEndBonus?: UndatedMonetaryInput | null;
}

export interface IslrSimulationInput {
  /** Optional partial or full fiscal parameter overrides; defaults to official parameter set */
  fiscalParameters?: Partial<FiscalParameters> | null;
  /** Optional historical BCV USD/Bs rate list (any order; normalized internally) */
  bcvRates?: readonly BcvRatePoint[] | null;
  /** Optional explicit global reference USD/Bs rate (overrides latest point in bcvRates) */
  globalReferenceRateBs?: number | null;
  /** Annual income either as a single amount or a list of dated entries */
  income: SimulationIncomeInput;
  /** Optional annual gross taxable income override (Art. 57 global 50% cap) */
  annualGrossIncomeOverride?: UndatedMonetaryInput | null;
  /** Optional Art. 57 detailed deductions & regime selection (defaults to 'auto') */
  deductions?: SimulationDeductionsInput | null;
  /** Optional Art. 31 dependent labor income (regular, accidental, year-end bonus). */
  laborIncome?: SimulationLaborIncomeInput | null;
  /** Optional withholdings, advances, and prior fiscal credits */
  credits?: SimulationCreditsInput | null;
}

export type SimulationWarningCode =
  | 'gross-income-below-net'
  | 'invalid-field'
  | 'suboptimal-manual-regime';

export interface SimulationWarning {
  code: SimulationWarningCode;
  field?: string;
  detail?: string;
}

export interface ResolvedSimulationIncomeEntry extends ResolvedDatedMonetary {
  id: string;
  description: string;
}

export interface ResolvedSimulationReferenceRate {
  rateBs: number | null;
  source: 'manual' | 'bcv-official' | 'missing';
  effectiveDate: IsoDateString | null;
}

export interface ResolvedSimulationIncome {
  entries: readonly ResolvedSimulationIncomeEntry[];
  totalBs: number;
  totalUt: number;
  totalUsd: number | null;
  directBsTotal: number;
  convertedUsdTotalBs: number;
  originalUsdTotal: number;
  hasErrors: boolean;
}

export interface ResolvedSimulationDeductions {
  education: ResolvedDatedMonetary;
  health: ResolvedDatedMonetary;
  housingField: ResolvedDatedMonetary | null;
  food: ResolvedDatedMonetary;
  clothing: ResolvedDatedMonetary;
  totals: ItemizedDeductionTotals;
  hasErrors: boolean;
}

export interface ResolvedSimulationLaborIncome {
  regularPermanent: ResolvedUndatedMonetary;
  accidentalNonPermanent: ResolvedUndatedMonetary;
  yearEndBonus: ResolvedUndatedMonetary;
  breakdown: LaborIncomeBreakdown;
  totalTaxableBs: number;
  totalTaxableUt: number;
  hasEnteredAmount: boolean;
  hasErrors: boolean;
}

export interface ResolvedSimulationCredits {
  withholdings: ResolvedUndatedMonetary;
  advances: ResolvedUndatedMonetary;
  priorCredits: ResolvedUndatedMonetary;
  totalBs: number;
  totalUt: number;
  hasErrors: boolean;
}

export interface IslrSimulationOutput {
  fiscalParameters: FiscalParameters;
  referenceRate: ResolvedSimulationReferenceRate;
  income: ResolvedSimulationIncome;
  labor: ResolvedSimulationLaborIncome;
  deductions: ResolvedSimulationDeductions;
  credits: ResolvedSimulationCredits;
  comparison: DeductionComparisonResult;
  /** Active ISLR calculation result (convenience alias for `comparison.activeResult`) */
  result: IslrCalculationResult;
  /** Pure 7-step ledger, Tarifa N° 1 bracket progress, rate indicators, and reconciliation */
  breakdown: TaxBreakdown;
  /** Structured, locale-free warnings & validation notices */
  warnings: readonly SimulationWarning[];
}

function isEntriesIncomeInput(
  input: SimulationIncomeInput,
): input is { entries: readonly SimulationIncomeEntryInput[] } {
  return 'entries' in input && Array.isArray(input.entries);
}

const ZERO_DATED_BS: DatedMonetaryInput = Object.freeze({
  amount: 0,
  currency: 'Bs',
});

const ZERO_UNDATED_BS: UndatedMonetaryInput = Object.freeze({
  amount: 0,
  currency: 'Bs',
});

/**
 * High-level ISLR simulation entry point.
 *
 * Accepts plain numeric inputs and an optional list of BCV rate points, returning a
 * deterministic, JSON-serializable simulation output.
 */
export function evaluateIslrSimulation(input: IslrSimulationInput): IslrSimulationOutput {
  const fiscalParameters = resolveFiscalParameters(input.fiscalParameters);
  const normalizedRates = normalizeBcvRatePoints(input.bcvRates);
  const bcvRates = normalizedRates.length > 0 ? normalizedRates : null;
  const warnings: SimulationWarning[] = [];

  // 1. Resolve global reference rate
  const explicitGlobalRate = positiveRateOrNull(input.globalReferenceRateBs);
  const latestBcv = getLatestBcvRate(bcvRates, 'USD');
  const latestBcvRate = latestBcv ? positiveRateOrNull(latestBcv.rateBs) : null;

  const referenceRate: ResolvedSimulationReferenceRate =
    explicitGlobalRate !== null
      ? {
          rateBs: explicitGlobalRate,
          source: 'manual',
          effectiveDate: null,
        }
      : latestBcvRate !== null && latestBcv
        ? {
            rateBs: latestBcvRate,
            source: 'bcv-official',
            effectiveDate: latestBcv.date,
          }
        : {
            rateBs: null,
            source: 'missing',
            effectiveDate: null,
          };

  const datedContext: DatedMonetaryResolutionContext = {
    bcvRates,
    utValueBs: fiscalParameters.utValueBs,
    globalReferenceRateBs: referenceRate.rateBs,
    globalReferenceRateDate: referenceRate.effectiveDate,
    validateDateForBs: false,
    requireRateWhenZero: false,
  };

  const undatedContext: UndatedMonetaryResolutionContext = {
    utValueBs: fiscalParameters.utValueBs,
    globalReferenceRateBs: referenceRate.rateBs,
    requireRateWhenZero: false,
  };

  // 2. Resolve & consolidate income
  const rawEntries: readonly SimulationIncomeEntryInput[] = isEntriesIncomeInput(input.income)
    ? input.income.entries
    : [{ id: 'lump-sum', description: 'annual-income', ...input.income }];

  const resolvedEntries: ResolvedSimulationIncomeEntry[] = rawEntries.map((entry, index) => {
    const id = entry.id?.trim() || `entry-${index + 1}`;
    const resolved = resolveDatedMonetaryAmount(entry, datedContext);
    if (!resolved.isValid) {
      warnings.push({
        code: 'invalid-field',
        field: `income.${id}`,
        detail: Object.values(resolved.errorCodes).join(','),
      });
    }
    return {
      ...resolved,
      id,
      description: entry.description ?? '',
    };
  });

  let directBsSum = 0;
  let convertedUsdBsSum = 0;
  let originalUsdSum = 0;
  let incomeHasErrors = false;

  for (const entry of resolvedEntries) {
    if (entry.currency === 'Bs') {
      directBsSum += entry.amountBs;
    } else {
      convertedUsdBsSum += entry.amountBs;
      originalUsdSum += entry.originalAmount;
    }
    if (!entry.isValid) {
      incomeHasErrors = true;
    }
  }

  const directBsTotal = roundBs(directBsSum);
  const convertedUsdTotalBs = roundBs(convertedUsdBsSum);
  const originalUsdTotal = roundUsd(originalUsdSum);
  const otherIncomeBs = roundBs(directBsTotal + convertedUsdTotalBs);

  // 2b. Resolve Art. 31 dependent labor income exclusions
  const laborInput = input.laborIncome;
  const laborRegularPermanent = resolveUndatedMonetaryAmount(
    laborInput?.regularPermanent ?? ZERO_UNDATED_BS,
    undatedContext,
  );
  const laborAccidental = resolveUndatedMonetaryAmount(
    laborInput?.accidentalNonPermanent ?? ZERO_UNDATED_BS,
    undatedContext,
  );
  const laborYearEndBonus = resolveUndatedMonetaryAmount(
    laborInput?.yearEndBonus ?? ZERO_UNDATED_BS,
    undatedContext,
  );

  for (const [key, field] of [
    ['laborIncome.regularPermanent', laborRegularPermanent],
    ['laborIncome.accidentalNonPermanent', laborAccidental],
    ['laborIncome.yearEndBonus', laborYearEndBonus],
  ] as const) {
    if (!field.isValid) {
      warnings.push({
        code: 'invalid-field',
        field: key,
        detail: Object.values(field.errorCodes).join(','),
      });
    }
  }

  const laborBreakdown = calculateLaborIncome(
    {
      regularPermanentBs: laborRegularPermanent.amountBs,
      accidentalNonPermanentBs: laborAccidental.amountBs,
      yearEndBonusBs: laborYearEndBonus.amountBs,
    },
    fiscalParameters,
  );

  const labor: ResolvedSimulationLaborIncome = {
    regularPermanent: laborRegularPermanent,
    accidentalNonPermanent: laborAccidental,
    yearEndBonus: laborYearEndBonus,
    breakdown: laborBreakdown,
    totalTaxableBs: laborBreakdown.taxableLaborBs,
    totalTaxableUt: laborBreakdown.taxableLaborUt,
    hasEnteredAmount: laborBreakdown.totalLaborBs > 0,
    hasErrors:
      !laborRegularPermanent.isValid || !laborAccidental.isValid || !laborYearEndBonus.isValid,
  };

  const totalIncomeBs = roundBs(otherIncomeBs + labor.totalTaxableBs);
  const totalIncomeUt = bsToUt(totalIncomeBs, fiscalParameters.utValueBs);
  const totalIncomeUsd =
    referenceRate.rateBs !== null ? bsToUsd(totalIncomeBs, referenceRate.rateBs) : null;

  const income: ResolvedSimulationIncome = {
    entries: resolvedEntries,
    totalBs: totalIncomeBs,
    totalUt: totalIncomeUt,
    totalUsd: totalIncomeUsd,
    directBsTotal,
    convertedUsdTotalBs,
    originalUsdTotal,
    hasErrors: incomeHasErrors,
  };

  // 3. Resolve tax credits
  const withholdings = resolveUndatedMonetaryAmount(
    input.credits?.withholdings ?? ZERO_UNDATED_BS,
    undatedContext,
  );
  const advances = resolveUndatedMonetaryAmount(
    input.credits?.advances ?? ZERO_UNDATED_BS,
    undatedContext,
  );
  const priorCredits = resolveUndatedMonetaryAmount(
    input.credits?.priorCredits ?? ZERO_UNDATED_BS,
    undatedContext,
  );

  for (const [key, field] of [
    ['credits.withholdings', withholdings],
    ['credits.advances', advances],
    ['credits.priorCredits', priorCredits],
  ] as const) {
    if (!field.isValid) {
      warnings.push({
        code: 'invalid-field',
        field: key,
        detail: Object.values(field.errorCodes).join(','),
      });
    }
  }

  const totalCreditsBs = roundBs(withholdings.amountBs + advances.amountBs + priorCredits.amountBs);
  const totalCreditsUt = bsToUt(totalCreditsBs, fiscalParameters.utValueBs);

  const credits: ResolvedSimulationCredits = {
    withholdings,
    advances,
    priorCredits,
    totalBs: totalCreditsBs,
    totalUt: totalCreditsUt,
    hasErrors: !withholdings.isValid || !advances.isValid || !priorCredits.isValid,
  };

  // 4. Resolve annual gross taxable income (Art. 57 global cap) and optional override
  let annualGrossIncomeBs = totalIncomeBs;
  if (input.annualGrossIncomeOverride) {
    const resolvedGross = resolveUndatedMonetaryAmount(
      input.annualGrossIncomeOverride,
      undatedContext,
    );
    if (!resolvedGross.isValid) {
      warnings.push({
        code: 'invalid-field',
        field: 'annualGrossIncomeOverride',
        detail: Object.values(resolvedGross.errorCodes).join(','),
      });
    } else {
      annualGrossIncomeBs = resolvedGross.amountBs;
      if (resolvedGross.amountBs < totalIncomeBs) {
        warnings.push({
          code: 'gross-income-below-net',
          field: 'annualGrossIncomeOverride',
        });
      }
    }
  }

  // 5. Resolve Art. 57 detailed deductions
  const dedInput = input.deductions;
  const education = resolveDatedMonetaryAmount(dedInput?.education ?? ZERO_DATED_BS, datedContext);
  const health = resolveDatedMonetaryAmount(dedInput?.health ?? ZERO_DATED_BS, datedContext);
  const food = resolveDatedMonetaryAmount(dedInput?.food ?? ZERO_DATED_BS, datedContext);
  const clothing = resolveDatedMonetaryAmount(dedInput?.clothing ?? ZERO_DATED_BS, datedContext);

  const housingInput = dedInput?.housing;
  const housingType: HousingDeductionType = housingInput?.type ?? 'none';
  const housingField =
    housingInput && housingInput.type !== 'none'
      ? resolveDatedMonetaryAmount(housingInput, datedContext)
      : null;

  for (const [key, field] of [
    ['deductions.education', education],
    ['deductions.health', health],
    ['deductions.food', food],
    ['deductions.clothing', clothing],
    ...(housingField ? ([[`deductions.${housingType}`, housingField]] as const) : []),
  ] as const) {
    if (!field.isValid) {
      warnings.push({
        code: 'invalid-field',
        field: key,
        detail: Object.values(field.errorCodes).join(','),
      });
    }
  }

  const deductionTotals = evaluateItemizedDeductionTotals(
    {
      educationBs: education.amountBs,
      healthBs: health.amountBs,
      catastrophicHealth: Boolean(dedInput?.catastrophicHealth),
      housingType,
      housingAmountBs: housingField?.amountBs ?? 0,
      foodBs: food.amountBs,
      clothingBs: clothing.amountBs,
    },
    fiscalParameters,
    annualGrossIncomeBs,
    referenceRate.rateBs,
  );

  const deductions: ResolvedSimulationDeductions = {
    education,
    health,
    housingField,
    food,
    clothing,
    totals: deductionTotals,
    hasErrors:
      !education.isValid ||
      !health.isValid ||
      !food.isValid ||
      !clothing.isValid ||
      Boolean(housingField && !housingField.isValid),
  };

  // 6. Evaluate Single (Art. 58) vs. Detailed (Art. 57) regimes & derive analytical breakdown
  const comparison = compareDeductionRegimes({
    fiscalParameters,
    annualNetEnrichmentBs: totalIncomeBs,
    itemizedDeductions: deductionTotals,
    regimeSelection: dedInput?.regimeSelection ?? 'auto',
    credits: {
      withholdingsBs: withholdings.amountBs,
      advancesBs: advances.amountBs,
      priorCreditsBs: priorCredits.amountBs,
    },
    globalReferenceRateBs: referenceRate.rateBs,
  });

  if (comparison.isSuboptimalManualSelection) {
    warnings.push({
      code: 'suboptimal-manual-regime',
      detail: comparison.optimalRegime,
    });
  }

  const breakdown = buildTaxBreakdown(comparison.activeResult, fiscalParameters);

  return {
    fiscalParameters,
    referenceRate,
    income,
    labor,
    deductions,
    credits,
    comparison,
    result: comparison.activeResult,
    breakdown,
    warnings,
  };
}
