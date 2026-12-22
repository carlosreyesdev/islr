import {
  type AppliedRateSource,
  type BcvRatePoint,
  type CreditRateSource,
  type CurrencyCode,
  type DatedMonetaryInput,
  type DeductionRegimeSelection,
  evaluateIslrSimulation,
  type FilingObligationReason,
  type FiscalParameters,
  getCaracasTodayIsoDate,
  type HousingDeductionType,
  type IslrSimulationInput,
  type IslrSimulationOutput,
  type MonetaryAmountErrorCode,
  type MonetaryDateErrorCode,
  type MonetaryRateErrorCode,
  type SimulationWarning,
  type UndatedMonetaryInput,
} from '@carlosreyesdev/islr-engine';
import { parseDraftNumber, parseOptionalPositiveRate } from './format';
import { resolveEffectiveFiscalParameters } from './ut';

export interface DatedMoneyDraft {
  amount: string;
  currency: CurrencyCode;
  date: string;
  manualRate: string;
}

export interface UndatedMoneyDraft {
  amount: string;
  currency: CurrencyCode;
  manualRate: string;
}

export interface IncomeEntryDraft extends DatedMoneyDraft {
  id: string;
  description: string;
}

export interface GrossOverrideDraft extends UndatedMoneyDraft {
  enabled: boolean;
}

export interface DeductionsDraft {
  regimeSelection: DeductionRegimeSelection;
  education: DatedMoneyDraft;
  health: DatedMoneyDraft;
  catastrophicHealth: boolean;
  housingType: HousingDeductionType;
  housing: DatedMoneyDraft;
  food: DatedMoneyDraft;
  clothing: DatedMoneyDraft;
}

export interface CreditsDraft {
  withholdings: UndatedMoneyDraft;
  advances: UndatedMoneyDraft;
  priorCredits: UndatedMoneyDraft;
}

export interface LaborIncomeDraft {
  regular: UndatedMoneyDraft;
  accidental: UndatedMoneyDraft;
  bonus: UndatedMoneyDraft;
}

export type IncomeMode = 'lump-sum' | 'entries' | 'labor';

export interface SimulationDraft {
  incomeMode: IncomeMode;
  lumpSumIncome: DatedMoneyDraft;
  incomeEntries: IncomeEntryDraft[];
  laborIncome: LaborIncomeDraft;
  annualGrossIncomeOverride: GrossOverrideDraft;
  deductions: DeductionsDraft;
  credits: CreditsDraft;
  globalManualRate: string;
  fiscalParameters: FiscalParameters | null;
}

export function createDatedMoneyDraft(
  date: string = getCaracasTodayIsoDate(),
  currency: CurrencyCode = 'Bs',
): DatedMoneyDraft {
  return {
    amount: '',
    currency,
    date,
    manualRate: '',
  };
}

export function createUndatedMoneyDraft(currency: CurrencyCode = 'Bs'): UndatedMoneyDraft {
  return {
    amount: '',
    currency,
    manualRate: '',
  };
}

export function createIncomeEntryDraft(
  id: string,
  date: string = getCaracasTodayIsoDate(),
  currency: CurrencyCode = 'USD',
  description = '',
): IncomeEntryDraft {
  return {
    id,
    description,
    amount: '',
    currency,
    date,
    manualRate: '',
  };
}

export function createInitialDraft(
  defaultDate: string = getCaracasTodayIsoDate(),
): SimulationDraft {
  return {
    incomeMode: 'lump-sum',
    lumpSumIncome: createDatedMoneyDraft(defaultDate, 'USD'),
    incomeEntries: [createIncomeEntryDraft('income-1', defaultDate, 'USD', 'Salario / honorarios')],
    laborIncome: {
      regular: createUndatedMoneyDraft('Bs'),
      accidental: createUndatedMoneyDraft('Bs'),
      bonus: createUndatedMoneyDraft('Bs'),
    },
    annualGrossIncomeOverride: {
      enabled: false,
      ...createUndatedMoneyDraft('Bs'),
    },
    deductions: {
      regimeSelection: 'auto',
      education: createDatedMoneyDraft(defaultDate, 'Bs'),
      health: createDatedMoneyDraft(defaultDate, 'Bs'),
      catastrophicHealth: false,
      housingType: 'none',
      housing: createDatedMoneyDraft(defaultDate, 'Bs'),
      food: createDatedMoneyDraft(defaultDate, 'Bs'),
      clothing: createDatedMoneyDraft(defaultDate, 'Bs'),
    },
    credits: {
      withholdings: createUndatedMoneyDraft('Bs'),
      advances: createUndatedMoneyDraft('Bs'),
      priorCredits: createUndatedMoneyDraft('Bs'),
    },
    globalManualRate: '',
    fiscalParameters: null,
  };
}

function toDatedMonetaryInput(draft: DatedMoneyDraft): DatedMonetaryInput {
  const parsedAmount = parseDraftNumber(draft.amount);
  const parsedRate = parseOptionalPositiveRate(draft.manualRate);
  return {
    amount: parsedAmount.value,
    currency: draft.currency,
    date: draft.date,
    manualRateBs: parsedRate.value === null ? undefined : parsedRate.value,
  };
}

function toUndatedMonetaryInput(draft: UndatedMoneyDraft): UndatedMonetaryInput {
  const parsedAmount = parseDraftNumber(draft.amount);
  const parsedRate = parseOptionalPositiveRate(draft.manualRate);
  return {
    amount: parsedAmount.value,
    currency: draft.currency,
    manualRateBs: parsedRate.value === null ? undefined : parsedRate.value,
  };
}

export function toSimulationInput(
  draft: SimulationDraft,
  bcvRates: readonly BcvRatePoint[],
): IslrSimulationInput {
  const globalRate = parseOptionalPositiveRate(draft.globalManualRate);
  const income: IslrSimulationInput['income'] =
    draft.incomeMode === 'labor'
      ? { amount: 0, currency: 'Bs' }
      : draft.incomeMode === 'entries'
        ? {
            entries: draft.incomeEntries.map((entry) => ({
              id: entry.id,
              description: entry.description,
              ...toDatedMonetaryInput(entry),
            })),
          }
        : toDatedMonetaryInput(draft.lumpSumIncome);

  const laborIncome: IslrSimulationInput['laborIncome'] =
    draft.incomeMode === 'labor'
      ? {
          regularPermanent: toUndatedMonetaryInput(draft.laborIncome.regular),
          accidentalNonPermanent: toUndatedMonetaryInput(draft.laborIncome.accidental),
          yearEndBonus: toUndatedMonetaryInput(draft.laborIncome.bonus),
        }
      : null;

  const housing =
    draft.deductions.housingType === 'none'
      ? ({ type: 'none' } as const)
      : {
          type: draft.deductions.housingType,
          ...toDatedMonetaryInput(draft.deductions.housing),
        };

  return {
    fiscalParameters: resolveEffectiveFiscalParameters(draft.fiscalParameters, bcvRates),
    bcvRates,
    globalReferenceRateBs:
      globalRate.value !== null && !globalRate.isInvalid ? globalRate.value : null,
    income,
    laborIncome,
    annualGrossIncomeOverride: draft.annualGrossIncomeOverride.enabled
      ? toUndatedMonetaryInput(draft.annualGrossIncomeOverride)
      : null,
    deductions: {
      regimeSelection: draft.deductions.regimeSelection,
      education: toDatedMonetaryInput(draft.deductions.education),
      health: toDatedMonetaryInput(draft.deductions.health),
      catastrophicHealth: draft.deductions.catastrophicHealth,
      food: toDatedMonetaryInput(draft.deductions.food),
      clothing: toDatedMonetaryInput(draft.deductions.clothing),
      housing,
    },
    credits: {
      withholdings: toUndatedMonetaryInput(draft.credits.withholdings),
      advances: toUndatedMonetaryInput(draft.credits.advances),
      priorCredits: toUndatedMonetaryInput(draft.credits.priorCredits),
    },
  };
}

export function evaluateDraft(
  draft: SimulationDraft,
  bcvRates: readonly BcvRatePoint[],
): IslrSimulationOutput {
  return evaluateIslrSimulation(toSimulationInput(draft, bcvRates));
}

export function getMonetaryErrorMessage(
  code: MonetaryAmountErrorCode | MonetaryDateErrorCode | MonetaryRateErrorCode,
): string {
  switch (code) {
    case 'invalid-amount':
      return 'Ingresa un monto numérico válido.';
    case 'negative-amount':
      return 'El monto no puede ser negativo.';
    case 'invalid-date':
      return 'Ingresa una fecha válida (AAAA-MM-DD).';
    case 'invalid-rate':
      return 'La tasa manual debe ser mayor a 0.';
    case 'missing-bcv-rate':
      return 'No hay tasa BCV para esa fecha; ingresa una tasa manual o de referencia.';
    case 'missing-reference-rate':
      return 'Falta una tasa USD/Bs de referencia para convertir este monto.';
  }
}

export function getRateSourceLabel(source: AppliedRateSource | CreditRateSource): string {
  switch (source) {
    case 'bcv-official':
      return 'BCV oficial';
    case 'bcv-prior-business-day':
      return 'BCV día hábil anterior';
    case 'bcv-latest-fallback':
      return 'Última tasa BCV';
    case 'reference-fallback':
    case 'reference':
      return 'Tasa de referencia';
    case 'manual':
      return 'Tasa manual';
    case 'missing':
      return 'Sin tasa';
    case 'not-applicable':
      return 'Bolívares';
  }
}

export function getWarningMessage(warning: SimulationWarning): string {
  switch (warning.code) {
    case 'gross-income-below-net':
      return 'El ingreso bruto anual (tope global Art. 57) es menor al enriquecimiento neto calculado.';
    case 'suboptimal-manual-regime':
      return warning.detail === 'itemized'
        ? 'Seleccionaste desgravamen único manualmente, pero los desgravámenes detallados te generan menor impuesto.'
        : 'Seleccionaste desgravámenes detallados manualmente, pero el desgravamen único te conviene más.';
    case 'invalid-field':
      return 'Hay campos con formato o tasa incompleta; revisa los avisos marcados.';
  }
}

export function getFilingObligationCopy(reason: FilingObligationReason): {
  title: string;
  description: string;
} {
  switch (reason) {
    case 'no-income':
      return {
        title: 'Sin enriquecimiento neto registrado',
        description:
          'Ingresa tus percepciones anuales para evaluar la obligación de declarar y calcular el impuesto.',
      };
    case 'below-threshold':
      return {
        title: 'No obligado a declarar',
        description:
          'No supera el umbral de 8.400 UT de enriquecimiento global neto anual (Art. 75).',
      };
    case 'mandatory-net':
      return {
        title: 'Declaración obligatoria',
        description: 'Supera el umbral de 8.400 UT de enriquecimiento global neto anual (Art. 75).',
      };
  }
}
