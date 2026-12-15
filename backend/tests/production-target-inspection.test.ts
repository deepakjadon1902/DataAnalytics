import { describe, expect, it } from 'vitest';
import { hasVerifiedTlsTransport, validateInspectionUrl } from '../src/scripts/inspect-production-target.js';

describe('production target read-only inspection guard', () => {
  it('requires an encrypted socket with an authorized certificate', () => {
    expect(hasVerifiedTlsTransport({ encrypted: true, authorized: true })).toBe(true);
    expect(hasVerifiedTlsTransport({ encrypted: true, authorized: false })).toBe(false);
    expect(hasVerifiedTlsTransport({ encrypted: false, authorized: true })).toBe(false);
  });

  it('accepts a direct Singapore Neon endpoint with TLS and channel binding', () => {
    const url = validateInspectionUrl(
      'postgresql://user:secret@ep-project.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require',
    );

    expect(url.hostname).toBe('ep-project.ap-southeast-1.aws.neon.tech');
  });

  it('rejects pooled, non-Neon, non-Singapore, and non-TLS endpoints', () => {
    expect(() => validateInspectionUrl(
      'postgresql://user:secret@ep-project-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require',
    )).toThrow(/direct endpoint/);
    expect(() => validateInspectionUrl('postgresql://localhost/neondb')).toThrow(/existing Neon project/);
    expect(() => validateInspectionUrl(
      'postgresql://user:secret@ep-project.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require',
    )).toThrow(/Singapore region/);
    expect(() => validateInspectionUrl(
      'postgresql://user:secret@ep-project.ap-southeast-1.aws.neon.tech/neondb?sslmode=disable&channel_binding=require',
    )).toThrow(/TLS certificate verification/);
    expect(() => validateInspectionUrl(
      'postgresql://user:secret@ep-project.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
    )).toThrow(/channel binding/);
  });
});
