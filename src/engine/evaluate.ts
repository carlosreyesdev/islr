import { type BcvRateSeries, getLatestBcvRate, type IsoDateString } from './bcv-rates';
import { buildEngineTaxBreakdown, type EngineTaxBreakdown } from './breakdown';
import {
  compareDeductionRegimes,
  type DeductionComparisonResult,
  type DeductionRegimeSelection,
  evaluateItemizedDeductionTotals,
  type HousingDeductionType,
  type ItemizedDeductionTotals,
} from './deductions';
import { type FiscalParameters, resolveFiscalParameters } from './fiscal-parameters';
import type { IslrCalculationResult } from './islr';
import {
  type DatedMonetaryResolutionContext,
  type NumericDatedMonetaryInput,
  type NumericUndatedMonetaryInput,
  type ResolvedDatedMonetaryCore,
  type ResolvedUndatedMonetaryCore,
  resolveDatedMonetaryAmount,
  resolveUndatedMonetaryAmount,
  type UndatedMonetaryResolutionContext,
} from './monetary';
import { bsToUsd, bsToUt, positiveRateOrNull, roundBs, roundUsd } from './numeric';

export interface SimulationIncomeEntryInput extends NumericDatedMonetaryInput {
  id?: string;
  description?: string;
}

export type SimulationIncomeInput =
  | NumericDatedMonetaryInput
  | { entries: readonly SimulationIncomeEntryInput[] };

export type SimulationHousingDeductionInput =
  | { type: 'none' }
  | ({ type: Exclude<HousingDeductionType, 'none'> } & NumericDatedMonetaryInput);

export interface SimulationDeductionsInput {
  regimeSelection?: DeductionRegimeSelection;
  education?: NumericDatedMonetaryInput | null;
  hcmInsurance?: NumericDatedMonetaryInput | null;
  medicalServices?: NumericDatedMonetaryInput | null;
  housing?: SimulationHousingDeductionInput | null;
}

export interface SimulationCreditsInput {
  withholdings?: NumericUndatedMonetaryInput | null;
  advances?: NumericUndatedMonetaryInput | null;
  priorCredits?: NumericUndatedMonetaryInput | null;
}

export interface IslrSimulationInput {
  /** Optional partial or full fiscal parameter overrides; defaults to official SENIAT parameters */
  fiscalParameters?: Partial<FiscalParameters> | null;
  /** Optional historical BCV USD/Bs series for automatic date-based USD conversion */
  bcvSeries?: BcvRateSeries | null;
  /** Optional explicit global reference USD/Bs rate (overrides latest BCV series point) */
  globalReferenceRateBs?: number | null;
  /** Annual income either as a single amount or a list of dated entries */
  income: SimulationIncomeInput;
  /** Optional Art. 77 annual gross income override */
  annualGrossIncomeOverride?: NumericUndatedMonetaryInput | null;
  /** Optional Art. 59 itemized deductions & regime selection (defaults to 'auto') */
  deductions?: SimulationDeductionsInput | null;
  /** Eligible dependents under Art. 61 (0..50, defaults to 0) */
  dependentCount?: number;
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

export interface ResolvedSimulationIncomeEntry extends ResolvedDatedMonetaryCore {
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
  education: ResolvedDatedMonetaryCore;
  hcmInsurance: ResolvedDatedMonetaryCore;
  medicalServices: ResolvedDatedMonetaryCore;
  housingField: ResolvedDatedMonetaryCore | null;
  totals: ItemizedDeductionTotals;
  hasErrors: boolean;
}

export interface ResolvedSimulationCredits {
  withholdings: ResolvedUndatedMonetaryCore;
  advances: ResolvedUndatedMonetaryCore;
  priorCredits: ResolvedUndatedMonetaryCore;
  totalBs: number;
  totalUt: number;
  hasErrors: boolean;
}

export interface IslrSimulationOutput {
  fiscalParameters: FiscalParameters;
  referenceRate: ResolvedSimulationReferenceRate;
  income: ResolvedSimulationIncome;
  deductions: ResolvedSimulationDeductions;
  credits: ResolvedSimulationCredits;
  comparison: DeductionComparisonResult;
  /** Active ISLR calculation result (convenience alias for `comparison.activeResult`) */
  result: IslrCalculationResult;
  /** Pure 8-step ledger, Tarifa N° 1 bracket progress, rate indicators, and reconciliation */
  breakdown: EngineTaxBreakdown;
  /** Structured, locale-free warnings & validation notices */
  warnings: readonly SimulationWarning[];
}

function isEntriesIncomeInput(
  input: SimulationIncomeInput,
): input is { entries: readonly SimulationIncomeEntryInput[] } {
  return 'entries' in input && Array.isArray(input.entries);
}

const ZERO_DATED_BS: NumericDatedMonetaryInput = Object.freeze({
  amount: 0,
  currency: 'Bs',
});

const ZERO_UNDATED_BS: NumericUndatedMonetaryInput = Object.freeze({
  amount: 0,
  currency: 'Bs',
});

/**
 * High-level, headless ISLR simulation entry point.
 *
 * Accepts clean numeric inputs (no UI form drafts, no DOM, no locale formatting) and
 * returns a deterministic, JSON-serializable simulation output suitable for Web UIs,
 * MCP servers, AI agent skills, CLIs, TUIs, and backend APIs.
 */
export function evaluateIslrSimulation(input: IslrSimulationInput): IslrSimulationOutput {
  const fiscalParameters = resolveFiscalParameters(input.fiscalParameters);
  const bcvSeries = input.bcvSeries ?? null;
  const warnings: SimulationWarning[] = [];

  // 1. Resolve global reference rate
  const explicitGlobalRate = positiveRateOrNull(input.globalReferenceRateBs);
  const latestBcv = getLatestBcvRate(bcvSeries);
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
    bcvSeries,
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
  const totalIncomeBs = roundBs(directBsTotal + convertedUsdTotalBs);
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

  // 3. Resolve Art. 59 itemized deductions
  const dedInput = input.deductions;
  const education = resolveDatedMonetaryAmount(dedInput?.education ?? ZERO_DATED_BS, datedContext);
  const hcmInsurance = resolveDatedMonetaryAmount(
    dedInput?.hcmInsurance ?? ZERO_DATED_BS,
    datedContext,
  );
  const medicalServices = resolveDatedMonetaryAmount(
    dedInput?.medicalServices ?? ZERO_DATED_BS,
    datedContext,
  );

  const housingInput = dedInput?.housing;
  const housingType: HousingDeductionType = housingInput?.type ?? 'none';
  const housingField =
    housingInput && housingInput.type !== 'none'
      ? resolveDatedMonetaryAmount(housingInput, datedContext)
      : null;

  for (const [key, field] of [
    ['deductions.education', education],
    ['deductions.hcmInsurance', hcmInsurance],
    ['deductions.medicalServices', medicalServices],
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
      hcmInsuranceBs: hcmInsurance.amountBs,
      medicalServicesBs: medicalServices.amountBs,
      housingType,
      housingAmountBs: housingField?.amountBs ?? 0,
    },
    fiscalParameters,
    referenceRate.rateBs,
  );

  const deductions: ResolvedSimulationDeductions = {
    education,
    hcmInsurance,
    medicalServices,
    housingField,
    totals: deductionTotals,
    hasErrors:
      !education.isValid ||
      !hcmInsurance.isValid ||
      !medicalServices.isValid ||
      Boolean(housingField && !housingField.isValid),
  };

  // 4. Resolve tax credits & optional Art. 77 gross income override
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

  let annualGrossIncomeBs: number | null = null;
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

  // 5. Evaluate Single vs. Itemized regimes & derive analytical breakdown
  const comparison = compareDeductionRegimes({
    fiscalParameters,
    annualNetEnrichmentBs: totalIncomeBs,
    annualGrossIncomeBs,
    itemizedDeductions: deductionTotals,
    regimeSelection: dedInput?.regimeSelection ?? 'auto',
    dependentCount: input.dependentCount ?? 0,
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

  const breakdown = buildEngineTaxBreakdown(comparison.activeResult, fiscalParameters);

  return {
    fiscalParameters,
    referenceRate,
    income,
    deductions,
    credits,
    comparison,
    result: comparison.activeResult,
    breakdown,
    warnings,
  };
}
