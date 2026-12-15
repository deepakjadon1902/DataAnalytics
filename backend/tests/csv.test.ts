import { describe, expect, it } from 'vitest';
import { escapeCsvCell } from '../src/utils/csv.js';

describe('CSV cell encoding', () => {
  it('escapes quotes, commas, and line breaks', () => {
    expect(escapeCsvCell('Olist, "public"\ndata')).toBe('"Olist, ""public""\ndata"');
  });

  it('neutralizes spreadsheet formula prefixes in untrusted text', () => {
    expect(escapeCsvCell('=1+1')).toBe('"\'=1+1"');
    expect(escapeCsvCell('  @SUM(A1:A2)')).toBe('"\'  @SUM(A1:A2)"');
    expect(escapeCsvCell('\t+cmd|calc')).toBe('"\'\t+cmd|calc"');
  });

  it('keeps numeric values numeric in the exported cell text', () => {
    expect(escapeCsvCell(-12.5)).toBe('"-12.5"');
    expect(escapeCsvCell(null)).toBe('""');
  });
});
