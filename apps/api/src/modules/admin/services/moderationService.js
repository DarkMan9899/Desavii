/**
 * ModerationService — the overview of moderation work: what waits for a
 * decision and what has been decided. Reads only; each decision itself
 * belongs to the module that owns the record (listings, partners, reviews).
 *
 * A subject the reader's role does not moderate is never read. Its waiting
 * count is `null`, not zero, and its decisions are left out.
 *
 * Decisions come from the audit log, but this is not the audit log
 * (`auditLogService.js`, `audit.view`): only moderation decisions, and no
 * network addresses.
 */

import { AuthorizationError } from '../../../errors/AppError.js';
import { resolveDashboardPeriod } from '../../../core/domain/dashboardPeriod.js';

export const MODERATION_SUBJECTS = Object.freeze({
  LISTING: 'LISTING',
  COMPANY: 'COMPANY',
  REVIEW: 'REVIEW',
});

// Any one of the permissions is enough, as on the subject's own pages.
// `targetType` is what the audit log calls the subject.
const SUBJECTS = Object.freeze({
  LISTING: {
    targetType: 'listing',
    permissions: ['listing.moderate'],
    actions: ['listing.moderation_status_changed'],
  },
  COMPANY: {
    targetType: 'partner',
    permissions: ['partner.verify', 'partner.moderate'],
    actions: [
      'partner.verification_status_changed',
      'partner.moderation_status_changed',
    ],
  },
  REVIEW: {
    targetType: 'review',
    permissions: ['review.moderate'],
    actions: ['review.moderation_status_changed'],
  },
});

const SUBJECT_BY_ACTION = new Map(
  Object.entries(SUBJECTS).flatMap(([subject, { actions }]) =>
    actions.map((action) => [action, subject]),
  ),
);

export class ModerationService {
  #repository;

  #permissionResolver;

  constructor({ repository, permissionResolver }) {
    this.#repository = repository;
    this.#permissionResolver = permissionResolver;
  }

  async #listModeratedSubjects(principal) {
    const granted = await this.#permissionResolver.resolvePermissions(
      principal.roles,
    );
    return Object.keys(SUBJECTS).filter((subject) =>
      SUBJECTS[subject].permissions.some((key) => granted.has(key)),
    );
  }

  /** The audit actions of the asked subject, or of all the reader moderates. */
  async #resolveActions(principal, subject) {
    const moderated = await this.#listModeratedSubjects(principal);
    const asked = subject ? [subject] : moderated;
    if (asked.length === 0 || !asked.every((key) => moderated.includes(key))) {
      throw new AuthorizationError();
    }
    return asked.flatMap((key) => SUBJECTS[key].actions);
  }

  async getQueues(principal) {
    const moderated = await this.#listModeratedSubjects(principal);
    const read = (subject, count) =>
      moderated.includes(subject) ? count() : null;
    const [listings, companies, reviews, reportedReviews] = await Promise.all([
      read('LISTING', () => this.#repository.countWaitingListings()),
      read('COMPANY', () => this.#repository.countWaitingCompanies()),
      read('REVIEW', () => this.#repository.countWaitingReviews()),
      read('REVIEW', () => this.#repository.countReportedReviews()),
    ]);
    return { listings, companies, reviews, reportedReviews };
  }

  /**
   * @param {{subject?: string, targetId?: number, decision?: string,
   *   isOwn?: boolean, dateFrom?: string, dateTo?: string}} filters
   */
  async listDecisions(
    principal,
    { subject, isOwn, ...filters } = {},
    { cursor, limit, languageCode } = {},
  ) {
    const actions = await this.#resolveActions(principal, subject);
    const { rows, meta } = await this.#repository.listDecisions({
      ...filters,
      actions,
      targetType: SUBJECTS[subject]?.targetType,
      actorId: isOwn ? principal.userId : undefined,
      cursor,
      limit,
      languageCode,
    });
    return {
      rows: rows.map((row) => ({
        ...row,
        subject: SUBJECT_BY_ACTION.get(row.action),
      })),
      meta,
    };
  }

  /** The decisions of a period, counted per subject and result. */
  async getDecisionSummary(principal, request = {}) {
    const [actions, today] = await Promise.all([
      this.#resolveActions(principal),
      this.#repository.readToday(),
    ]);
    const period = resolveDashboardPeriod(request, today);
    const counts = await this.#repository.countDecisions({
      actions,
      dateFrom: period.from,
      dateTo: period.to,
      userId: principal.userId,
    });
    const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
    const moderated = [
      ...new Set(actions.map((a) => SUBJECT_BY_ACTION.get(a))),
    ];
    return {
      period,
      total: sum(counts, 'total'),
      own: sum(counts, 'own'),
      subjects: moderated.map((subject) => {
        const rows = counts.filter(
          (row) => SUBJECT_BY_ACTION.get(row.action) === subject,
        );
        return {
          subject,
          total: sum(rows, 'total'),
          results: rows.map(({ action, decision, total }) => ({
            action,
            decision,
            total,
          })),
        };
      }),
    };
  }
}

export default ModerationService;
