import { describe, test, expect } from '@jest/globals';
import { dashboardQuerySchema } from '../../../../src/modules/admin/validators/adminDashboardValidators.js';

const isAccepted = (query) =>
  dashboardQuerySchema.safeParse({ params: {}, query, body: undefined })
    .success;

describe('dashboardQuerySchema', () => {
  test.each([
    {},
    { range: 'today' },
    { range: '7d' },
    { range: '30d' },
    { range: '90d' },
    { range: 'custom', from: '2026-01-01', to: '2026-01-01' },
    { range: 'custom', from: '2028-01-01', to: '2028-12-31' },
  ])('accepts %j', (query) => {
    expect(isAccepted(query)).toBe(true);
  });

  test.each([
    { range: 'year' },
    { range: 'custom' },
    { range: 'custom', from: '2026-01-01' },
    { range: 'custom', to: '2026-01-01' },
    { range: 'custom', from: '2026-01-02', to: '2026-01-01' },
    { range: 'custom', from: '2026-02-30', to: '2026-03-01' },
    { range: 'custom', from: '2025-01-01', to: '2026-01-02' },
  ])('rejects %j', (query) => {
    expect(isAccepted(query)).toBe(false);
  });
});
