import { describe, expect, it, vi } from 'vitest';
import { createDefaultFiscalParameters } from '../domain/fiscal-parameters';
import { consolidateIncome, createInitialIncomeState } from '../domain/income';
import {
  createInitialItemizedDeductionsDraft,
  resolveItemizedDeductions,
} from '../domain/itemized-deductions';
import { encodeSharePayload } from '../domain/share-codec';
import { buildSimulationSnapshot } from '../domain/simulation';
import { createInitialTaxAdjustmentsDraft } from '../domain/tax-adjustments';
import {
  clearShareHashFromUrl,
  extractShareTokenFromHash,
  getShareBaseUrl,
  readShareStateFromLocation,
} from './share-url';

function makeMinimalSnapshot() {
  const fiscalParameters = createDefaultFiscalParameters();
  const income = createInitialIncomeState('2026-03-17');
  income.lumpSum.amountDraft = '100.000,00';
  const deductions = createInitialItemizedDeductionsDraft('2026-03-17');
  const adjustments = createInitialTaxAdjustmentsDraft();
  const incomeSummary = consolidateIncome(income, null, fiscalParameters);
  const resolvedDeductions = resolveItemizedDeductions(deductions, {
    bcvSeries: null,
    fiscalParameters,
    globalReferenceRateBs: null,
    globalReferenceRateDate: null,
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

describe('src/services/share-url.ts', () => {
  it('extracts #s= tokens and ignores normal DOM anchor hashes', () => {
    expect(extractShareTokenFromHash('')).toBeNull();
    expect(extractShareTokenFromHash('#')).toBeNull();
    expect(extractShareTokenFromHash('#main-content')).toBeNull();
    expect(extractShareTokenFromHash('#desglose-calculo')).toBeNull();
    expect(extractShareTokenFromHash('#s=1.abc_DEF-123')).toBe('1.abc_DEF-123');
    expect(extractShareTokenFromHash('#foo=bar&s=1.xyz')).toBe('1.xyz');
    expect(extractShareTokenFromHash('#s=')).toBe('');
  });

  it('decodes valid and invalid location hashes safely', () => {
    const noParam = readShareStateFromLocation({ hash: '#main-content' });
    expect(noParam.hasShareParam).toBe(false);
    expect(noParam.decoded).toBeNull();

    const encoded = encodeSharePayload({ snapshot: makeMinimalSnapshot(), name: 'Prueba URL' });
    const valid = readShareStateFromLocation({ hash: encoded.hash });
    expect(valid.hasShareParam).toBe(true);
    expect(valid.decoded?.ok).toBe(true);
    if (valid.decoded?.ok) {
      expect(valid.decoded.name).toBe('Prueba URL');
      expect(valid.decoded.snapshot.income.lumpSum.amountDraft).toBe('100.000,00');
    }

    const empty = readShareStateFromLocation({ hash: '#s=' });
    expect(empty.hasShareParam).toBe(true);
    expect(empty.decoded?.ok).toBe(false);
  });

  it('preserves root and GitHub Pages subpaths in getShareBaseUrl', () => {
    expect(getShareBaseUrl({ origin: 'http://localhost:4173', pathname: '/' })).toBe(
      'http://localhost:4173/',
    );
    expect(getShareBaseUrl({ origin: 'https://user.github.io', pathname: '/islr/' })).toBe(
      'https://user.github.io/islr/',
    );
  });

  it('clears the hash using history.replaceState without throwing if replaceState fails', () => {
    const replaceState = vi.fn();
    const fakeWindow = {
      location: { pathname: '/islr/', search: '?demo=1' },
      history: { replaceState },
    } as unknown as Window;

    clearShareHashFromUrl(fakeWindow);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/islr/?demo=1');

    const throwingWindow = {
      location: { pathname: '/', search: '' },
      history: {
        replaceState: () => {
          throw new DOMException('Blocked', 'SecurityError');
        },
      },
    } as unknown as Window;

    expect(() => clearShareHashFromUrl(throwingWindow)).not.toThrow();
  });
});
