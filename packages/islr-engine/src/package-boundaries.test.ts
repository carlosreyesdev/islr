import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC_DIR = dirname(fileURLToPath(import.meta.url));
const ALL_TS_FILES = readdirSync(SRC_DIR)
  .filter((name) => name.endsWith('.ts'))
  .sort();

const RUNTIME_SOURCE_FILES = ALL_TS_FILES.filter((name) => !name.endsWith('.test.ts'));
const TEST_FILES = ALL_TS_FILES.filter((name) => name.endsWith('.test.ts'));

function extractImportSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const importFromPattern = /\bfrom\s+['"]([^'"]+)['"]/g;
  const bareImportPattern = /^\s*import\s+['"]([^'"]+)['"]/gm;

  for (const match of source.matchAll(importFromPattern)) {
    if (match[1]) {
      specifiers.push(match[1]);
    }
  }
  for (const match of source.matchAll(bareImportPattern)) {
    if (match[1]) {
      specifiers.push(match[1]);
    }
  }
  return specifiers;
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

describe('Package architectural isolation boundaries', () => {
  it('discovers all standalone runtime modules', () => {
    expect(RUNTIME_SOURCE_FILES).toEqual([
      'bcv-rates.ts',
      'breakdown.ts',
      'deductions.ts',
      'evaluate.ts',
      'fiscal-parameters.ts',
      'index.ts',
      'islr.ts',
      'labor-income.ts',
      'monetary.ts',
      'numeric.ts',
    ]);
  });

  it('runtime modules contain zero external dependencies and only import local .js sibling modules', () => {
    for (const fileName of RUNTIME_SOURCE_FILES) {
      const content = readFileSync(join(SRC_DIR, fileName), 'utf8');
      const specifiers = extractImportSpecifiers(content);

      for (const specifier of specifiers) {
        expect(
          specifier.startsWith('./') && specifier.endsWith('.js'),
          `Module "${fileName}" must only import sibling ESM modules ("./*.js"), found "${specifier}"`,
        ).toBe(true);
      }
    }
  });

  it('runtime modules contain zero browser, DOM, storage, network, Node, or React globals', () => {
    const forbiddenGlobals = [
      /\bwindow\b/,
      /\bdocument\b/,
      /\blocalStorage\b/,
      /\bsessionStorage\b/,
      /\bnavigator\b/,
      /\bfetch\s*\(/,
      /\bHTMLElement\b/,
      /\bReact\b/,
      /\bprocess\b/,
      /\bBuffer\b/,
    ];

    for (const fileName of RUNTIME_SOURCE_FILES) {
      const content = readFileSync(join(SRC_DIR, fileName), 'utf8');
      const codeOnly = stripComments(content);

      for (const pattern of forbiddenGlobals) {
        expect(
          pattern.test(codeOnly),
          `Module "${fileName}" must not reference forbidden runtime global ${pattern}`,
        ).toBe(false);
      }
    }
  });

  it('runtime modules contain zero coupling to specific external BCV providers or UI form drafts', () => {
    const forbiddenTerms = [/bcv-today/, /dolarapi/, /amountDraft/, /rateDraft/];

    for (const fileName of RUNTIME_SOURCE_FILES) {
      const content = readFileSync(join(SRC_DIR, fileName), 'utf8');
      for (const pattern of forbiddenTerms) {
        expect(
          pattern.test(content),
          `Module "${fileName}" must stay provider- and UI-agnostic (found ${pattern})`,
        ).toBe(false);
      }
    }
  });

  it('test files remain completely self-contained inside the package', () => {
    for (const fileName of TEST_FILES) {
      const content = readFileSync(join(SRC_DIR, fileName), 'utf8');
      const specifiers = extractImportSpecifiers(content);

      for (const specifier of specifiers) {
        const isAllowed =
          specifier.startsWith('./') ||
          specifier === 'vitest' ||
          (fileName === 'package-boundaries.test.ts' && specifier.startsWith('node:'));

        expect(
          isAllowed,
          `Test "${fileName}" must not import outside the package, found "${specifier}"`,
        ).toBe(true);
      }
    }
  });
});
