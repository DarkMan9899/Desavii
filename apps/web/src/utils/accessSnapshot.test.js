import { describe, test, expect } from 'vitest';
import { createAccessSnapshot, hasLostAccess } from './accessSnapshot.js';

const NORTH = { partner_id: 11 };
const SOUTH = { partner_id: 12 };

function snapshot(overrides = {}) {
  return createAccessSnapshot({
    userId: 7,
    roles: ['CUSTOMER', 'MANAGER'],
    permissions: ['blog.manage'],
    companies: [NORTH, SOUTH],
    ...overrides,
  });
}

describe('createAccessSnapshot (apps/web/src/utils)', () => {
  test('keeps roles, permissions and company ids', () => {
    expect(snapshot()).toEqual({
      userId: 7,
      roles: ['CUSTOMER', 'MANAGER'],
      permissions: ['blog.manage'],
      companyIds: [11, 12],
    });
  });

  test('is null for a signed-out visitor', () => {
    expect(createAccessSnapshot({ userId: null })).toBeNull();
    expect(createAccessSnapshot({ userId: undefined })).toBeNull();
  });
});

describe('hasLostAccess (apps/web/src/utils)', () => {
  test('detects a removed company', () => {
    expect(hasLostAccess(snapshot(), snapshot({ companies: [NORTH] }))).toBe(
      true,
    );
  });

  test('detects a removed role or permission', () => {
    expect(hasLostAccess(snapshot(), snapshot({ roles: ['CUSTOMER'] }))).toBe(
      true,
    );
    expect(hasLostAccess(snapshot(), snapshot({ permissions: [] }))).toBe(true);
  });

  test('gaining access, or no change at all, is not a loss', () => {
    expect(hasLostAccess(snapshot(), snapshot())).toBe(false);
    expect(
      hasLostAccess(
        snapshot({ companies: [NORTH] }),
        snapshot({ roles: ['CUSTOMER', 'MANAGER', 'SUPPORT'] }),
      ),
    ).toBe(false);
  });

  test('a different user or a signed-out state is not a loss for the same user', () => {
    expect(hasLostAccess(snapshot(), snapshot({ userId: 8, roles: [] }))).toBe(
      false,
    );
    expect(hasLostAccess(snapshot(), null)).toBe(false);
    expect(hasLostAccess(null, snapshot())).toBe(false);
  });
});
