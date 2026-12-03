import { isValidFiscalParameters } from '@carlosreyesdev/islr-engine';
import LZString from 'lz-string';
import { z } from 'zod';
import { createInitialDraft, type SimulationDraft } from './engine';

const CurrencySchema = z.enum(['Bs', 'USD']);
const RegimeSchema = z.enum(['auto', 'single', 'itemized']);
const HousingSchema = z.enum(['none', 'mortgage', 'rent']);

const DatedMoneySchema = z.object({
  amount: z.string(),
  currency: CurrencySchema,
  date: z.string(),
  manualRate: z.string(),
});

const UndatedMoneySchema = z.object({
  amount: z.string(),
  currency: CurrencySchema,
  manualRate: z.string(),
});

const IncomeEntrySchema = DatedMoneySchema.extend({
  id: z.string().min(1),
  description: z.string(),
});

const ShareDraftSchema = z.object({
  v: z.literal(1),
  incomeMode: z.enum(['lump-sum', 'entries']),
  lumpSumIncome: DatedMoneySchema,
  incomeEntries: z.array(IncomeEntrySchema).min(1).max(100),
  annualGrossIncomeOverride: UndatedMoneySchema.extend({
    enabled: z.boolean(),
  }),
  deductions: z.object({
    regimeSelection: RegimeSchema,
    education: DatedMoneySchema,
    hcmInsurance: DatedMoneySchema,
    medicalServices: DatedMoneySchema,
    housingType: HousingSchema,
    housing: DatedMoneySchema,
  }),
  dependentCount: z.number().int().min(0).max(50),
  credits: z.object({
    withholdings: UndatedMoneySchema,
    advances: UndatedMoneySchema,
    priorCredits: UndatedMoneySchema,
  }),
  globalManualRate: z.string(),
  fiscalParameters: z.unknown().nullable().optional(),
});

export const SHARE_HASH_PREFIX = '#s=';

export function encodeDraftToHash(draft: SimulationDraft): string {
  const payload = {
    v: 1 as const,
    ...draft,
  };
  const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(payload));
  return `${SHARE_HASH_PREFIX}${compressed}`;
}

export function decodeDraftFromHash(hash: string): SimulationDraft | null {
  if (!hash.startsWith(SHARE_HASH_PREFIX)) {
    return null;
  }

  const encoded = hash.slice(SHARE_HASH_PREFIX.length).trim();
  if (!encoded) {
    return null;
  }

  try {
    const decompressed = LZString.decompressFromEncodedURIComponent(encoded);
    if (!decompressed) {
      return null;
    }

    const parsedJson: unknown = JSON.parse(decompressed);
    const result = ShareDraftSchema.safeParse(parsedJson);
    if (!result.success) {
      return null;
    }

    const { v: _version, fiscalParameters, ...rest } = result.data;
    const base = createInitialDraft();

    return {
      ...base,
      ...rest,
      fiscalParameters:
        fiscalParameters != null && isValidFiscalParameters(fiscalParameters)
          ? fiscalParameters
          : null,
    };
  } catch {
    return null;
  }
}

export function buildShareUrl(draft: SimulationDraft, currentHref?: string): string {
  const baseHref = currentHref ?? window.location.href;
  const url = new URL(baseHref);
  url.hash = encodeDraftToHash(draft);
  return url.toString();
}
