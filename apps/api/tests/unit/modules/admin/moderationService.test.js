import { describe, test, expect, jest } from '@jest/globals';
import { ModerationService } from '../../../../src/modules/admin/services/moderationService.js';
import { AuthorizationError } from '../../../../src/errors/AppError.js';

const PRINCIPAL = { userId: 40, roles: ['MODERATOR'] };
const COMPANY_ACTIONS = [
  'partner.verification_status_changed',
  'partner.moderation_status_changed',
];
const ALL_ACTIONS = [
  'listing.moderation_status_changed',
  ...COMPANY_ACTIONS,
  'review.moderation_status_changed',
];
const MODERATOR_PERMISSIONS = [
  'listing.moderate',
  'partner.verify',
  'partner.moderate',
  'review.moderate',
];

function buildService(permissions = MODERATOR_PERMISSIONS) {
  const repository = {
    readToday: jest.fn().mockResolvedValue('2026-12-28'),
    countWaitingListings: jest.fn().mockResolvedValue(12),
    countWaitingCompanies: jest.fn().mockResolvedValue(3),
    countWaitingReviews: jest.fn().mockResolvedValue(0),
    countReportedReviews: jest.fn().mockResolvedValue(1),
    listDecisions: jest.fn().mockResolvedValue({ rows: [], meta: {} }),
    countDecisions: jest.fn().mockResolvedValue([]),
  };
  const permissionResolver = {
    resolvePermissions: jest.fn().mockResolvedValue(new Set(permissions)),
  };
  return {
    repository,
    service: new ModerationService({ repository, permissionResolver }),
  };
}

describe('ModerationService.getQueues', () => {
  test('counts what waits; an empty queue is zero', async () => {
    const { service } = buildService();
    await expect(service.getQueues(PRINCIPAL)).resolves.toEqual({
      listings: 12,
      companies: 3,
      reviews: 0,
      reportedReviews: 1,
    });
  });

  test('a subject the role does not moderate is null and never read', async () => {
    const { service, repository } = buildService(['partner.verify']);
    await expect(service.getQueues(PRINCIPAL)).resolves.toEqual({
      listings: null,
      companies: 3,
      reviews: null,
      reportedReviews: null,
    });
    expect(repository.countWaitingListings).not.toHaveBeenCalled();
    expect(repository.countReportedReviews).not.toHaveBeenCalled();
  });
});

describe('ModerationService.listDecisions', () => {
  test('reads every kind of decision the role makes, by anybody', async () => {
    const { service, repository } = buildService();
    await service.listDecisions(PRINCIPAL);
    expect(repository.listDecisions).toHaveBeenCalledWith(
      expect.objectContaining({ actions: ALL_ACTIONS, actorId: undefined }),
    );
  });

  test('one record is named by its type and id', async () => {
    const { service, repository } = buildService();
    await service.listDecisions(PRINCIPAL, {
      subject: 'COMPANY',
      targetId: 7,
      isOwn: true,
    });
    expect(repository.listDecisions).toHaveBeenCalledWith(
      expect.objectContaining({
        actions: COMPANY_ACTIONS,
        targetType: 'partner',
        targetId: 7,
        actorId: PRINCIPAL.userId,
      }),
    );
  });

  test('names the subject of each decision', async () => {
    const { service, repository } = buildService();
    repository.listDecisions.mockResolvedValue({
      rows: ALL_ACTIONS.map((action) => ({ action })),
      meta: { nextCursor: null },
    });
    const { rows } = await service.listDecisions(PRINCIPAL);
    expect(rows.map((row) => row.subject)).toEqual([
      'LISTING',
      'COMPANY',
      'COMPANY',
      'REVIEW',
    ]);
  });

  test.each([
    ['a subject outside the role', ['review.moderate'], { subject: 'LISTING' }],
    ['a role that moderates nothing', ['user.view'], {}],
  ])('refuses %s before reading', async (_, permissions, filters) => {
    const { service, repository } = buildService(permissions);
    await expect(
      service.listDecisions(PRINCIPAL, filters),
    ).rejects.toBeInstanceOf(AuthorizationError);
    expect(repository.listDecisions).not.toHaveBeenCalled();
  });
});

describe('ModerationService.getDecisionSummary', () => {
  test('adds up the results per subject, and keeps subjects without any', async () => {
    const { service, repository } = buildService();
    const row = (action, decision, total, own) => ({
      action,
      decision,
      total,
      own,
    });
    repository.countDecisions.mockResolvedValue([
      row(COMPANY_ACTIONS[0], 'APPROVED', 4, 1),
      row(COMPANY_ACTIONS[1], 'FLAGGED', 1, 0),
      row('review.moderation_status_changed', 'REJECTED', 2, 2),
    ]);
    const summary = await service.getDecisionSummary(PRINCIPAL);
    expect(summary).toMatchObject({
      period: { from: '2026-11-29', to: '2026-12-28' },
      total: 7,
      own: 3,
    });
    expect(
      summary.subjects.map(({ subject, total }) => [subject, total]),
    ).toEqual([
      ['LISTING', 0],
      ['COMPANY', 5],
      ['REVIEW', 2],
    ]);
  });
});
