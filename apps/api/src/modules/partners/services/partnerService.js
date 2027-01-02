import {
  NotFoundError,
  AuthenticationError,
  AuthorizationError,
  ValidationError,
  ConflictError,
} from '../../../errors/AppError.js';
import { createNoOpEventBus } from '../../../core/events/domainEventBus.js';
import { createDomainEvent } from '../../../core/events/createDomainEvent.js';
import { EVENT_TYPES } from '../../../core/events/eventTypes.js';
import { withTransaction } from '../../../infrastructure/database/transaction.js';
import { isPartnerOwner } from '../../../infrastructure/database/repositories/partnerEmployeeRepository.js';
import { assertUnchangedSince } from '../../../core/domain/decisionGuard.js';
import {
  COMPANY_STANDINGS,
  companyStanding,
} from '../../../core/domain/companyStanding.js';
import { PARTNER_CAPABILITIES } from '../../../core/domain/partnerCapabilities.js';
import {
  assertIsPartnerMember,
  assertPartnerCapability,
} from '../authorization/partnerAuthorization.js';
import {
  findLanguageIdByCode,
  resolveLocaleIds,
} from '../../../infrastructure/database/repositories/languageRepository.js';
import {
  classifyMimeType,
  isWithinSizeLimit,
} from '../../media/validators/mediaConstraints.js';
import { slugify } from '../../../core/domain/slugify.js';

// P1.2 (Master Roadmap) — DRAFT/NEEDS_CHANGES are the two codes added to
// the shared moderation_statuses lookup for self-service onboarding (see
// seeds/001_lookups.js's own comment); PENDING/APPROVED/REJECTED already
// existed. `updateVerificationStatus` (admin-only) only accepts the
// three admin-facing outcomes below — DRAFT is owner-only (set at
// creation) and reached again only implicitly, never admin-settable.
const VERIFICATION_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'NEEDS_CHANGES',
];
// Pre-existing, tested admin behavior (adminPartnerManagement.test.js):
// PENDING/APPROVED/REJECTED are freely inter-transitionable at any
// time — an admin can re-approve a previously-rejected partner, or
// reject an already-approved one after a later-discovered issue. That
// permissiveness predates NEEDS_CHANGES and must not regress just
// because a stricter state machine would read more cleanly. What IS
// new and real: an application still in DRAFT (never submitted) or
// NEEDS_CHANGES (currently in the applicant's own court, not the
// admin's) is never something an admin "reviews" — and NEEDS_CHANGES
// itself is only ever reachable from PENDING, since it didn't exist
// before and has no legacy behavior to preserve.
const UNREVIEWABLE_STATUSES = ['DRAFT', 'NEEDS_CHANGES'];
// What the applicant is told. Going back to PENDING is not a decision, so
// nobody is told about it.
const APPLICATION_DECISION_EVENTS = Object.freeze({
  APPROVED: EVENT_TYPES.PARTNER_APPROVED,
  REJECTED: EVENT_TYPES.PARTNER_REJECTED,
  NEEDS_CHANGES: EVENT_TYPES.PARTNER_NEEDS_CHANGES,
});
// The owner has to know why, so these are refused without a reason.
const EXPLAINED_STATUSES = ['REJECTED', 'NEEDS_CHANGES', 'FLAGGED'];

/** What the reviewer wrote to the owner, or `null` where nothing is needed. */
function readReason(statusCode, reviewNote) {
  if (!EXPLAINED_STATUSES.includes(statusCode)) return null;
  const reason = reviewNote?.trim();
  if (!reason) {
    throw new ValidationError('A reason the owner can read is required.', [
      { field: 'reviewNote', issue: 'REQUIRED' },
    ]);
  }
  return reason;
}

/**
 * Deciding the same once more would tell the owner twice, and silently drop
 * the second reason.
 */
function assertIsNewDecision(currentStatusCode, statusCode) {
  if (currentStatusCode === statusCode) {
    throw new ConflictError(
      `The company is already in ${statusCode} state.`,
      'DECISION_ALREADY_MADE',
    );
  }
}

// An owner may only edit/submit their OWN application while it's
// actually theirs to change — never while it's under review or once it is
// approved. A rejected company is corrected and submitted again (Phase 03.3).
const OWNER_EDITABLE_STATUSES = ['DRAFT', 'NEEDS_CHANGES', 'REJECTED'];
// P1.2: no legal/KYC document requirement is defined for Desavii yet —
// deliberately NOT invented here (see the Master Roadmap's explicit
// instruction). This is the one real extension point: a future
// `requiredDocuments`/KYC step would run right after this list is
// satisfied, before submitMyApplication moves the application to
// PENDING, without changing anything else in this state machine.
const REQUIRED_FIELDS_TO_SUBMIT = [
  'legalName',
  'displayName',
  'email',
  'phone',
];

// This schema's shared `moderation_statuses` lookup has no literal
// SUSPENDED/RESTORED value — a partner's "moderation" lifecycle (as
// opposed to its "verification" lifecycle) only ever moves between
// APPROVED (visible, in good standing) and FLAGGED (hidden from the
// public, with all its listings — see `core/domain/companyStanding.js`).
// "Suspend" sets FLAGGED; "restore" sets APPROVED back. Both are only for a
// company whose application is approved: before that there is nothing to
// hide, and "restore" would pass for an approval nobody gave.
const MODERATION_STATUSES = ['APPROVED', 'FLAGGED'];
const MODERATION_DECISION_EVENTS = Object.freeze({
  APPROVED: EVENT_TYPES.PARTNER_RESTORED,
  FLAGGED: EVENT_TYPES.PARTNER_SUSPENDED,
});

const OWNER_ROLE = 'OWNER';

/**
 * PartnerService — public Service for the Partners module.
 *
 * Phase 5, minimal scope by design (see docs/plan "Phase 5 — Partner
 * Listing Creation"): this module does NOT do partner onboarding/creation
 * — every partner org today is seeded (`005_dev_accounts.js`). Its one job
 * was letting an authenticated user discover which partner org(s) they
 * belong to, so the frontend can gate/populate the listing wizard.
 *
 * Phase 10 (redesign) adds the module's first public reads: a Companies
 * directory listing and a single company's public profile.
 *
 * Phase 11 (Admin Platform) adds the module's first admin-scoped read
 * (another user's memberships, for the User Management detail page) and,
 * in a later stage, its first mutations (approve/reject/suspend/restore
 * a partner's verification status) — both gated by the injected
 * `permissionResolver`/`auditLogger`, mirroring every other module's
 * pattern rather than inventing a new one.
 */

export class PartnerService {
  #partnerRepository;

  #permissionResolver;

  #auditLogger;

  #eventBus;

  #storageProvider;

  constructor({
    partnerRepository,
    permissionResolver,
    auditLogger,
    eventBus = createNoOpEventBus(),
    storageProvider,
  }) {
    this.#eventBus = eventBus;
    this.#partnerRepository = partnerRepository;
    this.#permissionResolver = permissionResolver;
    this.#auditLogger = auditLogger;
    this.#storageProvider = storageProvider;
  }

  /** No owner fallback — every caller of these Stage 11.2 admin methods is inherently acting on someone else's org. */
  async #assertAnyPermission(principal, permissionKeys) {
    const granted = await Promise.all(
      permissionKeys.map((key) =>
        this.#permissionResolver.hasPermission(principal.roles, key),
      ),
    );
    if (!granted.some(Boolean)) throw new AuthorizationError();
  }

  async #assertPermission(principal, permissionKey) {
    const granted = await this.#permissionResolver.hasPermission(
      principal.roles,
      permissionKey,
    );
    if (!granted) throw new AuthorizationError();
  }

  /** The companies whose workspace this user has: every one they belong to, whatever its status. */
  async getMyPartnerships(principal) {
    return this.#partnerRepository.listMembershipsForUser(principal.userId);
  }

  /**
   * `GET /partners/applications` — the companies this user applied for and
   * owns, whatever became of each application. A company they only work for
   * is not among them: its application is its owner's.
   */
  async getMyApplications(principal) {
    if (!principal) throw new AuthenticationError();
    const memberships = await this.#partnerRepository.listMembershipsForUser(
      principal.userId,
    );
    return memberships.filter(({ roleCode }) => roleCode === OWNER_ROLE);
  }

  /** Owner-only gate shared by every self-service application method below — 404-masked, matching this codebase's "don't reveal existence to a non-owner" convention elsewhere (payments, bookings). */
  async #assertOwnsApplication(principal, partnerId) {
    if (!principal) throw new AuthenticationError();
    const owns = await isPartnerOwner(principal.userId, partnerId);
    if (!owns) throw new NotFoundError('Application not found.');
  }

  /**
   * P1.3 (Master Roadmap) — any ACTIVE `partner_employees` row, any
   * role — the read gate for `getMyCompanyProfile`. Deliberately weaker
   * than `#assertCanManageProfile` below: a receptionist-tier EDITOR
   * should be able to see the company profile they work for, even
   * though only the OWNER may change it (D24, Phase 1.4).
   */
  async #assertIsMember(principal, partnerId) {
    return assertIsPartnerMember(principal, partnerId);
  }

  /**
   * P1.3 (Master Roadmap) — owner bypass + `MANAGE_COMPANY_PROFILE`
   * capability, mirroring `inventoryConnectionService.js#assertCapability`'s
   * exact established pattern for this same `partner_employees` RBAC
   * system.
   */
  async #assertCanManageProfile(principal, partnerId) {
    return assertPartnerCapability(
      principal,
      partnerId,
      PARTNER_CAPABILITIES.MANAGE_COMPANY_PROFILE,
    );
  }

  /**
   * Starts a new company as a DRAFT application of its own. Any
   * authenticated user may apply, for as many companies as they have (D02):
   * one that waits for its decision does not stand in the way of another.
   *
   * What is refused is the same application sent twice (a double click, a
   * repeated request, a second tab): the person already has an undecided
   * application for a company of that name. Their requests run one after the
   * other (`lockOwner`), so two sent at the same moment cannot both pass.
   */
  async applyToBecomePartner(principal, data) {
    if (!principal) throw new AuthenticationError();

    const displayName = data.displayName?.trim();
    if (!displayName) {
      throw new ValidationError('A business/display name is required.', [
        { field: 'displayName', issue: 'REQUIRED' },
      ]);
    }

    return withTransaction(async (connection) => {
      await this.#partnerRepository.lockOwner(principal.userId, connection);
      const isRepeated = await this.#partnerRepository.hasUndecidedApplication(
        principal.userId,
        displayName,
        connection,
      );
      if (isRepeated) {
        throw new ConflictError(
          'You already have an application for a company with this name.',
          'COMPANY_APPLICATION_EXISTS',
        );
      }

      const created = await this.#partnerRepository.createApplication(
        {
          legalName: data.legalName?.trim() || displayName,
          displayName,
          slug: await this.#findFreeSlug(displayName, connection),
          email: data.email?.trim() || null,
          phone: data.phone?.trim() || null,
          website: data.website?.trim() || null,
          ownerUserId: principal.userId,
        },
        connection,
      );
      const descriptions = await this.#saveDescriptions(
        created.id,
        data.descriptions,
        connection,
      );

      await this.#auditLogger.record(
        {
          actorId: principal.userId,
          action: 'partner.application_created',
          targetType: 'partner',
          targetId: created.id,
          afterSnapshot: { displayName: created.displayName },
        },
        connection,
      );

      return { ...created, translations: descriptions };
    });
  }

  /**
   * The company's address on the site, from its name. Numbered when it is
   * taken rather than refused: the form shows no address to correct.
   */
  async #findFreeSlug(displayName, connection) {
    const slug = slugify(displayName) || `partner-${Date.now()}`;
    let candidate = slug;
    let attempt = 1;
    // eslint-disable-next-line no-await-in-loop -- a short search: each step depends on the one before
    while (await this.#partnerRepository.slugExists(candidate, connection)) {
      attempt += 1;
      candidate = `${slug}-${attempt}`;
    }
    return candidate;
  }

  /**
   * Writes each given text under its own language and leaves every other
   * language as it is. Nothing is ever stored under a language the writer
   * did not name (TD-154).
   *
   * @param {number} partnerId
   * @param {Record<string, string>|undefined} descriptions text by language code
   * @returns {Promise<Array<object>>} all stored texts of the company
   */
  async #saveDescriptions(partnerId, descriptions, connection) {
    // One after the other: they share the transaction's connection.
    // eslint-disable-next-line no-restricted-syntax
    for (const [languageCode, text] of Object.entries(descriptions ?? {})) {
      // eslint-disable-next-line no-await-in-loop
      const languageId = await findLanguageIdByCode(languageCode, connection);
      if (languageId === null) {
        throw new ValidationError('This language is not available.', [
          { field: `descriptions.${languageCode}`, issue: 'UNKNOWN_LANGUAGE' },
        ]);
      }
      // eslint-disable-next-line no-await-in-loop
      await this.#partnerRepository.upsertTranslation(
        { partnerId, languageId, description: text.trim() },
        connection,
      );
    }
    return this.#partnerRepository.findTranslations(partnerId, connection);
  }

  /** Owner-only read of an in-progress or resolved application — full detail, including the admin's reviewNote if any. */
  async getMyApplication(principal, partnerId) {
    await this.#assertOwnsApplication(principal, partnerId);
    const application = await this.#partnerRepository.findByIdAdmin(partnerId);
    if (!application) throw new NotFoundError('Application not found.');
    return application;
  }

  /**
   * The owner's application, held until the transaction ends, if it is theirs
   * to change now (see OWNER_EDITABLE_STATUSES). Holding the row keeps an
   * edit, a submission and a reviewer's decision from crossing each other.
   */
  async #lockEditableApplication(partnerId, connection) {
    const application = await this.#lockPartner(partnerId, connection);
    if (!OWNER_EDITABLE_STATUSES.includes(application.verificationStatusCode)) {
      throw new ConflictError(
        'This application cannot be changed in its current state.',
        'APPLICATION_NOT_EDITABLE',
      );
    }
    return application;
  }

  /** Owner-only edit — only while the application is still theirs to change. */
  async updateMyApplication(principal, partnerId, data) {
    await this.#assertOwnsApplication(principal, partnerId);

    return withTransaction(async (connection) => {
      await this.#lockEditableApplication(partnerId, connection);
      if (data.descriptions) {
        await this.#partnerRepository.touch(partnerId, connection);
        await this.#saveDescriptions(partnerId, data.descriptions, connection);
      }
      return this.#partnerRepository.updateApplication(
        partnerId,
        {
          legalName: data.legalName?.trim(),
          displayName: data.displayName?.trim(),
          email: data.email?.trim(),
          phone: data.phone?.trim(),
          website: data.website?.trim(),
        },
        connection,
      );
    });
  }

  /**
   * Owner-only — hands the application to the reviewers (PENDING), the first
   * time or again after it was returned or rejected. It stays the same
   * company: its data, people and listings are kept, and so is a suspension,
   * which only Restore lifts. The reviewer's note is cleared from the company
   * because it no longer applies; the decision it came with stays in the
   * audit log.
   * Validates the same minimal, non-KYC contact-reachability fields
   * REQUIRED_FIELDS_TO_SUBMIT names; see that constant's comment for the
   * real, deliberate KYC extension point this does NOT implement.
   */
  async submitMyApplication(principal, partnerId) {
    await this.#assertOwnsApplication(principal, partnerId);

    return withTransaction(async (connection) => {
      const before = await this.#lockEditableApplication(partnerId, connection);

      const missing = REQUIRED_FIELDS_TO_SUBMIT.filter(
        (field) => !before[field],
      );
      if (missing.length > 0) {
        throw new ValidationError(
          'Please complete all required fields before submitting.',
          missing.map((field) => ({ field, issue: 'REQUIRED' })),
        );
      }

      const updated = await this.#partnerRepository.updateVerificationStatus(
        partnerId,
        'PENDING',
        { reviewNote: null },
        connection,
      );

      await this.#auditLogger.record(
        {
          actorId: principal.userId,
          action: 'partner.application_submitted',
          targetType: 'partner',
          targetId: partnerId,
          beforeSnapshot: {
            verificationStatusCode: before.verificationStatusCode,
          },
          afterSnapshot: { verificationStatusCode: 'PENDING' },
        },
        connection,
      );

      return updated;
    });
  }

  /**
   * P1.3 (Master Roadmap) — owner/staff read of their own company
   * profile (any status, not just APPROVED — a partner can preview
   * their own profile mid-edit regardless of moderation state).
   */
  async getMyCompanyProfile(principal, partnerId) {
    await this.#assertIsMember(principal, partnerId);
    const partner = await this.#partnerRepository.findByIdAdmin(partnerId);
    if (!partner) throw new NotFoundError('Partner not found.');
    // The reviewer wrote the note to the applicant, not to the staff.
    const isOwner = await isPartnerOwner(principal.userId, partnerId);
    return isOwner
      ? partner
      : { ...partner, reviewNote: null, suspensionReason: null };
  }

  /**
   * P1.3 (Master Roadmap) — owner/staff edit of the public company
   * identity: name, contact info, social links, and one language's
   * description. `locale` selects which `partner_translations` row
   * `description` writes to — required by the validator whenever
   * `description` is present (`updateProfileSchema`'s own `.refine`).
   */
  async updateMyCompanyProfile(principal, partnerId, data) {
    await this.#assertCanManageProfile(principal, partnerId);
    const before = await this.#partnerRepository.findByIdAdmin(partnerId);
    if (!before) throw new NotFoundError('Partner not found.');

    const {
      displayName,
      email,
      phone,
      website,
      description,
      locale,
      socialLinks,
    } = data;

    let languageId;
    if (description !== undefined) {
      ({ localeId: languageId } = await resolveLocaleIds(locale));
    }

    // Together: a reviewer either sees the whole change or none of it.
    await withTransaction(async (connection) => {
      await this.#partnerRepository.updateProfile(
        partnerId,
        {
          displayName: displayName?.trim(),
          email: email?.trim(),
          phone: phone?.trim(),
          website: website?.trim(),
          socialLinks,
        },
        connection,
      );
      if (description !== undefined) {
        await this.#partnerRepository.touch(partnerId, connection);
        await this.#partnerRepository.upsertTranslation(
          { partnerId, languageId, description: description.trim() },
          connection,
        );
      }
    });
    const updated = await this.#partnerRepository.findByIdAdmin(partnerId);

    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'partner.profile_updated',
      targetType: 'partner',
      targetId: partnerId,
      beforeSnapshot: { displayName: before.displayName },
      afterSnapshot: { displayName: updated.displayName },
    });

    return updated;
  }

  /**
   * P1.3 (Master Roadmap) — logo/cover upload. Images only (unlike
   * listings' media, which also accepts video/documents) — a company's
   * visual identity assets, not its catalog content.
   * @param {'logo'|'cover'} kind
   * @param {Buffer} buffer
   * @param {string} mimeType
   */
  async uploadCompanyMedia(principal, partnerId, kind, buffer, mimeType) {
    await this.#assertCanManageProfile(principal, partnerId);
    const partner = await this.#partnerRepository.findByIdAdmin(partnerId);
    if (!partner) throw new NotFoundError('Partner not found.');

    if (classifyMimeType(mimeType) !== 'image') {
      throw new ValidationError(
        'Logo/cover images must be JPEG, PNG, or WebP.',
      );
    }
    if (!isWithinSizeLimit(mimeType, buffer.length)) {
      throw new ValidationError('Image exceeds the maximum allowed size.');
    }

    const extension = mimeType.split('/')[1];
    const key = `partners/${partnerId}/${kind}-${Date.now()}.${extension}`;
    const { url } = await this.#storageProvider.put(key, buffer, {
      contentType: mimeType,
    });

    const media = await this.#partnerRepository.insertMedia({
      partnerId,
      mimeType,
      url,
      fileSizeBytes: buffer.length,
      ownerUserId: principal.userId,
    });

    const updated = await this.#partnerRepository.updateMedia(partnerId, {
      [kind === 'logo' ? 'logoMediaId' : 'coverMediaId']: media.id,
    });

    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'partner.media_updated',
      targetType: 'partner',
      targetId: partnerId,
      afterSnapshot: { kind, mediaId: media.id },
    });

    return updated;
  }

  /**
   * Phase 13 (Notifications): recipient resolution for partner-level
   * notifications (approval status, a new review/favorite on one of
   * their listings) — called only from `notifications/events/
   * notificationListener.js`, never from an HTTP route, so no
   * permission check here (matches `UserService.listUserIdsByRole`'s
   * same reasoning).
   */
  async getOwnerUserId(partnerId) {
    return this.#partnerRepository.findOwnerUserId(partnerId);
  }

  /**
   * For a message about a decision that is about to leave: where the company
   * stands at this moment, and who its owner is. `null` once it is deleted.
   */
  async getDecisionState(partnerId) {
    const [partner, ownerUserId] = await Promise.all([
      this.#partnerRepository.findByIdAdmin(partnerId),
      this.#partnerRepository.findOwnerUserId(partnerId),
    ]);
    if (!partner) return null;
    const {
      verificationStatusCode,
      moderationStatusCode,
      reviewNote,
      suspensionReason,
    } = partner;
    return {
      verificationStatusCode,
      moderationStatusCode,
      reviewNote,
      suspensionReason,
      ownerUserId,
    };
  }

  async listPublicPartners({ cursor, limit, locale } = {}) {
    const { localeId, defaultLocaleId } = await resolveLocaleIds(locale);
    return this.#partnerRepository.listPublic({
      cursor,
      limit,
      localeId,
      defaultLocaleId,
    });
  }

  async getPublicPartnerBySlug(slug) {
    const { defaultLocaleId } = await resolveLocaleIds();
    const partner = await this.#partnerRepository.findPublicBySlug(
      slug,
      defaultLocaleId,
    );
    if (!partner) {
      throw new NotFoundError('Company not found.');
    }
    return partner;
  }

  /**
   * Company Public Profile (Step A1) — all of a company's currently
   * PUBLISHED listings, across all categories. Resolves the partner via
   * the SAME public-visibility gate `getPublicPartnerBySlug` already
   * uses (`findPublicBySlug` — APPROVED, non-deleted) rather than a
   * second copy of that check, so an unknown/unapproved/deleted slug
   * 404s identically whether the caller asked for the profile or its
   * listings. A valid, public company with zero PUBLISHED listings is
   * NOT a 404 — it returns normally with an empty `rows` array, same as
   * `listFavoritedListingIds` does for a customer with none.
   * Step A4 (closure): `locale` resolves the SAME way
   * `SearchService`/`mysqlSearchRepository.resolveLocaleIds` already do
   * (via the shared `languageRepository.js#resolveLocaleIds` this file
   * already imports for an unrelated write path above) — a requested
   * locale's title when authored, the server's default language's title
   * otherwise, never the "any available" scalar-subquery fallback this
   * endpoint used before Step A4 (which ignored the visitor's locale
   * entirely).
   * @param {string} slug
   * @param {{cursor?: string|null, limit?: number, locale?: string}} [paginationOpts]
   */
  async getPublicPartnerListings(slug, { cursor, limit, locale } = {}) {
    const { localeId, defaultLocaleId } = await resolveLocaleIds(locale);
    const partner = await this.#partnerRepository.findPublicBySlug(
      slug,
      defaultLocaleId,
    );
    if (!partner) {
      throw new NotFoundError('Company not found.');
    }
    return this.#partnerRepository.listPublicListingsForPartner(partner.id, {
      cursor,
      limit,
      localeId,
      defaultLocaleId,
    });
  }

  /**
   * Phase 11 Admin Platform: `GET /partners/by-user/:userId` — no owner
   * fallback (`user.view`, checked by the route guard) since this is
   * inherently "look up someone else's memberships."
   */
  async listMembershipsForUserAdmin(userId) {
    return this.#partnerRepository.listMembershipsForUser(userId);
  }

  /**
   * Stage 11.2: `GET /partners/admin` — every partner regardless of
   * status. Either verification or moderation permission grants read
   * access to this list (a MODERATOR who can only suspend still needs
   * to see the full roster to find who to suspend).
   */
  async listPartnersAdmin(principal, filters = {}, paginationOpts = {}) {
    await this.#assertAnyPermission(principal, [
      'partner.verify',
      'partner.moderate',
    ]);
    return this.#partnerRepository.listAdmin({ ...filters, ...paginationOpts });
  }

  /** Stage 11.2: `GET /partners/admin/:id` — same either-permission read gate as the list. */
  async getPartnerAdminDetail(principal, partnerId) {
    await this.#assertAnyPermission(principal, [
      'partner.verify',
      'partner.moderate',
    ]);
    const partner = await this.#partnerRepository.findByIdAdmin(partnerId);
    if (!partner) throw new NotFoundError('Partner not found.');
    return partner;
  }

  /**
   * Stage 11.2: `PATCH /partners/admin/:id/verification-status` —
   * approve/reject a partner's onboarding, or reset to PENDING. Requires
   * `partner.verify` outright — held by ADMIN/SUPER_ADMIN and, since
   * Phase 1.4 (D24 company approval, TD-035), MODERATOR; see
   * `004_roles_and_permissions.js`'s `ROLE_PERMISSIONS`.
   *
   * @param {string} statusCode APPROVED|REJECTED|NEEDS_CHANGES
   * Two decisions about one company happen one after the other (the row is
   * locked), and the decision, its audit record and the check that the
   * company is still as the reviewer saw it are one transaction.
   *
   * @param {{reviewNote?: string, seenUpdatedAt?: string}} [opts] `reviewNote`:
   *   the reason, which the owner reads; required for NEEDS_CHANGES and
   *   REJECTED, ignored for APPROVED.
   */
  async updateVerificationStatus(principal, partnerId, statusCode, opts = {}) {
    if (!VERIFICATION_STATUSES.includes(statusCode)) {
      throw new ValidationError('Invalid verification status.');
    }
    await this.#assertPermission(principal, 'partner.verify');
    const reason = readReason(statusCode, opts.reviewNote);

    const updated = await withTransaction((connection) =>
      this.#decideOnApplication(
        principal,
        partnerId,
        statusCode,
        { reason, seenUpdatedAt: opts.seenUpdatedAt },
        connection,
      ),
    );
    await this.#announceDecision(
      principal,
      APPLICATION_DECISION_EVENTS[statusCode],
      updated,
      reason,
    );
    return updated;
  }

  /** Only after the decision is saved: nobody hears of one that failed. */
  async #announceDecision(principal, eventType, partner, reason) {
    if (!eventType) return;
    await this.#eventBus.publish(
      createDomainEvent({
        eventType,
        actorId: principal.userId,
        resourceType: 'partner',
        resourceId: partner.id,
        payload: {
          partnerId: partner.id,
          partnerName: partner.displayName,
          reviewNote: reason,
          // An approval does not lift a suspension, and must not sound so.
          isSuspended: companyStanding(partner) === COMPANY_STANDINGS.SUSPENDED,
        },
      }),
    );
  }

  async #decideOnApplication(
    principal,
    partnerId,
    statusCode,
    { reason, seenUpdatedAt },
    connection,
  ) {
    const before = await this.#lockPartner(partnerId, connection);
    assertUnchangedSince(before, seenUpdatedAt);

    // See UNREVIEWABLE_STATUSES's own comment — this preserves the
    // pre-existing, tested free transition among PENDING/APPROVED/
    // REJECTED while protecting the two new states.
    if (UNREVIEWABLE_STATUSES.includes(before.verificationStatusCode)) {
      throw new ConflictError(
        `Cannot review an application in ${before.verificationStatusCode} state.`,
        'INVALID_APPLICATION_TRANSITION',
      );
    }
    assertIsNewDecision(before.verificationStatusCode, statusCode);
    if (
      statusCode === 'NEEDS_CHANGES' &&
      before.verificationStatusCode !== 'PENDING'
    ) {
      throw new ConflictError(
        'NEEDS_CHANGES can only be set on a submitted (PENDING) application.',
        'INVALID_APPLICATION_TRANSITION',
      );
    }

    const updated = await this.#partnerRepository.updateVerificationStatus(
      partnerId,
      statusCode,
      {
        // `null` when nothing is left to explain: the note of an earlier
        // decision never survives a new one.
        reviewNote: reason,
        alsoApproveModerationStatus: statusCode === 'APPROVED',
      },
      connection,
    );

    await this.#auditLogger.record(
      {
        actorId: principal.userId,
        action: 'partner.verification_status_changed',
        targetType: 'partner',
        targetId: partnerId,
        beforeSnapshot: {
          verificationStatusCode: before.verificationStatusCode,
        },
        afterSnapshot: {
          verificationStatusCode: statusCode,
          reviewNote: reason,
        },
      },
      connection,
    );

    return updated;
  }

  /** The company as it is now, held until the transaction ends. */
  async #lockPartner(partnerId, connection) {
    const exists = await this.#partnerRepository.lockById(
      partnerId,
      connection,
    );
    if (!exists) throw new NotFoundError('Partner not found.');
    return this.#partnerRepository.findByIdAdmin(partnerId, connection);
  }

  /**
   * Stage 11.2: `PATCH /partners/admin/:id/moderation-status` —
   * suspend (FLAGGED) or restore (APPROVED) an already-verified
   * partner's public visibility. Requires `partner.moderate`.
   *
   * @param {{reviewNote?: string, seenUpdatedAt?: string}} [opts] `reviewNote`:
   *   why, which the owner reads; required to suspend, ignored to restore.
   */
  async updateModerationStatus(
    principal,
    partnerId,
    statusCode,
    { reviewNote, seenUpdatedAt } = {},
  ) {
    if (!MODERATION_STATUSES.includes(statusCode)) {
      throw new ValidationError('Invalid moderation status.');
    }
    await this.#assertPermission(principal, 'partner.moderate');
    const reason = readReason(statusCode, reviewNote);

    const updated = await withTransaction(async (connection) => {
      const before = await this.#lockPartner(partnerId, connection);
      assertUnchangedSince(before, seenUpdatedAt);
      if (before.verificationStatusCode !== 'APPROVED') {
        throw new ConflictError(
          'Only an approved company can be suspended or restored.',
          'COMPANY_NOT_APPROVED',
        );
      }
      assertIsNewDecision(before.moderationStatusCode, statusCode);

      // Recorded first: the reason of a suspension is read from here.
      await this.#auditLogger.record(
        {
          actorId: principal.userId,
          action: 'partner.moderation_status_changed',
          targetType: 'partner',
          targetId: partnerId,
          beforeSnapshot: { moderationStatusCode: before.moderationStatusCode },
          afterSnapshot: {
            moderationStatusCode: statusCode,
            ...(reason && { reviewNote: reason }),
          },
        },
        connection,
      );

      return this.#partnerRepository.updateModerationStatus(
        partnerId,
        statusCode,
        connection,
      );
    });
    await this.#announceDecision(
      principal,
      MODERATION_DECISION_EVENTS[statusCode],
      updated,
      reason,
    );
    return updated;
  }
}

export default PartnerService;
