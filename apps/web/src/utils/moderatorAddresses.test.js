import { describe, expect, test } from 'vitest';
import { toModeratorAddress } from './moderatorAddresses.js';

describe('toModeratorAddress', () => {
  test.each([
    ['/en/admin', '/en/moderator'],
    ['/en/admin/', '/en/moderator'],
    ['/hy/admin/listings', '/hy/moderator/listings'],
    ['/hy/admin/listings/7', '/hy/moderator/listings/7'],
    ['/ru/admin/partners/3', '/ru/moderator/companies/3'],
    ['/en/admin/reviews/5', '/en/moderator/reviews/5'],
    ['/en/admin/notifications', '/en/moderator/notifications'],
    ['/en/admin/messages/9', '/en/account/messages/9'],
    [
      '/en/admin/partners?verificationStatus=PENDING&sort=oldest#top',
      '/en/moderator/companies?verificationStatus=PENDING&sort=oldest#top',
    ],
    ['/en/admin?range=7d', '/en/moderator?range=7d'],
  ])('%s is now %s', (before, now) => {
    expect(toModeratorAddress(before)).toBe(now);
  });

  test.each([
    '/en/admin/settings',
    '/en/admin/users/4',
    '/en/admin/listings/7/edit',
    '/en/admin/ai/moderation',
    '/en/admin/constructor',
    '/en/administration',
    '/en/moderator/listings',
    '/en/partner/listings/7',
    '/en',
  ])('%s has none', (path) => {
    expect(toModeratorAddress(path)).toBeNull();
  });
});
