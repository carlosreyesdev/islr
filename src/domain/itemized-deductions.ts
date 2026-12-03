import {
  type BcvRateSeries,
  getCaracasTodayIsoDate,
  type IsoDateString,
  isValidIsoDate,
} from '../engine/bcv-rates';
import {
  type DeductionRegimeSelection,
  evaluateItemizedDeductionTotals,
  type HousingDeductionType,
  type ResolvedHousingTotals,
} from '../engine/deductions';
import type { FiscalParameters } from '../engine/fiscal-parameters';
import {
  type AppliedRateSource,
  type CurrencyCode,
  resolveDatedMonetaryDraft,
} from '../engine/monetary';
import { formatDatedMonetaryErrorsEsVe } from './monetary-messages';

export {
  type ComparisonRecommendation,
  compareDeductionRegimes,
  type DeductionComparisonInput,
  type DeductionComparisonResult,
  type DeductionRegimeSelection,
  evaluateHousingDeductionCap,
  evaluateItemizedDeductionTotals,
  type HousingDeductionCategoryKey,
  type HousingDeductionType,
  type ItemizedDeductionAmountsBs,
  type ItemizedDeductionFieldKey,
  type ItemizedDeductionTotals,
  type ResolvedHousingTotals,
  type UncappedDeductionCategoryKey,
} from '../engine/deductions';

export interface DatedMonetaryDraft {
  currency: CurrencyCode;
  date: IsoDateString;
  amountDraft: string;
  rateDraft: string;
  isManualRate: boolean;
  lastValidManualRateBs: number | null;
}

export interface ItemizedDeductionsDraft {
  regimeSelection: DeductionRegimeSelection;
  education: DatedMonetaryDraft;
  hcmInsurance: DatedMonetaryDraft;
  medicalServices: DatedMonetaryDraft;
  housingType: HousingDeductionType;
  mortgage: DatedMonetaryDraft;
  rent: DatedMonetaryDraft;
}

export interface DatedMonetaryErrors {
  date?: string;
  amount?: string;
  rate?: string;
}

export interface ResolvedDeductionField {
  currency: CurrencyCode;
  date: IsoDateString;
  originalAmount: number;
  effectiveRateBs: number | null;
  rateEffectiveDate: IsoDateString | null;
  suggestedBcvRateBs: number | null;
  suggestedBcvEffectiveDate: IsoDateString | null;
  rateSource: AppliedRateSource;
  amountBs: number;
  amountUt: number;
  errors: DatedMonetaryErrors;
  isValid: boolean;
}

export interface ResolvedHousingDeduction extends ResolvedHousingTotals {
  activeField: ResolvedDeductionField | null;
}

export interface ResolvedItemizedDeductions {
  education: ResolvedDeductionField;
  hcmInsurance: ResolvedDeductionField;
  medicalServices: ResolvedDeductionField;
  housing: ResolvedHousingDeduction;
  totalEnteredBs: number;
  totalEnteredUt: number;
  totalAllowedBs: number;
  totalAllowedUt: number;
  totalEnteredUsd: number | null;
  totalAllowedUsd: number | null;
  hasAnyEnteredAmount: boolean;
  hasErrors: boolean;
}

export interface ItemizedDeductionsContext {
  bcvSeries: BcvRateSeries | null;
  fiscalParameters: FiscalParameters;
  globalReferenceRateBs: number | null;
  globalReferenceRateDate: IsoDateString | null;
}

export function createEmptyDatedMonetaryDraft(
  today?: IsoDateString,
  currency: CurrencyCode = 'Bs',
): DatedMonetaryDraft {
  const defaultDate = today && isValidIsoDate(today) ? today : getCaracasTodayIsoDate();

  return {
    currency,
    date: defaultDate,
    amountDraft: '',
    rateDraft: '',
    isManualRate: false,
    lastValidManualRateBs: null,
  };
}

export function createInitialItemizedDeductionsDraft(
  today?: IsoDateString,
): ItemizedDeductionsDraft {
  const defaultDate = today && isValidIsoDate(today) ? today : getCaracasTodayIsoDate();

  return {
    regimeSelection: 'auto',
    education: createEmptyDatedMonetaryDraft(defaultDate, 'Bs'),
    hcmInsurance: createEmptyDatedMonetaryDraft(defaultDate, 'Bs'),
    medicalServices: createEmptyDatedMonetaryDraft(defaultDate, 'Bs'),
    housingType: 'none',
    mortgage: createEmptyDatedMonetaryDraft(defaultDate, 'Bs'),
    rent: createEmptyDatedMonetaryDraft(defaultDate, 'Bs'),
  };
}

/**
 * Resolves a single Art. 59 deduction field in Bs or USD using the unified
 * date-based BCV lookup and manual override engine.
 */
export function resolveDeductionField(
  draft: DatedMonetaryDraft,
  context: ItemizedDeductionsContext,
): ResolvedDeductionField {
  const core = resolveDatedMonetaryDraft(draft, {
    bcvSeries: context.bcvSeries,
    utValueBs: context.fiscalParameters.utValueBs,
    globalReferenceRateBs: context.globalReferenceRateBs,
    globalReferenceRateDate: context.globalReferenceRateDate,
    allowEmptyAmount: true,
    validateDateForBs: false,
    requireRateWhenZero: false,
  });

  return {
    currency: core.currency,
    date: core.date,
    originalAmount: core.originalAmount,
    effectiveRateBs: core.effectiveRateBs,
    rateEffectiveDate: core.rateEffectiveDate,
    suggestedBcvRateBs: core.suggestedBcvRateBs,
    suggestedBcvEffectiveDate: core.suggestedBcvEffectiveDate,
    rateSource: core.rateSource,
    amountBs: core.amountBs,
    amountUt: core.amountUt,
    errors: formatDatedMonetaryErrorsEsVe(core.errorCodes),
    isValid: core.isValid,
  };
}

/**
 * Resolves all Art. 59 itemized deductions, enforcing mutual exclusion between
 * primary residence mortgage interest and rent as well as configurable UT caps.
 */
export function resolveItemizedDeductions(
  draft: ItemizedDeductionsDraft,
  context: ItemizedDeductionsContext,
): ResolvedItemizedDeductions {
  const education = resolveDeductionField(draft.education, context);
  const hcmInsurance = resolveDeductionField(draft.hcmInsurance, context);
  const medicalServices = resolveDeductionField(draft.medicalServices, context);

  const activeHousingField =
    draft.housingType === 'none'
      ? null
      : resolveDeductionField(
          draft.housingType === 'mortgage' ? draft.mortgage : draft.rent,
          context,
        );

  const totals = evaluateItemizedDeductionTotals(
    {
      educationBs: education.amountBs,
      hcmInsuranceBs: hcmInsurance.amountBs,
      medicalServicesBs: medicalServices.amountBs,
      housingType: draft.housingType,
      housingAmountBs: activeHousingField?.amountBs ?? 0,
    },
    context.fiscalParameters,
    context.globalReferenceRateBs,
  );

  const hasErrors =
    !education.isValid ||
    !hcmInsurance.isValid ||
    !medicalServices.isValid ||
    (activeHousingField !== null && !activeHousingField.isValid);

  return {
    education,
    hcmInsurance,
    medicalServices,
    housing: {
      ...totals.housing,
      activeField: activeHousingField,
    },
    totalEnteredBs: totals.totalEnteredBs,
    totalEnteredUt: totals.totalEnteredUt,
    totalAllowedBs: totals.totalAllowedBs,
    totalAllowedUt: totals.totalAllowedUt,
    totalEnteredUsd: totals.totalEnteredUsd,
    totalAllowedUsd: totals.totalAllowedUsd,
    hasAnyEnteredAmount: totals.hasAnyEnteredAmount,
    hasErrors,
  };
}
