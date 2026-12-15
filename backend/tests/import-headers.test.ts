import { describe, expect, it } from 'vitest';
import { assertSafeSourceColumns } from '../src/services/import.service.js';

describe('source CSV SQL identifiers', () => {
  it('accepts the lowercase underscore headers used by the source tables', () => {
    expect(() => assertSafeSourceColumns(['order_id', 'order_status'], 'orders.csv')).not.toThrow();
  });

  it('rejects duplicate and executable identifier text before SQL construction', () => {
    expect(() => assertSafeSourceColumns(['order_id', 'order_id'], 'orders.csv')).toThrow(/invalid column names/i);
    expect(() => assertSafeSourceColumns(['order_id) VALUES (1); DROP TABLE orders;--'], 'orders.csv')).toThrow(/invalid column names/i);
  });
});
