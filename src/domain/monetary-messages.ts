import type { MonetaryDateErrorCode, MonetaryRateErrorCode } from '@carlosreyesdev/islr-engine';
import type {
  DraftDatedMonetaryErrorCodes,
  DraftMonetaryAmountErrorCode,
  DraftUndatedMonetaryErrorCodes,
} from './monetary-drafts';

const DATE_ERROR_MESSAGES: Record<MonetaryDateErrorCode, string> = {
  'invalid-date': 'Ingresa una fecha válida entre 1995 y 2100.',
};

const AMOUNT_ERROR_MESSAGES: Record<DraftMonetaryAmountErrorCode, string> = {
  'missing-amount': 'Ingresa un monto.',
  'invalid-amount': 'Ingresa un monto numérico válido.',
  'negative-amount': 'El monto no puede ser negativo.',
};

const RATE_ERROR_MESSAGES: Record<MonetaryRateErrorCode, string> = {
  'invalid-rate': 'La tasa de cambio debe ser mayor a 0.',
  'missing-bcv-rate': 'Sin tasa BCV disponible. Ingresa una tasa manual.',
  'missing-reference-rate': 'Sin tasa BCV de referencia. Ingresa una tasa manual.',
};

export interface DatedMonetaryMessages {
  date?: string;
  amount?: string;
  rate?: string;
}

export interface UndatedMonetaryMessages {
  amount?: string;
  rate?: string;
}

export function formatDatedMonetaryErrorsEsVe(
  codes: DraftDatedMonetaryErrorCodes,
): DatedMonetaryMessages {
  const errors: DatedMonetaryMessages = {};
  if (codes.date) {
    errors.date = DATE_ERROR_MESSAGES[codes.date];
  }
  if (codes.amount) {
    errors.amount = AMOUNT_ERROR_MESSAGES[codes.amount];
  }
  if (codes.rate) {
    errors.rate = RATE_ERROR_MESSAGES[codes.rate];
  }
  return errors;
}

export function formatUndatedMonetaryErrorsEsVe(
  codes: DraftUndatedMonetaryErrorCodes,
): UndatedMonetaryMessages {
  const errors: UndatedMonetaryMessages = {};
  if (codes.amount) {
    errors.amount = AMOUNT_ERROR_MESSAGES[codes.amount];
  }
  if (codes.rate) {
    errors.rate = RATE_ERROR_MESSAGES[codes.rate];
  }
  return errors;
}
