import { deflateSync, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { BcvRateSeries } from './bcv-rates';
import { createDefaultFiscalParameters } from './fiscal-parameters';
import { consolidateIncome, createIncomeEntryDraft, createInitialIncomeState } from './income';
import {
  compareDeductionRegimes,
  createInitialItemizedDeductionsDraft,
  resolveItemizedDeductions,
} from './itemized-deductions';
import {
  buildShareUrl,
  decodeShareToken,
  encodeSharePayload,
  MAX_DECODE_PAYLOAD_LENGTH,
  MAX_SHARE_URL_LENGTH,
  SAFE_SHARE_URL_LENGTH,
  SHARE_CODEC_VERSION,
} from './share-codec';
import {
  buildSimulationSnapshot,
  mergeBcvSeriesWithSnapshot,
  prepareLoadedSimulation,
  type SimulationSnapshot,
} from './simulation';
import { createInitialTaxAdjustmentsDraft, resolveTaxAdjustments } from './tax-adjustments';

const SAMPLE_BCV_SERIES: BcvRateSeries = {
  provider: 'bcv-today',
  fetchedAt: '2026-03-20T12:00:00Z',
  points: [
    { date: '2026-01-15', rateBs: 60.25 },
    { date: '2026-02-20', rateBs: 62.8 },
    { date: '2026-03-13', rateBs: 64.5 },
    { date: '2026-03-17', rateBs: 66.0 },
  ],
};

function makeComplexSnapshot(options?: {
  customizeFiscal?: boolean;
  entryCount?: number;
}): SimulationSnapshot {
  const fiscalParameters = createDefaultFiscalParameters();
  if (options?.customizeFiscal) {
    fiscalParameters.fiscalYear = 2025;
    fiscalParameters.utValueBs = 50;
    fiscalParameters.singleDeductionUt = 800;
    fiscalParameters.brackets = fiscalParameters.brackets.map((b, idx) =>
      idx === 0 ? { ...b, ratePercent: 7 } : b,
    );
  }

  const income = createInitialIncomeState('2026-03-17');
  income.mode = 'itemized';
  income.lumpSum = {
    currency: 'USD',
    date: '2026-03-13',
    amountDraft: '2500',
    rateDraft: '',
    isManualRate: false,
    lastValidManualRateBs: null,
  };
  income.entries = [
    {
      ...createIncomeEntryDraft({
        id: 'e-1',
        date: '2026-01-15',
        currency: 'USD',
        description: 'Honorarios consultoría enero',
      }),
      amountDraft: '1200,50',
    },
    {
      ...createIncomeEntryDraft({
        id: 'e-2',
        date: '2026-02-20',
        currency: 'Bs',
        description: 'Sueldo febrero',
      }),
      amountDraft: '85.000,00',
    },
    {
      ...createIncomeEntryDraft({
        id: 'e-3',
        date: '2026-03-17',
        currency: 'USD',
        description: 'Bono con tasa manual',
      }),
      amountDraft: '500',
      isManualRate: true,
      rateDraft: '70,25',
      lastValidManualRateBs: 70.25,
    },
  ];

  if (options?.entryCount && options.entryCount > 3) {
    for (let idx = 4; idx <= options.entryCount; idx++) {
      income.entries.push({
        ...createIncomeEntryDraft({
          id: `e-${idx}`,
          date: '2026-03-13',
          currency: idx % 2 === 0 ? 'USD' : 'Bs',
          description: `Factura profesional cliente #${idx} — proyecto especial ${idx * 17}`,
        }),
        amountDraft: `${1000 + idx * 13},75`,
      });
    }
  }

  const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
  deductions.regimeSelection = 'itemized';
  deductions.education.amountDraft = '15.000,00';
  deductions.hcmInsurance.currency = 'USD';
  deductions.hcmInsurance.date = '2026-02-20';
  deductions.hcmInsurance.amountDraft = '450';
  deductions.medicalServices.amountDraft = '8.500,00';
  deductions.housingType = 'mortgage';
  deductions.mortgage.amountDraft = '40.000,00';

  const adjustments = createInitialTaxAdjustmentsDraft();
  adjustments.dependentCountDraft = '2';
  adjustments.lastValidDependentCount = 2;
  adjustments.withholdings.amountDraft = '3.200,00';
  adjustments.advances.currency = 'USD';
  adjustments.advances.amountDraft = '50';
  adjustments.priorCredits.amountDraft = '500,00';
  adjustments.grossIncomeOverride.enabled = true;
  adjustments.grossIncomeOverride.amountDraft = '260.000,00';

  const incomeSummary = consolidateIncome(income, SAMPLE_BCV_SERIES, fiscalParameters);
  const resolvedDeductions = resolveItemizedDeductions(deductions, {
    bcvSeries: SAMPLE_BCV_SERIES,
    fiscalParameters,
    globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
    globalReferenceRateDate: incomeSummary.globalReferenceRateDate,
  });

  return buildSimulationSnapshot({
    fiscalParameters,
    income,
    incomeSummary,
    deductions,
    resolvedDeductions,
    adjustments,
  });
}

function evaluateSnapshotTax(snapshot: SimulationSnapshot, liveSeries: BcvRateSeries | null) {
  const prepared = prepareLoadedSimulation(snapshot, liveSeries);
  const effectiveSeries = mergeBcvSeriesWithSnapshot(liveSeries, prepared.snapshotBcvPoints);
  const incomeSummary = consolidateIncome(
    prepared.income,
    effectiveSeries,
    prepared.fiscalParameters,
  );
  const resolvedDeductions = resolveItemizedDeductions(prepared.deductions, {
    bcvSeries: effectiveSeries,
    fiscalParameters: prepared.fiscalParameters,
    globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
    globalReferenceRateDate: incomeSummary.globalReferenceRateDate,
  });
  const resolvedAdjustments = resolveTaxAdjustments(prepared.adjustments, {
    utValueBs: prepared.fiscalParameters.utValueBs,
    globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
  });
  const grossOverrideResolved = resolvedAdjustments.grossIncomeOverride.resolved;
  const annualGrossIncomeBs =
    prepared.adjustments.grossIncomeOverride.enabled &&
    prepared.adjustments.grossIncomeOverride.amountDraft.trim().length > 0 &&
    grossOverrideResolved?.isValid
      ? grossOverrideResolved.amountBs
      : null;

  return compareDeductionRegimes({
    fiscalParameters: prepared.fiscalParameters,
    annualNetEnrichmentBs: incomeSummary.totalIncomeBs,
    annualGrossIncomeBs,
    itemizedDeductions: resolvedDeductions,
    regimeSelection: prepared.deductions.regimeSelection,
    dependentCount: resolvedAdjustments.dependentCount,
    credits: {
      withholdingsBs: resolvedAdjustments.withholdings.amountBs,
      advancesBs: resolvedAdjustments.advances.amountBs,
      priorCreditsBs: resolvedAdjustments.priorCredits.amountBs,
    },
    globalReferenceRateBs: incomeSummary.globalReferenceRateBs,
  });
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

describe('src/domain/share-codec.ts', () => {
  it('round-trips a complete customized simulation with exact state and offline tax calculation parity', () => {
    const snapshot = makeComplexSnapshot({ customizeFiscal: true });
    const originalOutcome = evaluateSnapshotTax(snapshot, SAMPLE_BCV_SERIES);

    const encoded = encodeSharePayload({
      snapshot,
      name: '  Declaración Personal 2025  ',
    });

    expect(encoded.token.startsWith(`${SHARE_CODEC_VERSION}.`)).toBe(true);
    expect(encoded.hash).toBe(`#s=${encoded.token}`);
    expect(encoded.compressedBytes).toBeLessThan(encoded.rawJsonBytes);

    const decoded = decodeShareToken(encoded.token);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) {
      return;
    }

    expect(decoded.name).toBe('Declaración Personal 2025');
    expect(decoded.snapshot.fiscalParameters).toEqual(snapshot.fiscalParameters);
    expect(decoded.snapshot.income).toEqual(snapshot.income);
    expect(decoded.snapshot.deductions.regimeSelection).toBe('itemized');
    expect(decoded.snapshot.deductions.housingType).toBe('mortgage');
    expect(decoded.snapshot.deductions.education.amountDraft).toBe('15.000,00');
    expect(decoded.snapshot.deductions.hcmInsurance.currency).toBe('USD');
    expect(decoded.snapshot.deductions.hcmInsurance.amountDraft).toBe('450');
    expect(decoded.snapshot.deductions.mortgage.amountDraft).toBe('40.000,00');
    expect(decoded.snapshot.adjustments).toEqual(snapshot.adjustments);
    expect(decoded.snapshot.bcvRates).toEqual(snapshot.bcvRates);

    // Offline reconstruction (liveSeries = null) must produce the exact same tax numbers
    const offlineDecodedOutcome = evaluateSnapshotTax(decoded.snapshot, null);
    expect(offlineDecodedOutcome.activeResult.annualNetEnrichmentBs).toBe(
      originalOutcome.activeResult.annualNetEnrichmentBs,
    );
    expect(offlineDecodedOutcome.activeResult.appliedDeductionBs).toBe(
      originalOutcome.activeResult.appliedDeductionBs,
    );
    expect(offlineDecodedOutcome.activeResult.fiscalYearTaxBs).toBe(
      originalOutcome.activeResult.fiscalYearTaxBs,
    );
    expect(offlineDecodedOutcome.activeResult.taxPayableBs).toBe(
      originalOutcome.activeResult.taxPayableBs,
    );
    expect(offlineDecodedOutcome.activeResult.taxCreditBs).toBe(
      originalOutcome.activeResult.taxCreditBs,
    );
  });

  it('omits default fiscal parameters for compact delta encoding', () => {
    const defaultSnapshot = makeComplexSnapshot({ customizeFiscal: false });
    const customSnapshot = makeComplexSnapshot({ customizeFiscal: true });

    const defaultEncoded = encodeSharePayload({ snapshot: defaultSnapshot });
    const customEncoded = encodeSharePayload({ snapshot: customSnapshot });
    const rawSnapshotJsonBytes = strToU8(JSON.stringify(defaultSnapshot)).byteLength;

    expect(defaultEncoded.rawJsonBytes).toBeLessThan(customEncoded.rawJsonBytes);
    expect(defaultEncoded.hashLength).toBeLessThan(rawSnapshotJsonBytes);
    expect(defaultEncoded.hashLength).toBeLessThan(SAFE_SHARE_URL_LENGTH);

    const decoded = decodeShareToken(defaultEncoded.token);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.snapshot.fiscalParameters).toEqual(createDefaultFiscalParameters());
      expect(decoded.name).toBeNull();
    }
  });

  it('round-trips a clean empty simulation without losing default structure', () => {
    const fiscalParameters = createDefaultFiscalParameters();
    const income = createInitialIncomeState('2026-03-17');
    const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
    const adjustments = createInitialTaxAdjustmentsDraft();
    const incomeSummary = consolidateIncome(income, null, fiscalParameters);
    const resolvedDeductions = resolveItemizedDeductions(deductions, {
      bcvSeries: null,
      fiscalParameters,
      globalReferenceRateBs: null,
      globalReferenceRateDate: null,
    });
    const snapshot = buildSimulationSnapshot({
      fiscalParameters,
      income,
      incomeSummary,
      deductions,
      resolvedDeductions,
      adjustments,
    });

    const encoded = encodeSharePayload({ snapshot });
    expect(encoded.hashLength).toBeLessThan(80);

    const decoded = decodeShareToken(encoded.token);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.snapshot.income.mode).toBe('lump-sum');
      expect(decoded.snapshot.deductions.regimeSelection).toBe('auto');
      expect(decoded.snapshot.adjustments.dependentCountDraft).toBe('0');
    }
  });

  it('returns structured errors without throwing on empty, malformed, truncated, unsupported, oversized, and invalid-schema payloads', () => {
    const empty = decodeShareToken('   ');
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.errorCode).toBe('empty');
    }

    const noDot = decodeShareToken('invalidtokenwithoutdot');
    expect(noDot.ok).toBe(false);
    if (!noDot.ok) {
      expect(noDot.errorCode).toBe('corrupted');
    }

    const badChars = decodeShareToken('1.corrupted!!!***');
    expect(badChars.ok).toBe(false);
    if (!badChars.ok) {
      expect(badChars.errorCode).toBe('corrupted');
    }

    const unsupported = decodeShareToken('2.abcdef');
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) {
      expect(unsupported.errorCode).toBe('unsupported-version');
      expect(unsupported.message).toContain('v2');
    }

    const oversizedToken = decodeShareToken(`1.${'A'.repeat(MAX_DECODE_PAYLOAD_LENGTH + 10)}`);
    expect(oversizedToken.ok).toBe(false);
    if (!oversizedToken.ok) {
      expect(oversizedToken.errorCode).toBe('oversized');
    }

    // Truncated valid token
    const valid = encodeSharePayload({ snapshot: makeComplexSnapshot() });
    const truncated = decodeShareToken(valid.token.slice(0, Math.floor(valid.token.length / 2)));
    expect(truncated.ok).toBe(false);
    if (!truncated.ok) {
      expect(truncated.errorCode).toBe('corrupted');
    }

    // Valid deflate stream containing non-JSON text
    const nonJsonCompressed = deflateSync(strToU8('not-json-at-all'));
    const nonJsonB64 = toBase64Url(nonJsonCompressed);
    const nonJsonResult = decodeShareToken(`1.${nonJsonB64}`);
    expect(nonJsonResult.ok).toBe(false);
    if (!nonJsonResult.ok) {
      expect(nonJsonResult.errorCode).toBe('corrupted');
    }

    // Valid JSON but invalid schema (missing required income block)
    const invalidSchemaCompressed = deflateSync(strToU8(JSON.stringify({ v: 1, i: { m: 'bad' } })));
    const invalidSchemaB64 = toBase64Url(invalidSchemaCompressed);
    const invalidSchemaResult = decodeShareToken(`1.${invalidSchemaB64}`);
    expect(invalidSchemaResult.ok).toBe(false);
    if (!invalidSchemaResult.ok) {
      expect(invalidSchemaResult.errorCode).toBe('invalid-schema');
    }

    // Decompression bomb exceeding MAX_DECOMPRESSED_BYTES
    const bombCompressed = deflateSync(new Uint8Array(300_000).fill(65), { level: 9 });
    const bombB64 = toBase64Url(bombCompressed);
    const bombResult = decodeShareToken(`1.${bombB64}`);
    expect(bombResult.ok).toBe(false);
    if (!bombResult.ok) {
      expect(bombResult.errorCode).toBe('oversized');
    }
  });

  it('classifies share URL lengths into ok, warning, and exceeded and preserves subpaths cleanly', () => {
    const baseUrl = 'https://carlosreyesdev.github.io/islr/?foo=bar#old-hash';

    const okEncoded = encodeSharePayload({ snapshot: makeComplexSnapshot() });
    const okResult = buildShareUrl(baseUrl, okEncoded);
    expect(okResult.url.startsWith('https://carlosreyesdev.github.io/islr/#s=1.')).toBe(true);
    expect(okResult.lengthStatus).toBe('ok');
    expect(okResult.lengthNotice).toBeNull();

    const warningFakeEncoded = {
      ...okEncoded,
      hash: `#s=1.${'a'.repeat(SAFE_SHARE_URL_LENGTH + 100)}`,
    };
    const warningResult = buildShareUrl(baseUrl, warningFakeEncoded);
    expect(warningResult.lengthStatus).toBe('warning');
    expect(warningResult.lengthNotice).toMatch(/caracteres/i);

    const exceededFakeEncoded = {
      ...okEncoded,
      hash: `#s=1.${'a'.repeat(MAX_SHARE_URL_LENGTH + 100)}`,
    };
    const exceededResult = buildShareUrl(baseUrl, exceededFakeEncoded);
    expect(exceededResult.lengthStatus).toBe('exceeded');
    expect(exceededResult.lengthNotice).toMatch(/límite recomendado/i);
  });
});
