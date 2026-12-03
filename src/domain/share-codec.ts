import { deflateSync, Inflate, strFromU8, strToU8 } from 'fflate';
import type { BcvRatePoint, IsoDateString } from './bcv-rates';
import {
  createDefaultFiscalParameters,
  type FiscalParameters,
  isFiscalParametersCustomized,
} from './fiscal-parameters';
import {
  type CurrencyCode,
  createInitialIncomeState,
  type GlobalReferenceRateState,
  type IncomeEntryDraft,
  type IncomeStateDraft,
  type LumpSumIncomeDraft,
} from './income';
import {
  createInitialItemizedDeductionsDraft,
  type DatedMonetaryDraft,
  type DeductionRegimeSelection,
  type HousingDeductionType,
  type ItemizedDeductionFieldKey,
  type ItemizedDeductionsDraft,
} from './itemized-deductions';
import { parseInteger } from './numeric';
import {
  MAX_SIMULATION_NAME_LENGTH,
  migrateSimulationSnapshot,
  SIMULATION_SCHEMA_VERSION,
  type SimulationBcvSnapshot,
  type SimulationSnapshot,
  sanitizeSimulationName,
} from './simulation';
import {
  createInitialTaxAdjustmentsDraft,
  type GrossIncomeOverrideDraft,
  type MonetaryAdjustmentDraft,
  type TaxAdjustmentsDraft,
} from './tax-adjustments';

export const SHARE_HASH_KEY = 's';
export const SHARE_CODEC_VERSION = 1 as const;
/** Soft compatibility threshold for messaging apps & legacy email clients */
export const SAFE_SHARE_URL_LENGTH = 2_000;
/** Hard threshold beyond which browsers/proxies may truncate the URL */
export const MAX_SHARE_URL_LENGTH = 8_000;
/** Defensive limits on untrusted decode inputs */
export const MAX_DECODE_PAYLOAD_LENGTH = 16_000;
export const MAX_DECOMPRESSED_BYTES = 256_000;

export type ShareUrlLengthStatus = 'ok' | 'warning' | 'exceeded';

export interface SharePayloadInput {
  snapshot: SimulationSnapshot;
  /** Optional display name (sanitized & capped at MAX_SIMULATION_NAME_LENGTH) */
  name?: string | null;
}

export interface EncodedSharePayload {
  /** Version-prefixed token placed after `#s=` (e.g. `1.<base64url>`) */
  token: string;
  /** Full hash fragment including `#s=` */
  hash: string;
  /** Encoded character count of `hash` */
  hashLength: number;
  /** Uncompressed compact JSON byte size (diagnostics/testing) */
  rawJsonBytes: number;
  /** Compressed byte size */
  compressedBytes: number;
}

export interface ShareUrlBuildResult {
  url: string;
  hash: string;
  urlLength: number;
  lengthStatus: ShareUrlLengthStatus;
  /** Advisory/error message in Venezuelan Spanish when lengthStatus !== 'ok' */
  lengthNotice: string | null;
}

export type DecodeShareErrorCode =
  | 'empty'
  | 'unsupported-version'
  | 'oversized'
  | 'corrupted'
  | 'invalid-schema';

export type DecodeSharePayloadResult =
  | {
      ok: true;
      snapshot: SimulationSnapshot;
      name: string | null;
    }
  | {
      ok: false;
      errorCode: DecodeShareErrorCode;
      message: string;
    };

type CurrencyBit = 0 | 1;
type BoolBit = 0 | 1;

type CompactGlobalRateTuple = [
  rateDraft: string,
  isManualOverride: BoolBit,
  lastValidRateBs: number | null,
];

type CompactDatedMonetaryTuple = [
  currency: CurrencyBit,
  date: string,
  amountDraft: string,
  rateDraft: string,
  isManualRate: BoolBit,
  lastValidManualRateBs: number | null,
];

type CompactIncomeEntryTuple = [
  id: string,
  description: string,
  currency: CurrencyBit,
  date: string,
  amountDraft: string,
  rateDraft: string,
  isManualRate: BoolBit,
  lastValidManualRateBs: number | null,
];

type CompactMonetaryAdjustmentTuple = [
  currency: CurrencyBit,
  amountDraft: string,
  rateDraft: string,
  isManualRate: BoolBit,
  lastValidManualRateBs: number | null,
];

type CompactGrossOverrideTuple = [
  enabled: BoolBit,
  currency: CurrencyBit,
  amountDraft: string,
  rateDraft: string,
  isManualRate: BoolBit,
  lastValidManualRateBs: number | null,
];

type CompactDeductionFieldKey = 'e' | 'h' | 'm' | 'g' | 't';

interface CompactIncomeBlock {
  m: 'l' | 'i';
  g?: CompactGlobalRateTuple;
  l?: CompactDatedMonetaryTuple;
  e?: CompactIncomeEntryTuple[];
}

interface CompactDeductionsBlock {
  r?: 'a' | 's' | 'i';
  h?: 'n' | 'm' | 'r';
  f?: Partial<Record<CompactDeductionFieldKey, CompactDatedMonetaryTuple>>;
}

interface CompactAdjustmentsBlock {
  dc?: string;
  dcl?: number;
  w?: CompactMonetaryAdjustmentTuple;
  av?: CompactMonetaryAdjustmentTuple;
  pc?: CompactMonetaryAdjustmentTuple;
  go?: CompactGrossOverrideTuple;
}

interface CompactBcvBlock {
  r?: number;
  rd?: IsoDateString;
  p?: Array<[IsoDateString, number]>;
  fb?: Record<string, number>;
}

interface CompactShareEnvelopeV1 {
  v: typeof SHARE_CODEC_VERSION;
  n?: string;
  fp?: FiscalParameters;
  i: CompactIncomeBlock;
  d?: CompactDeductionsBlock;
  a?: CompactAdjustmentsBlock;
  b?: CompactBcvBlock;
}

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const BASE64URL_PATTERN = /^[A-Za-z0-9\-_]+$/;
const BASE64URL_LOOKUP = new Int16Array(128).fill(-1);
for (let index = 0; index < BASE64URL_ALPHABET.length; index++) {
  BASE64URL_LOOKUP[BASE64URL_ALPHABET.charCodeAt(index)] = index;
}

const DEDUCTION_KEY_PAIRS: ReadonlyArray<
  readonly [ItemizedDeductionFieldKey, CompactDeductionFieldKey]
> = [
  ['education', 'e'],
  ['hcmInsurance', 'h'],
  ['medicalServices', 'm'],
  ['mortgage', 'g'],
  ['rent', 't'],
];

class DecompressionLimitError extends Error {
  constructor() {
    super('Decompressed share payload exceeds size limit');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function encodeCurrencyBit(currency: CurrencyCode): CurrencyBit {
  return currency === 'USD' ? 1 : 0;
}

function decodeCurrencyBit(bit: unknown): CurrencyCode | null {
  if (bit === 0) {
    return 'Bs';
  }
  if (bit === 1) {
    return 'USD';
  }
  return null;
}

function decodeBoolBit(bit: unknown): boolean | null {
  if (bit === 0) {
    return false;
  }
  if (bit === 1) {
    return true;
  }
  return null;
}

function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  let output = '';
  const length = bytes.length;

  for (let index = 0; index < length; index += 3) {
    const b0 = bytes[index] ?? 0;
    const hasB1 = index + 1 < length;
    const hasB2 = index + 2 < length;
    const b1 = hasB1 ? (bytes[index + 1] ?? 0) : 0;
    const b2 = hasB2 ? (bytes[index + 2] ?? 0) : 0;

    const triple = (b0 << 16) | (b1 << 8) | b2;
    output += BASE64URL_ALPHABET[(triple >> 18) & 0x3f];
    output += BASE64URL_ALPHABET[(triple >> 12) & 0x3f];
    if (hasB1) {
      output += BASE64URL_ALPHABET[(triple >> 6) & 0x3f];
    }
    if (hasB2) {
      output += BASE64URL_ALPHABET[triple & 0x3f];
    }
  }

  return output;
}

function base64UrlToUint8Array(encoded: string): Uint8Array | null {
  const length = encoded.length;
  if (length === 0 || length % 4 === 1 || !BASE64URL_PATTERN.test(encoded)) {
    return null;
  }

  const outputLength = Math.floor((length * 3) / 4);
  const output = new Uint8Array(outputLength);
  let writeIndex = 0;

  for (let index = 0; index < length; index += 4) {
    const c0 = BASE64URL_LOOKUP[encoded.charCodeAt(index)] ?? -1;
    const c1 = BASE64URL_LOOKUP[encoded.charCodeAt(index + 1)] ?? -1;
    const hasC2 = index + 2 < length;
    const hasC3 = index + 3 < length;
    const c2 = hasC2 ? (BASE64URL_LOOKUP[encoded.charCodeAt(index + 2)] ?? -1) : 0;
    const c3 = hasC3 ? (BASE64URL_LOOKUP[encoded.charCodeAt(index + 3)] ?? -1) : 0;

    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      return null;
    }

    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    output[writeIndex++] = (triple >> 16) & 0xff;
    if (hasC2 && writeIndex < outputLength) {
      output[writeIndex++] = (triple >> 8) & 0xff;
    }
    if (hasC3 && writeIndex < outputLength) {
      output[writeIndex++] = triple & 0xff;
    }
  }

  return output;
}

function inflateBounded(bytes: Uint8Array, maxBytes: number): Uint8Array {
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  const inflater = new Inflate((chunk) => {
    totalBytes += chunk.byteLength;
    if (totalBytes > maxBytes) {
      throw new DecompressionLimitError();
    }
    chunks.push(chunk);
  });

  inflater.push(bytes, true);

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

function isDefaultDatedMonetaryDraft(draft: DatedMonetaryDraft): boolean {
  return (
    draft.currency === 'Bs' &&
    draft.amountDraft === '' &&
    draft.rateDraft === '' &&
    !draft.isManualRate &&
    draft.lastValidManualRateBs === null
  );
}

function packDatedMonetary(draft: DatedMonetaryDraft): CompactDatedMonetaryTuple {
  return [
    encodeCurrencyBit(draft.currency),
    draft.date,
    draft.amountDraft,
    draft.rateDraft,
    draft.isManualRate ? 1 : 0,
    draft.lastValidManualRateBs,
  ];
}

function unpackDatedMonetary(raw: unknown): DatedMonetaryDraft | null {
  if (!Array.isArray(raw) || raw.length !== 6) {
    return null;
  }
  const currency = decodeCurrencyBit(raw[0]);
  const isManualRate = decodeBoolBit(raw[4]);
  if (
    currency === null ||
    isManualRate === null ||
    typeof raw[1] !== 'string' ||
    typeof raw[2] !== 'string' ||
    typeof raw[3] !== 'string' ||
    (raw[5] !== null && typeof raw[5] !== 'number')
  ) {
    return null;
  }

  return {
    currency,
    date: raw[1],
    amountDraft: raw[2],
    rateDraft: raw[3],
    isManualRate,
    lastValidManualRateBs: raw[5],
  };
}

function isDefaultMonetaryAdjustment(draft: MonetaryAdjustmentDraft): boolean {
  return (
    draft.currency === 'Bs' &&
    draft.amountDraft === '' &&
    draft.rateDraft === '' &&
    !draft.isManualRate &&
    draft.lastValidManualRateBs === null
  );
}

function packMonetaryAdjustment(draft: MonetaryAdjustmentDraft): CompactMonetaryAdjustmentTuple {
  return [
    encodeCurrencyBit(draft.currency),
    draft.amountDraft,
    draft.rateDraft,
    draft.isManualRate ? 1 : 0,
    draft.lastValidManualRateBs,
  ];
}

function unpackMonetaryAdjustment(raw: unknown): MonetaryAdjustmentDraft | null {
  if (!Array.isArray(raw) || raw.length !== 5) {
    return null;
  }
  const currency = decodeCurrencyBit(raw[0]);
  const isManualRate = decodeBoolBit(raw[3]);
  if (
    currency === null ||
    isManualRate === null ||
    typeof raw[1] !== 'string' ||
    typeof raw[2] !== 'string' ||
    (raw[4] !== null && typeof raw[4] !== 'number')
  ) {
    return null;
  }

  return {
    currency,
    amountDraft: raw[1],
    rateDraft: raw[2],
    isManualRate,
    lastValidManualRateBs: raw[4],
  };
}

function packCompactEnvelope(input: SharePayloadInput): CompactShareEnvelopeV1 {
  const { snapshot, name } = input;
  const envelope: CompactShareEnvelopeV1 = {
    v: SHARE_CODEC_VERSION,
    i: {
      m: snapshot.income.mode === 'itemized' ? 'i' : 'l',
    },
  };

  if (typeof name === 'string' && name.trim().length > 0) {
    const cleaned = sanitizeSimulationName(name, '').slice(0, MAX_SIMULATION_NAME_LENGTH);
    if (cleaned.length > 0) {
      envelope.n = cleaned;
    }
  }

  if (isFiscalParametersCustomized(snapshot.fiscalParameters)) {
    envelope.fp = snapshot.fiscalParameters;
  }

  const { globalReferenceRate, lumpSum, entries } = snapshot.income;
  if (
    globalReferenceRate.isManualOverride ||
    globalReferenceRate.rateDraft !== '' ||
    globalReferenceRate.lastValidRateBs !== null
  ) {
    envelope.i.g = [
      globalReferenceRate.rateDraft,
      globalReferenceRate.isManualOverride ? 1 : 0,
      globalReferenceRate.lastValidRateBs,
    ];
  }

  if (!isDefaultDatedMonetaryDraft(lumpSum)) {
    envelope.i.l = packDatedMonetary(lumpSum);
  }

  if (entries.length > 0) {
    envelope.i.e = entries.map((entry) => [
      entry.id,
      entry.description,
      encodeCurrencyBit(entry.currency),
      entry.date,
      entry.amountDraft,
      entry.rateDraft,
      entry.isManualRate ? 1 : 0,
      entry.lastValidManualRateBs,
    ]);
  }

  const compactDeductions: CompactDeductionsBlock = {};
  if (snapshot.deductions.regimeSelection !== 'auto') {
    compactDeductions.r = snapshot.deductions.regimeSelection === 'single' ? 's' : 'i';
  }
  if (snapshot.deductions.housingType !== 'none') {
    compactDeductions.h = snapshot.deductions.housingType === 'mortgage' ? 'm' : 'r';
  }

  const packedFields: Partial<Record<CompactDeductionFieldKey, CompactDatedMonetaryTuple>> = {};
  for (const [domainKey, shortKey] of DEDUCTION_KEY_PAIRS) {
    const field = snapshot.deductions[domainKey];
    if (!isDefaultDatedMonetaryDraft(field)) {
      packedFields[shortKey] = packDatedMonetary(field);
    }
  }
  if (Object.keys(packedFields).length > 0) {
    compactDeductions.f = packedFields;
  }
  if (
    compactDeductions.r !== undefined ||
    compactDeductions.h !== undefined ||
    compactDeductions.f !== undefined
  ) {
    envelope.d = compactDeductions;
  }

  const { adjustments } = snapshot;
  const compactAdjustments: CompactAdjustmentsBlock = {};
  const parsedDependents = parseInteger(adjustments.dependentCountDraft);
  if (adjustments.dependentCountDraft !== '0' || adjustments.lastValidDependentCount !== 0) {
    compactAdjustments.dc = adjustments.dependentCountDraft;
    if (parsedDependents !== adjustments.lastValidDependentCount) {
      compactAdjustments.dcl = adjustments.lastValidDependentCount;
    }
  }
  if (!isDefaultMonetaryAdjustment(adjustments.withholdings)) {
    compactAdjustments.w = packMonetaryAdjustment(adjustments.withholdings);
  }
  if (!isDefaultMonetaryAdjustment(adjustments.advances)) {
    compactAdjustments.av = packMonetaryAdjustment(adjustments.advances);
  }
  if (!isDefaultMonetaryAdjustment(adjustments.priorCredits)) {
    compactAdjustments.pc = packMonetaryAdjustment(adjustments.priorCredits);
  }
  if (
    adjustments.grossIncomeOverride.enabled ||
    !isDefaultMonetaryAdjustment(adjustments.grossIncomeOverride)
  ) {
    compactAdjustments.go = [
      adjustments.grossIncomeOverride.enabled ? 1 : 0,
      encodeCurrencyBit(adjustments.grossIncomeOverride.currency),
      adjustments.grossIncomeOverride.amountDraft,
      adjustments.grossIncomeOverride.rateDraft,
      adjustments.grossIncomeOverride.isManualRate ? 1 : 0,
      adjustments.grossIncomeOverride.lastValidManualRateBs,
    ];
  }
  if (Object.keys(compactAdjustments).length > 0) {
    envelope.a = compactAdjustments;
  }

  const { bcvRates } = snapshot;
  const compactBcv: CompactBcvBlock = {};
  if (bcvRates.referenceRateBs !== null) {
    compactBcv.r = bcvRates.referenceRateBs;
  }
  if (bcvRates.referenceRateDate !== null) {
    compactBcv.rd = bcvRates.referenceRateDate;
  }
  if (bcvRates.dateRates.length > 0) {
    compactBcv.p = bcvRates.dateRates.map((point) => [point.date, point.rateBs]);
  }
  if (bcvRates.fallbackFieldRates && Object.keys(bcvRates.fallbackFieldRates).length > 0) {
    compactBcv.fb = { ...bcvRates.fallbackFieldRates };
  }
  if (Object.keys(compactBcv).length > 0) {
    envelope.b = compactBcv;
  }

  return envelope;
}

function unpackCompactEnvelope(
  raw: unknown,
): { snapshot: SimulationSnapshot; name: string | null } | null {
  if (!isRecord(raw) || raw.v !== SHARE_CODEC_VERSION) {
    return null;
  }

  let name: string | null = null;
  if (raw.n !== undefined) {
    if (typeof raw.n !== 'string') {
      return null;
    }
    const sanitized = sanitizeSimulationName(raw.n, '');
    name = sanitized.length > 0 ? sanitized : null;
  }

  const fiscalParameters = raw.fp !== undefined ? raw.fp : createDefaultFiscalParameters();

  // Income block
  if (!isRecord(raw.i)) {
    return null;
  }
  const initialIncome = createInitialIncomeState();
  const mode = raw.i.m === 'i' ? 'itemized' : raw.i.m === 'l' ? 'lump-sum' : null;
  if (mode === null) {
    return null;
  }

  let globalReferenceRate: GlobalReferenceRateState = initialIncome.globalReferenceRate;
  if (raw.i.g !== undefined) {
    if (!Array.isArray(raw.i.g) || raw.i.g.length !== 3) {
      return null;
    }
    const isManualOverride = decodeBoolBit(raw.i.g[1]);
    if (
      isManualOverride === null ||
      typeof raw.i.g[0] !== 'string' ||
      (raw.i.g[2] !== null && typeof raw.i.g[2] !== 'number')
    ) {
      return null;
    }
    globalReferenceRate = {
      rateDraft: raw.i.g[0],
      isManualOverride,
      lastValidRateBs: raw.i.g[2],
    };
  }

  let lumpSum: LumpSumIncomeDraft = initialIncome.lumpSum;
  if (raw.i.l !== undefined) {
    const unpackedLumpSum = unpackDatedMonetary(raw.i.l);
    if (!unpackedLumpSum) {
      return null;
    }
    lumpSum = unpackedLumpSum;
  }

  const entries: IncomeEntryDraft[] = [];
  if (raw.i.e !== undefined) {
    if (!Array.isArray(raw.i.e)) {
      return null;
    }
    for (const item of raw.i.e) {
      if (!Array.isArray(item) || item.length !== 8) {
        return null;
      }
      const currency = decodeCurrencyBit(item[2]);
      const isManualRate = decodeBoolBit(item[6]);
      if (
        currency === null ||
        isManualRate === null ||
        typeof item[0] !== 'string' ||
        typeof item[1] !== 'string' ||
        typeof item[3] !== 'string' ||
        typeof item[4] !== 'string' ||
        typeof item[5] !== 'string' ||
        (item[7] !== null && typeof item[7] !== 'number')
      ) {
        return null;
      }
      entries.push({
        id: item[0],
        description: item[1],
        currency,
        date: item[3],
        amountDraft: item[4],
        rateDraft: item[5],
        isManualRate,
        lastValidManualRateBs: item[7],
      });
    }
  }

  const income: IncomeStateDraft = {
    mode,
    globalReferenceRate,
    lumpSum,
    entries,
  };

  // Deductions block
  const deductions: ItemizedDeductionsDraft = createInitialItemizedDeductionsDraft();
  if (raw.d !== undefined) {
    if (!isRecord(raw.d)) {
      return null;
    }
    if (raw.d.r !== undefined) {
      const regimeMap: Record<string, DeductionRegimeSelection> = {
        a: 'auto',
        s: 'single',
        i: 'itemized',
      };
      if (typeof raw.d.r !== 'string' || !(raw.d.r in regimeMap)) {
        return null;
      }
      deductions.regimeSelection = regimeMap[raw.d.r] as DeductionRegimeSelection;
    }
    if (raw.d.h !== undefined) {
      const housingMap: Record<string, HousingDeductionType> = {
        n: 'none',
        m: 'mortgage',
        r: 'rent',
      };
      if (typeof raw.d.h !== 'string' || !(raw.d.h in housingMap)) {
        return null;
      }
      deductions.housingType = housingMap[raw.d.h] as HousingDeductionType;
    }
    if (raw.d.f !== undefined) {
      if (!isRecord(raw.d.f)) {
        return null;
      }
      for (const [domainKey, shortKey] of DEDUCTION_KEY_PAIRS) {
        if (raw.d.f[shortKey] !== undefined) {
          const unpacked = unpackDatedMonetary(raw.d.f[shortKey]);
          if (!unpacked) {
            return null;
          }
          deductions[domainKey] = unpacked;
        }
      }
    }
  }

  // Adjustments block
  const adjustments: TaxAdjustmentsDraft = createInitialTaxAdjustmentsDraft();
  if (raw.a !== undefined) {
    if (!isRecord(raw.a)) {
      return null;
    }
    if (raw.a.dc !== undefined) {
      if (typeof raw.a.dc !== 'string') {
        return null;
      }
      adjustments.dependentCountDraft = raw.a.dc;
      if (raw.a.dcl !== undefined) {
        if (typeof raw.a.dcl !== 'number') {
          return null;
        }
        adjustments.lastValidDependentCount = raw.a.dcl;
      } else {
        const parsed = parseInteger(raw.a.dc);
        adjustments.lastValidDependentCount = parsed !== null ? parsed : 0;
      }
    }
    if (raw.a.w !== undefined) {
      const unpacked = unpackMonetaryAdjustment(raw.a.w);
      if (!unpacked) {
        return null;
      }
      adjustments.withholdings = unpacked;
    }
    if (raw.a.av !== undefined) {
      const unpacked = unpackMonetaryAdjustment(raw.a.av);
      if (!unpacked) {
        return null;
      }
      adjustments.advances = unpacked;
    }
    if (raw.a.pc !== undefined) {
      const unpacked = unpackMonetaryAdjustment(raw.a.pc);
      if (!unpacked) {
        return null;
      }
      adjustments.priorCredits = unpacked;
    }
    if (raw.a.go !== undefined) {
      if (!Array.isArray(raw.a.go) || raw.a.go.length !== 6) {
        return null;
      }
      const enabled = decodeBoolBit(raw.a.go[0]);
      const base = unpackMonetaryAdjustment(raw.a.go.slice(1));
      if (enabled === null || !base) {
        return null;
      }
      const grossOverride: GrossIncomeOverrideDraft = {
        enabled,
        ...base,
      };
      adjustments.grossIncomeOverride = grossOverride;
    }
  }

  // BCV block
  const bcvRates: SimulationBcvSnapshot = {
    referenceRateBs: null,
    referenceRateDate: null,
    dateRates: [],
  };
  if (raw.b !== undefined) {
    if (!isRecord(raw.b)) {
      return null;
    }
    if (raw.b.r !== undefined) {
      if (typeof raw.b.r !== 'number') {
        return null;
      }
      bcvRates.referenceRateBs = raw.b.r;
    }
    if (raw.b.rd !== undefined) {
      if (typeof raw.b.rd !== 'string') {
        return null;
      }
      bcvRates.referenceRateDate = raw.b.rd;
    }
    if (raw.b.p !== undefined) {
      if (!Array.isArray(raw.b.p)) {
        return null;
      }
      const points: BcvRatePoint[] = [];
      for (const pair of raw.b.p) {
        if (!Array.isArray(pair) || pair.length !== 2) {
          return null;
        }
        if (typeof pair[0] !== 'string' || typeof pair[1] !== 'number') {
          return null;
        }
        points.push({ date: pair[0], rateBs: pair[1] });
      }
      bcvRates.dateRates = points;
    }
    if (raw.b.fb !== undefined) {
      if (!isRecord(raw.b.fb)) {
        return null;
      }
      const fallbackFieldRates: Record<string, number> = {};
      for (const [key, value] of Object.entries(raw.b.fb)) {
        if (typeof value !== 'number') {
          return null;
        }
        fallbackFieldRates[key] = value;
      }
      bcvRates.fallbackFieldRates = fallbackFieldRates;
    }
  }

  const candidateSnapshot = {
    schemaVersion: SIMULATION_SCHEMA_VERSION,
    fiscalParameters,
    income,
    deductions,
    adjustments,
    bcvRates,
  };

  const validated = migrateSimulationSnapshot(candidateSnapshot);
  if (!validated) {
    return null;
  }

  return {
    snapshot: validated,
    name,
  };
}

/**
 * Encodes a complete simulation snapshot into a compact, versioned URL hash token (`1.<base64url>`).
 */
export function encodeSharePayload(input: SharePayloadInput): EncodedSharePayload {
  const compact = packCompactEnvelope(input);
  const rawBytes = strToU8(JSON.stringify(compact));
  const compressed = deflateSync(rawBytes, { level: 9 });
  const encodedBody = uint8ArrayToBase64Url(compressed);
  const token = `${SHARE_CODEC_VERSION}.${encodedBody}`;
  const hash = `#${SHARE_HASH_KEY}=${token}`;

  return {
    token,
    hash,
    hashLength: hash.length,
    rawJsonBytes: rawBytes.byteLength,
    compressedBytes: compressed.byteLength,
  };
}

/**
 * Decodes and validates an untrusted share token (`1.<base64url>`) with strict bounds and schema checks.
 */
export function decodeShareToken(rawToken: string): DecodeSharePayloadResult {
  const token = rawToken.trim();
  if (token.length === 0) {
    return {
      ok: false,
      errorCode: 'empty',
      message:
        'El enlace compartido está vacío o incompleto. Se cargó tu estado local de forma segura.',
    };
  }

  if (token.length > MAX_DECODE_PAYLOAD_LENGTH) {
    return {
      ok: false,
      errorCode: 'oversized',
      message:
        'El enlace compartido supera el tamaño máximo admitido y no pudo procesarse de forma segura.',
    };
  }

  const dotIndex = token.indexOf('.');
  if (dotIndex <= 0 || dotIndex === token.length - 1) {
    return {
      ok: false,
      errorCode: 'corrupted',
      message:
        'El enlace compartido está dañado o incompleto. Verifica que se haya copiado por completo.',
    };
  }

  const versionPart = token.slice(0, dotIndex);
  const bodyPart = token.slice(dotIndex + 1);
  const parsedVersion = parseInteger(versionPart);
  if (parsedVersion === null || parsedVersion <= 0) {
    return {
      ok: false,
      errorCode: 'corrupted',
      message:
        'El enlace compartido tiene un formato inválido. Se mantuvo tu simulación local intacta.',
    };
  }

  if (parsedVersion !== SHARE_CODEC_VERSION) {
    return {
      ok: false,
      errorCode: 'unsupported-version',
      message: `Este enlace compartido corresponde a una versión no compatible (v${parsedVersion}). Solicita un enlace generado con la versión actual.`,
    };
  }

  const compressedBytes = base64UrlToUint8Array(bodyPart);
  if (!compressedBytes) {
    return {
      ok: false,
      errorCode: 'corrupted',
      message:
        'El enlace compartido contiene caracteres alterados o fue truncado. Se cargó tu estado local de forma segura.',
    };
  }

  let decompressedBytes: Uint8Array;
  try {
    decompressedBytes = inflateBounded(compressedBytes, MAX_DECOMPRESSED_BYTES);
  } catch (error) {
    if (error instanceof DecompressionLimitError) {
      return {
        ok: false,
        errorCode: 'oversized',
        message:
          'Los datos del enlace compartido superan el tamaño permitido y fueron descartados por seguridad.',
      };
    }
    return {
      ok: false,
      errorCode: 'corrupted',
      message:
        'El enlace compartido está truncado o dañado y no pudo descomprimirse. Se restauró tu estado local.',
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(strFromU8(decompressedBytes));
  } catch {
    return {
      ok: false,
      errorCode: 'corrupted',
      message: 'El contenido del enlace compartido está dañado y no pudo interpretarse.',
    };
  }

  const unpacked = unpackCompactEnvelope(parsedJson);
  if (!unpacked) {
    return {
      ok: false,
      errorCode: 'invalid-schema',
      message:
        'Los datos del enlace compartido no cumplen con la estructura esperada de la calculadora y no se aplicaron.',
    };
  }

  return {
    ok: true,
    snapshot: unpacked.snapshot,
    name: unpacked.name,
  };
}

/**
 * Builds the full shareable URL and classifies its length against browser and messaging limits.
 */
export function buildShareUrl(baseUrl: string, encoded: EncodedSharePayload): ShareUrlBuildResult {
  const cleanBase = baseUrl.split('#')[0]?.split('?')[0] ?? '';
  const url = `${cleanBase}${encoded.hash}`;
  const urlLength = url.length;

  if (urlLength > MAX_SHARE_URL_LENGTH) {
    return {
      url,
      hash: encoded.hash,
      urlLength,
      lengthStatus: 'exceeded',
      lengthNotice: `El enlace supera el límite recomendado de ${MAX_SHARE_URL_LENGTH.toLocaleString('es-VE')} caracteres (${urlLength.toLocaleString('es-VE')} caracteres) y algunos navegadores o aplicaciones podrían truncarlo. Te recomendamos copiar el resumen en texto, imprimir/guardar en PDF o reducir el número de partidas detalladas.`,
    };
  }

  if (urlLength > SAFE_SHARE_URL_LENGTH) {
    return {
      url,
      hash: encoded.hash,
      urlLength,
      lengthStatus: 'warning',
      lengthNotice: `El enlace tiene ${urlLength.toLocaleString('es-VE')} caracteres debido al volumen de partidas registradas. Funciona en navegadores modernos, pero algunas apps de mensajería o correos podrían acortarlo.`,
    };
  }

  return {
    url,
    hash: encoded.hash,
    urlLength,
    lengthStatus: 'ok',
    lengthNotice: null,
  };
}
