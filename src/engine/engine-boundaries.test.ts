import { describe, expect, it } from 'vitest';

const RAW_ENGINE_FILES = import.meta.glob('./*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const ENGINE_SOURCE_ENTRIES = Object.entries(RAW_ENGINE_FILES)
  .filter(([filePath]) => !filePath.endsWith('.test.ts'))
  .sort(([a], [b]) => a.localeCompare(b));

describe('Engine architectural isolation boundaries', () => {
  it('discovers all standalone engine modules', () => {
    const fileNames = ENGINE_SOURCE_ENTRIES.map(([filePath]) => filePath.replace(/^\.\//, ''));
    expect(fileNames.length).toBeGreaterThanOrEqual(8);
    expect(fileNames).toContain('index.ts');
    expect(fileNames).toContain('islr.ts');
    expect(fileNames).toContain('evaluate.ts');
    expect(fileNames).toContain('monetary.ts');
    expect(fileNames).toContain('deductions.ts');
    expect(fileNames).toContain('breakdown.ts');
  });

  it('contains zero external dependencies and zero imports outside src/engine/', () => {
    const importFromPattern = /\bfrom\s+['"]([^'"]+)['"]/g;
    const bareImportPattern = /^\s*import\s+['"]([^'"]+)['"]/gm;

    for (const [filePath, content] of ENGINE_SOURCE_ENTRIES) {
      const specifiers: string[] = [];

      for (const match of content.matchAll(importFromPattern)) {
        if (match[1]) {
          specifiers.push(match[1]);
        }
      }
      for (const match of content.matchAll(bareImportPattern)) {
        if (match[1]) {
          specifiers.push(match[1]);
        }
      }

      for (const specifier of specifiers) {
        expect(
          specifier.startsWith('./'),
          `Engine module "${filePath}" must only import sibling engine files, found "${specifier}"`,
        ).toBe(true);
      }
    }
  });

  it('contains zero browser, DOM, storage, network, or React globals', () => {
    const stripComments = (source: string) =>
      source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

    const forbiddenGlobals = [
      /\bwindow\b/,
      /\bdocument\b/,
      /\blocalStorage\b/,
      /\bsessionStorage\b/,
      /\bnavigator\b/,
      /\bfetch\s*\(/,
      /\bHTMLElement\b/,
      /\bReact\b/,
    ];

    for (const [filePath, content] of ENGINE_SOURCE_ENTRIES) {
      const codeOnly = stripComments(content);
      for (const pattern of forbiddenGlobals) {
        expect(
          pattern.test(codeOnly),
          `Engine module "${filePath}" must not reference forbidden runtime global ${pattern}`,
        ).toBe(false);
      }
    }
  });
});
