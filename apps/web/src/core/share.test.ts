import { OFFICIAL_FISCAL_PARAMETERS } from '@carlosreyesdev/islr-engine';
import { describe, expect, it } from 'vitest';
import { createInitialDraft } from './engine';
import { buildShareUrl, decodeDraftFromHash, encodeDraftToHash, SHARE_HASH_PREFIX } from './share';

describe('URL share codec', () => {
  it('round-trips a draft including custom fiscal parameters', () => {
    const draft = createInitialDraft('2026-03-06');
    draft.lumpSumIncome.amount = '4500';
    draft.dependentCount = 3;
    draft.deductions.housingType = 'mortgage';
    draft.deductions.housing.amount = '25000';
    draft.fiscalParameters = {
      ...OFFICIAL_FISCAL_PARAMETERS,
      utValueBs: 48,
    };

    const hash = encodeDraftToHash(draft);
    expect(hash.startsWith(SHARE_HASH_PREFIX)).toBe(true);

    const decoded = decodeDraftFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.lumpSumIncome.amount).toBe('4500');
    expect(decoded?.dependentCount).toBe(3);
    expect(decoded?.deductions.housingType).toBe('mortgage');
    expect(decoded?.fiscalParameters?.utValueBs).toBe(48);
  });

  it('returns null for missing or corrupted hash payloads', () => {
    expect(decodeDraftFromHash('')).toBeNull();
    expect(decodeDraftFromHash('#other=123')).toBeNull();
    expect(decodeDraftFromHash('#s=not-valid-compressed-data')).toBeNull();
  });

  it('builds a complete shareable URL preserving base path', () => {
    const draft = createInitialDraft('2026-03-06');
    const url = buildShareUrl(draft, 'https://carlosreyesweb.github.io/islr/');
    expect(url).toMatch(/^https:\/\/carlosreyesweb\.github\.io\/islr\/#s=/);
  });
});
