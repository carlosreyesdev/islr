import { describe, expect, it } from 'vitest';
import { getTaxGlossaryEntry, TAX_GLOSSARY, TAX_TERM_IDS, type TaxTermId } from './tax-glossary';

describe('tax-glossary', () => {
  it('defines all six required Venezuelan ISLR glossary terms', () => {
    const expectedIds: TaxTermId[] = [
      'ut',
      'sustraendo',
      'desgravamen',
      'carga-familiar',
      'tasa-efectiva',
      'tasa-marginal',
    ];

    expect(TAX_TERM_IDS).toEqual(expectedIds);
    expect(Object.keys(TAX_GLOSSARY)).toEqual(expectedIds);
  });

  it('returns concise Spanish entries with legal references and safe accessible trigger labels', () => {
    for (const id of TAX_TERM_IDS) {
      const entry = getTaxGlossaryEntry(id);

      expect(entry.id).toBe(id);
      expect(entry.term.trim().length).toBeGreaterThan(0);
      expect(entry.shortLabel.trim().length).toBeGreaterThan(0);
      expect(entry.summary.trim().length).toBeGreaterThan(20);
      expect(entry.legalReference.trim().length).toBeGreaterThan(0);
      expect(entry.triggerAriaLabel.trim().length).toBeGreaterThan(0);
      // Preserves US-004 invariant that no button accessible name contains "calcular"
      expect(entry.triggerAriaLabel.toLowerCase()).not.toContain('calcular');
    }
  });
});
