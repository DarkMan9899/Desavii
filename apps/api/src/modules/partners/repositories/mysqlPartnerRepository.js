/**
 * MySQL-backed Partners repository.
 *
 * Phase 5's only Partners-module read was "which partner orgs does this
 * user belong to" (`listMembershipsForUser`). Phase 10 (redesign) adds
 * the module's first PUBLIC reads — a Companies directory and profile
 * page — built entirely on columns `partners` already had from Sprint 5
 * (`description`, `logo_media_id`, `cover_media_id`, `email`, `phone`,
 * `website`, `social_links`) that no UI had ever surfaced. Both new
 * queries scope to `moderation_status_id` = APPROVED, mirroring how
 * `listings`/`ls.code = 'PUBLISHED'` gates public listing visibility —
 * a partner pending/rejected moderation is not discoverable publicly,
 * same as a draft listing isn't. `listing_count` is a correlated
 * subquery counting only that partner's PUBLISHED listings, for the
 * same reason (a partner's draft listings aren't "their public
 * catalog"). Reviews/ratings are deliberately not selected — no Reviews
 * module/table exists anywhere in this schema.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';
import { CARD_PRICE_SELECT } from '../../listings/repositories/listingCardPriceSql.js';
import {
  CARD_METADATA_SELECT,
  toCardMetadataDomain,
} from '../../listings/repositories/listingCardMetadataSql.js';
import { mapMysqlError } from '../../../infrastructure/database/errorMapping.js';
import { containsPattern } from '../../../infrastructure/database/containsPattern.js';
import {
  decodeCursor,
  idKeyset,
  buildPageMeta,
} from '../../../infrastructure/database/pagination.js';
import { scopePubliclyVisibleListing } from '../../listings/repositories/listingVisibilitySql.js';
import { scopeActiveCompany } from './companyStandingSql.js';

/**
 * Company Public Profile (Step A1) — one row of a partner's public
 * catalog, same mapping rules as `mysqlSearchRepository.js`'s own
 * `toSearchResultDomain`: real value or `null`, never guessed.
 */
function toPartnerListingDomain(row) {
  return {
    id: row.id,
    slug: row.slug,
    listingTypeCode: row.listing_type_code,
    createdAt: row.created_at,
    title: row.title,
    cityName: row.city_name,
    coverImageUrl: row.cover_image_url,
    priceAmount: row.price_amount,
    priceCurrencyCode: row.price_currency_code,
    ratingAverage:
      row.rating_average !== null ? Number(row.rating_average) : null,
    reviewCount: Number(row.review_count),
    // The shared card facts (`listingCardMetadataSql.js`).
    ...toCardMetadataDomain(row),
  };
}

function toMembershipDomain(row) {
  return {
    partnerId: row.id,
    slug: row.slug,
    displayName: row.display_name,
    roleCode: row.role_code,
    // P1.2 (Master Roadmap): additive — lets a caller that does want the
    // full picture (listMembershipsForUserAdmin; a future "my
    // applications" list) distinguish a real, approved membership from
    // an in-progress application without a second query.
    verificationStatusCode: row.verification_status_code,
    moderationStatusCode: row.moderation_status_code,
  };
}

function toPartnerSummaryDomain(row) {
  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    description: row.description,
    logoUrl: row.logo_url,
    coverUrl: row.cover_url,
    listingCount: Number(row.listing_count),
    isVerified: row.verification_status_code === 'APPROVED',
    memberSince: row.member_since,
    ratingAverage: row.rating_average ? Number(row.rating_average) : null,
    reviewCount: row.review_count ? Number(row.review_count) : 0,
  };
}

function toPartnerDetailDomain(row) {
  return {
    ...toPartnerSummaryDomain(row),
    email: row.email,
    phone: row.phone,
    website: row.website,
    // mysql2 already deserializes a JSON-column value into a real JS
    // object before it ever reaches this row — `JSON.parse` on top of
    // that throws ("[object Object]" is not valid JSON) the first time
    // this column is ever non-null (P1.3 is the first write path this
    // column ever had; every prior read saw only NULL, so this bug was
    // latent, never actually exercised, until now).
    socialLinks: row.social_links ?? {},
  };
}

/**
 * Phase 11 Admin Platform: unlike the public summary/detail rows above
 * (scoped to APPROVED/non-deleted only), admin rows surface every
 * partner in any status plus both status codes side by side —
 * `verification_status_code` (PENDING/APPROVED/REJECTED, an admin's
 * onboarding decision) and `moderation_status_code` (APPROVED/FLAGGED,
 * an admin's "suspend"/"restore" decision on an already-verified
 * partner — see `partnerService.js`'s `updateModerationStatus` doc
 * comment for why `FLAGGED` is this schema's only "suspended" value).
 */
function toPartnerAdminSummaryDomain(row) {
  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    email: row.email,
    logoUrl: row.logo_url,
    verificationStatusCode: row.verification_status_code,
    moderationStatusCode: row.moderation_status_code,
    listingCount: Number(row.listing_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toPartnerAdminDetailDomain(row) {
  return {
    ...toPartnerAdminSummaryDomain(row),
    legalName: row.legal_name,
    phone: row.phone,
    website: row.website,
    coverUrl: row.cover_url,
    // See `toPartnerDetailDomain`'s identical comment — mysql2 already
    // deserializes this JSON column; parsing it again throws.
    socialLinks: row.social_links ?? {},
    // P1.2 (Master Roadmap): the admin's feedback on a NEEDS_CHANGES (or
    // REJECTED) review decision — see updateVerificationStatus's own doc
    // comment for the full lifecycle.
    reviewNote: row.review_note,
    suspensionReason: row.suspension_reason,
    totalListingCount: Number(row.total_listing_count),
    publishedListingCount: Number(row.published_listing_count),
    ownerEmail: row.owner_email,
    ownerFirstName: row.owner_first_name,
    ownerLastName: row.owner_last_name,
    // P1.3 (Master Roadmap): attached by `findByIdAdmin` in a second
    // query, never selected here — see `findTranslations`'s own comment.
    translations: [],
  };
}

function toTranslationDomain(row) {
  return {
    id: row.id,
    partnerId: row.partner_id,
    languageId: row.language_id,
    languageCode: row.language_code,
    description: row.description,
  };
}

// The one display fallback of a company's description: the reader's
// language, else the site's default one, else any the company wrote. A
// language emptied by its owner counts as not written. Takes two
// parameters: the reader's language id and the default one.
const DISPLAYED_DESCRIPTION = `
  (SELECT pt.description FROM partner_translations pt
   WHERE pt.partner_id = p.id AND pt.description <> ''
   ORDER BY pt.language_id = ? DESC, pt.language_id = ? DESC, pt.language_id ASC
   LIMIT 1) AS description
`;
const PUBLIC_SELECT_COLUMNS = `
  p.id, p.slug, p.display_name, p.email, p.phone, p.website, p.social_links,
  p.created_at AS member_since,
  lm.url AS logo_url, cm.url AS cover_url, vms.code AS verification_status_code,
  (SELECT COUNT(*) FROM listings l
     JOIN listing_statuses ls ON ls.id = l.status_id
     WHERE l.partner_id = p.id AND l.deleted_at IS NULL AND ${scopePubliclyVisibleListing()}
  ) AS listing_count,
  -- Phase 18 (Premium Listing Detail — Host/Partner trust section):
  -- aggregate rating across the partner's own listings' approved
  -- reviews. Mirrors the exact same read-only aggregate pattern
  -- mysqlListingRepository.findById already uses for a single listing's
  -- rating_average/review_count — never a second write path over
  -- \`reviews\`.
  (SELECT AVG(rv.rating) FROM reviews rv
     JOIN moderation_statuses rms ON rms.id = rv.status_id
     JOIN listings rl ON rl.id = rv.listing_id
     WHERE rl.partner_id = p.id AND rms.code = 'APPROVED' AND rv.deleted_at IS NULL
  ) AS rating_average,
  (SELECT COUNT(*) FROM reviews rv
     JOIN moderation_statuses rms ON rms.id = rv.status_id
     JOIN listings rl ON rl.id = rv.listing_id
     WHERE rl.partner_id = p.id AND rms.code = 'APPROVED' AND rv.deleted_at IS NULL
  ) AS review_count
`;
const PUBLIC_FROM_JOINED = `
  FROM partners p
  JOIN moderation_statuses ms ON ms.id = p.moderation_status_id
  JOIN moderation_statuses vms ON vms.id = p.verification_status_id
  LEFT JOIN media lm ON lm.id = p.logo_media_id AND lm.deleted_at IS NULL
  LEFT JOIN media cm ON cm.id = p.cover_media_id AND cm.deleted_at IS NULL
`;

// Admin variants reuse the exact same FROM/JOIN chain as the public
// queries — only the WHERE clause (no APPROVED-only scoping) and the
// selected columns (both status codes, not just verification) differ.
const ADMIN_SELECT_COLUMNS = `
  p.id, p.slug, p.display_name, p.email,
  lm.url AS logo_url, vms.code AS verification_status_code, ms.code AS moderation_status_code,
  p.created_at, p.updated_at,
  (SELECT COUNT(*) FROM listings l WHERE l.partner_id = p.id AND l.deleted_at IS NULL) AS listing_count
`;
const ADMIN_DETAIL_SELECT_COLUMNS = `
  p.id, p.slug, p.legal_name, p.display_name, p.email, p.phone, p.website, p.social_links,
  p.review_note,
  lm.url AS logo_url, cm.url AS cover_url, vms.code AS verification_status_code, ms.code AS moderation_status_code,
  p.created_at, p.updated_at,
  (SELECT COUNT(*) FROM listings l WHERE l.partner_id = p.id AND l.deleted_at IS NULL) AS total_listing_count,
  (SELECT COUNT(*) FROM listings l JOIN listing_statuses ls ON ls.id = l.status_id
     WHERE l.partner_id = p.id AND l.deleted_at IS NULL AND ls.code = 'PUBLISHED'
  ) AS published_listing_count,
  owner.email AS owner_email, owner.first_name AS owner_first_name, owner.last_name AS owner_last_name
`;
const ADMIN_FROM_JOINED = `${PUBLIC_FROM_JOINED}
  LEFT JOIN users owner ON owner.id = p.owner_user_id
`;

// Why a suspended company is suspended, as its owner was told; `null` for
// every other company, and for one suspended before reasons were kept. It is
// read from the record of the decision and not from `review_note`: that one
// is about the application, which a suspended company can be correcting at
// the same time.
const SUSPENSION_REASON = `
  IF(ms.code = 'FLAGGED', (
    SELECT al.after_snapshot->>'$.reviewNote' FROM audit_logs al
    WHERE al.target_type = 'partner' AND al.target_id = p.id
      AND al.action = 'partner.moderation_status_changed'
    ORDER BY al.id DESC
    LIMIT 1
  ), NULL) AS suspension_reason`;

// Being written, waiting for a reviewer, or returned to its owner.
const UNDECIDED_STATUSES = ['DRAFT', 'PENDING', 'NEEDS_CHANGES'];

// Approved now or at some time before: only an approval makes the
// moderation status APPROVED, and only an approved company can be FLAGGED.
const WAS_APPROVED =
  "vms.code = 'APPROVED' OR ms.code IN ('APPROVED', 'FLAGGED')";

export class MySqlPartnerRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  /**
   * Every company the user belongs to, whatever its status. Companies that
   * were approved at least once come first, then by name: the workspace
   * opens the first one, and an application must not take that place from a
   * working company.
   *
   * @param {number} userId
   * @returns {Promise<Array<{partnerId, slug, displayName, roleCode}>>}
   */
  async listMembershipsForUser(userId) {
    const [rows] = await this.#pool.query(
      `SELECT p.id, p.slug, p.display_name, per.code AS role_code, vms.code AS verification_status_code,
              ms.code AS moderation_status_code
       FROM partner_employees pe
       JOIN partners p ON p.id = pe.partner_id
       JOIN partner_employee_roles per ON per.id = pe.role_id
       JOIN moderation_statuses vms ON vms.id = p.verification_status_id
       JOIN moderation_statuses ms ON ms.id = p.moderation_status_id
       WHERE pe.user_id = ? AND pe.deleted_at IS NULL AND p.deleted_at IS NULL
       ORDER BY (${WAS_APPROVED}) DESC, p.display_name ASC`,
      [userId],
    );
    return rows.map(toMembershipDomain);
  }

  /**
   * Public Companies directory — every active company (`scopeActiveCompany`),
   * newest first. Phase 10.
   * @param {{cursor?: string|null, limit?: number, localeId?: number|null, defaultLocaleId?: number|null}} [paginationOpts]
   */
  async listPublic({
    cursor = null,
    limit = 20,
    localeId,
    defaultLocaleId,
  } = {}) {
    const conditions = [scopeActiveCompany('p.id')];
    const params = [];

    const decoded = decodeCursor(cursor);
    if (decoded?.id) {
      conditions.push('p.id < ?');
      params.push(decoded.id);
    }

    const [rows] = await this.#pool.query(
      `SELECT ${PUBLIC_SELECT_COLUMNS}, ${DISPLAYED_DESCRIPTION} ${PUBLIC_FROM_JOINED}
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.id DESC
       LIMIT ?`,
      [localeId, defaultLocaleId, ...params, limit + 1],
    );

    const { rows: pageRows, meta } = buildPageMeta(rows, limit, (row) => ({
      id: row.id,
    }));
    return { rows: pageRows.map(toPartnerSummaryDomain), meta };
  }

  /**
   * Public Company profile — an active company (`scopeActiveCompany`) by slug.
   * Phase 10. Returns `null` for any other slug —
   * the Service maps that to a 404, same as `findBySlug` misses do
   * everywhere else in this codebase (listings, categories).
   *
   * Carries every stored description (`translations`); the website picks
   * the reader's one in the order of `DISPLAYED_DESCRIPTION`. The flat
   * `description` is that fallback without a reader's language.
   * @param {string} slug
   * @param {number|null} defaultLocaleId
   */
  async findPublicBySlug(slug, defaultLocaleId) {
    const [rows] = await this.#pool.query(
      `SELECT ${PUBLIC_SELECT_COLUMNS}, ${DISPLAYED_DESCRIPTION} ${PUBLIC_FROM_JOINED}
       WHERE p.slug = ? AND ${scopeActiveCompany('p.id')}
       LIMIT 1`,
      [defaultLocaleId, defaultLocaleId, slug],
    );
    if (!rows[0]) return null;
    const translations = await this.findTranslations(rows[0].id);
    return { ...toPartnerDetailDomain(rows[0]), translations };
  }

  /**
   * Phase 11 Admin Platform admin list — every non-deleted partner
   * regardless of status, newest first. Keyword matches display name,
   * legal name, email, or slug.
   * @param {{keyword?: string, verificationStatus?: string, moderationStatus?: string, cursor?: string|null, limit?: number}} [opts]
   */
  async listAdmin({
    keyword,
    verificationStatus,
    moderationStatus,
    cursor = null,
    sort,
    limit = 20,
  } = {}) {
    const conditions = ['p.deleted_at IS NULL'];
    const params = [];

    if (keyword) {
      conditions.push(
        '(p.display_name LIKE ? OR p.legal_name LIKE ? OR p.email LIKE ? OR p.slug LIKE ?)',
      );
      const pattern = containsPattern(keyword);
      params.push(pattern, pattern, pattern, pattern);
    }
    if (verificationStatus) {
      conditions.push('vms.code = ?');
      params.push(verificationStatus);
    }
    if (moderationStatus) {
      conditions.push('ms.code = ?');
      params.push(moderationStatus);
    }

    const keyset = idKeyset('p.id', { cursor, sort });
    if (keyset.condition) {
      conditions.push(keyset.condition);
      params.push(...keyset.params);
    }

    const [rows] = await this.#pool.query(
      `SELECT ${ADMIN_SELECT_COLUMNS} ${PUBLIC_FROM_JOINED}
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${keyset.orderBy}
       LIMIT ?`,
      [...params, limit + 1],
    );

    const { rows: pageRows, meta } = buildPageMeta(rows, limit, (row) => ({
      id: row.id,
    }));
    return { rows: pageRows.map(toPartnerAdminSummaryDomain), meta };
  }

  /**
   * Phase 11 Admin Platform admin detail — any non-deleted partner
   * regardless of status, plus listing stats and the owning user's
   * identity (`partners.owner_user_id`, set at creation, distinct from
   * the possibly-multiple `partner_employees` OWNER-role rows). Also the
   * P1.2 owner-facing "my application" read (same shape, gated
   * differently at the Service layer) — accepts an optional `connection`
   * so a caller inside an open transaction (`createApplication`) reads
   * back the row it just inserted on the SAME connection, not a pool
   * connection that can't see it pre-commit.
   * @param {number} id
   * @param {import('mysql2/promise').Pool|import('mysql2/promise').PoolConnection} [connection]
   */
  async findByIdAdmin(id, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT ${ADMIN_DETAIL_SELECT_COLUMNS}, ${SUSPENSION_REASON}
       ${ADMIN_FROM_JOINED}
       WHERE p.id = ? AND p.deleted_at IS NULL
       LIMIT 1`,
      [id],
    );
    if (!rows[0]) return null;
    const translations = await this.findTranslations(id, connection);
    return { ...toPartnerAdminDetailDomain(rows[0]), translations };
  }

  /**
   * Holds the company's row until the transaction ends, so two decisions
   * about it happen one after the other. Read it with `findByIdAdmin` on
   * the same connection afterwards: that read then shows the latest state.
   *
   * @returns {Promise<boolean>} whether the company exists
   */
  async lockById(id, connection) {
    const [rows] = await connection.query(
      'SELECT id FROM partners WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
      [id],
    );
    return rows.length > 0;
  }

  /**
   * P1.3 (Master Roadmap) — every localized description this partner
   * has, one row per language it's been authored in (never all
   * languages padded with empty rows). The site's default language comes
   * first: it is the one shown when the reader's own is not written.
   * @param {number} partnerId
   * @param {import('mysql2/promise').Pool|import('mysql2/promise').PoolConnection} [connection]
   */
  async findTranslations(partnerId, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT pt.id, pt.partner_id, pt.language_id, pt.description, lang.code AS language_code
       FROM partner_translations pt
       JOIN languages lang ON lang.id = pt.language_id
       WHERE pt.partner_id = ?
       ORDER BY lang.is_default DESC, pt.language_id ASC`,
      [partnerId],
    );
    return rows.map(toTranslationDomain);
  }

  /**
   * Upserts one language's description — `ON DUPLICATE KEY UPDATE`
   * against `uq_partner_translations_partner_id_language_id`, mirroring
   * `mysqlListingRepository.js#insertTranslation` exactly.
   * @param {{partnerId: number, languageId: number, description: string|null}} data
   * @param {import('mysql2/promise').Pool|import('mysql2/promise').PoolConnection} [connection]
   */
  async upsertTranslation(
    { partnerId, languageId, description },
    connection = this.#pool,
  ) {
    try {
      await connection.query(
        `INSERT INTO partner_translations (partner_id, language_id, description)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE description = VALUES(description)`,
        [partnerId, languageId, description],
      );
    } catch (err) {
      throw mapMysqlError(err);
    }
  }

  /**
   * P1.2 (Master Roadmap) — self-service partner onboarding.
   * `verification_status_id` starts at DRAFT; `moderation_status_id`
   * starts at PENDING (an unverified partner has no meaningful
   * moderation state yet — it must never start at APPROVED, which would
   * make an unreviewed company page publicly visible). Creates the
   * owning `partner_employees` OWNER row in the SAME transaction so
   * `GET /partners/mine` (already existing, unchanged) picks up the new
   * application immediately with zero special-casing.
   */
  async createApplication(
    { legalName, displayName, slug, email, phone, website, ownerUserId },
    connection,
  ) {
    try {
      const [result] = await connection.query(
        `INSERT INTO partners
          (legal_name, display_name, slug, email, phone, website,
           verification_status_id, moderation_status_id, owner_user_id, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?,
           (SELECT id FROM moderation_statuses WHERE code = 'DRAFT'),
           (SELECT id FROM moderation_statuses WHERE code = 'PENDING'),
           ?, ?, ?)`,
        [
          legalName,
          displayName,
          slug,
          email ?? null,
          phone ?? null,
          website ?? null,
          ownerUserId,
          ownerUserId,
          ownerUserId,
        ],
      );
      const partnerId = result.insertId;
      await connection.query(
        `INSERT INTO partner_employees (partner_id, user_id, role_id, created_by, updated_by)
         VALUES (?, ?, (SELECT id FROM partner_employee_roles WHERE code = 'OWNER'), ?, ?)`,
        [partnerId, ownerUserId, ownerUserId, ownerUserId],
      );
      return this.findByIdAdmin(partnerId, connection);
    } catch (err) {
      throw mapMysqlError(err);
    }
  }

  /**
   * Holds the person's own row until the transaction ends, so their requests
   * to add a company run one after the other. Take it before the first read
   * of the transaction: later reads then see what the previous one stored.
   */
  async lockOwner(userId, connection) {
    await connection.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [
      userId,
    ]);
  }

  /**
   * Whether this owner already has a company of this name whose application
   * nobody has decided on yet. Names are compared as the database compares
   * text: letter case makes no difference.
   * @returns {Promise<boolean>}
   */
  async hasUndecidedApplication(ownerUserId, displayName, connection) {
    const [rows] = await connection.query(
      `SELECT p.id
       FROM partners p
       JOIN moderation_statuses vms ON vms.id = p.verification_status_id
       WHERE p.owner_user_id = ? AND p.deleted_at IS NULL AND p.display_name = ?
         AND vms.code IN (?)
       LIMIT 1`,
      [ownerUserId, displayName, UNDECIDED_STATUSES],
    );
    return rows.length > 0;
  }

  /** @param {string} slug @returns {Promise<boolean>} */
  async slugExists(slug, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT id FROM partners WHERE active_slug = ? LIMIT 1',
      [slug],
    );
    return rows.length > 0;
  }

  /**
   * P1.2 — owner-side edit of an application. The Service enforces that
   * this only runs while the application is the owner's to change; the
   * repository just writes whatever fields are
   * supplied (undefined = leave unchanged, matching every other
   * repository's partial-update convention in this codebase).
   */
  async updateApplication(
    id,
    { legalName, displayName, email, phone, website },
    connection = this.#pool,
  ) {
    const assignments = [];
    const values = [];
    if (legalName !== undefined) {
      assignments.push('legal_name = ?');
      values.push(legalName);
    }
    if (displayName !== undefined) {
      assignments.push('display_name = ?');
      values.push(displayName);
    }
    if (email !== undefined) {
      assignments.push('email = ?');
      values.push(email);
    }
    if (phone !== undefined) {
      assignments.push('phone = ?');
      values.push(phone);
    }
    if (website !== undefined) {
      assignments.push('website = ?');
      values.push(website);
    }
    if (assignments.length === 0) return this.findByIdAdmin(id, connection);
    values.push(id);
    await connection.query(
      `UPDATE partners SET ${assignments.join(', ')} WHERE id = ?`,
      values,
    );
    return this.findByIdAdmin(id, connection);
  }

  /**
   * @param {number} id
   * @param {string} statusCode DRAFT|PENDING|NEEDS_CHANGES|APPROVED|REJECTED
   * @param {{reviewNote?: string|null, alsoApproveModerationStatus?: boolean}} [opts]
   *   `alsoApproveModerationStatus`: P1.2 — a fresh application's
   *   `moderation_status_id` starts at PENDING (never APPROVED — see
   *   `createApplication`'s comment), so the one moment it must become
   *   publicly visible is exactly when an admin approves verification. A
   *   suspension (FLAGGED) is left alone: only Restore lifts it.
   *   Doing both in the SAME UPDATE keeps them atomic — there is no
   *   window where a partner is verification-APPROVED but still
   *   moderation-PENDING (and therefore invisible for no visible reason).
   */
  async updateVerificationStatus(
    id,
    statusCode,
    { reviewNote, alsoApproveModerationStatus = false } = {},
    connection = this.#pool,
  ) {
    const assignments = [
      'verification_status_id = (SELECT id FROM moderation_statuses WHERE code = ?)',
    ];
    const values = [statusCode];
    if (reviewNote !== undefined) {
      assignments.push('review_note = ?');
      values.push(reviewNote);
    }
    if (alsoApproveModerationStatus) {
      assignments.push(
        `moderation_status_id = IF(
           moderation_status_id = (SELECT id FROM moderation_statuses WHERE code = 'FLAGGED'),
           moderation_status_id,
           (SELECT id FROM moderation_statuses WHERE code = 'APPROVED'))`,
      );
    }
    values.push(id);
    await connection.query(
      `UPDATE partners SET ${assignments.join(', ')} WHERE id = ?`,
      values,
    );
    return this.findByIdAdmin(id, connection);
  }

  /**
   * @param {number} id
   * @param {string} statusCode APPROVED|FLAGGED — "restore"/"suspend"
   * (see `partnerService.js`'s doc comment for why this schema has no
   * literal SUSPENDED value).
   */
  async updateModerationStatus(id, statusCode, connection = this.#pool) {
    await connection.query(
      `UPDATE partners
       SET moderation_status_id = (SELECT id FROM moderation_statuses WHERE code = ?)
       WHERE id = ?`,
      [statusCode, id],
    );
    return this.findByIdAdmin(id, connection);
  }

  /**
   * P1.3 (Master Roadmap) — owner/staff edit of a partner's public
   * company identity, before its approval too. Unlike `updateApplication` (which the
   * Service restricts to applications their owner may change), this has no
   * status restriction of its own — `partnerService.js#assertCanManage
   * Profile` is what gates who may call it, not this method. Adds
   * `socialLinks` (JSON-stringified) support, which `updateApplication`
   * never needed (the onboarding form has no social-links field).
   */
  async updateProfile(
    id,
    { displayName, email, phone, website, socialLinks },
    connection = this.#pool,
  ) {
    const assignments = [];
    const values = [];
    if (displayName !== undefined) {
      assignments.push('display_name = ?');
      values.push(displayName);
    }
    if (email !== undefined) {
      assignments.push('email = ?');
      values.push(email);
    }
    if (phone !== undefined) {
      assignments.push('phone = ?');
      values.push(phone);
    }
    if (website !== undefined) {
      assignments.push('website = ?');
      values.push(website);
    }
    if (socialLinks !== undefined) {
      assignments.push('social_links = ?');
      values.push(JSON.stringify(socialLinks));
    }
    if (assignments.length === 0) return this.findByIdAdmin(id, connection);
    values.push(id);
    await connection.query(
      `UPDATE partners SET ${assignments.join(', ')} WHERE id = ?`,
      values,
    );
    return this.findByIdAdmin(id, connection);
  }

  /**
   * Marks the company as changed when only its translations were: a
   * reviewer's decision is refused if the company changed after they read
   * it, and that is told by `partners.updated_at`.
   */
  async touch(id, connection = this.#pool) {
    await connection.query(
      'UPDATE partners SET updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?',
      [id],
    );
  }

  /**
   * P1.3 — points `logo_media_id`/`cover_media_id` at a freshly uploaded
   * `media` row. Only the one kind being replaced is touched (partial
   * update, same `undefined` = leave unchanged convention as every other
   * write in this repository).
   * @param {{logoMediaId?: number, coverMediaId?: number}} fields
   */
  async updateMedia(
    id,
    { logoMediaId, coverMediaId },
    connection = this.#pool,
  ) {
    const assignments = [];
    const values = [];
    if (logoMediaId !== undefined) {
      assignments.push('logo_media_id = ?');
      values.push(logoMediaId);
    }
    if (coverMediaId !== undefined) {
      assignments.push('cover_media_id = ?');
      values.push(coverMediaId);
    }
    if (assignments.length === 0) return this.findByIdAdmin(id, connection);
    values.push(id);
    await connection.query(
      `UPDATE partners SET ${assignments.join(', ')} WHERE id = ?`,
      values,
    );
    return this.findByIdAdmin(id, connection);
  }

  /**
   * P1.3 — inserts the `media` row a logo/cover upload points to.
   * `mediable_type = 'partner'` for provenance even though no query
   * currently joins back by it (`partners.logo_media_id`/`cover_media_id`
   * are direct soft references, same as `mysqlListingRepository.js#
   * attachMedia`'s `mediable_type = 'listing'` precedent).
   * `moderation_status_id` starts APPROVED, not PENDING — a partner's own
   * logo/cover is their direct upload of their own identity, not
   * user-generated content awaiting review (unlike a listing photo).
   */
  async insertMedia(
    { partnerId, mimeType, url, fileSizeBytes, ownerUserId },
    connection = this.#pool,
  ) {
    try {
      const [result] = await connection.query(
        `INSERT INTO media
          (mediable_type, mediable_id, media_type_id, url, upload_status_id, moderation_status_id, mime_type, file_size_bytes, owner_user_id, created_by, updated_by)
         VALUES ('partner', ?,
           (SELECT id FROM media_types WHERE code = 'IMAGE'),
           ?,
           (SELECT id FROM media_upload_statuses WHERE code = 'COMPLETED'),
           (SELECT id FROM moderation_statuses WHERE code = 'APPROVED'),
           ?, ?, ?, ?, ?)`,
        [
          partnerId,
          url,
          mimeType,
          fileSizeBytes,
          ownerUserId,
          ownerUserId,
          ownerUserId,
        ],
      );
      const [[media]] = await connection.query(
        'SELECT id, url FROM media WHERE id = ?',
        [result.insertId],
      );
      return media;
    } catch (err) {
      throw mapMysqlError(err);
    }
  }

  /**
   * Phase 13 (Notifications): the reverse of `listMembershipsForUser` —
   * given a partner id, who should receive a partner-level notification
   * (approval status change, a new review/favorite on one of their
   * listings). Returns the earliest-added OWNER; a partner org can have
   * multiple OWNER rows, but exactly one recipient keeps notification
   * fan-out simple (no distribution list feature exists — that would be
   * a future Messaging-module concern).
   */
  async findOwnerUserId(partnerId) {
    const [rows] = await this.#pool.query(
      `SELECT pe.user_id
       FROM partner_employees pe
       JOIN partner_employee_roles per ON per.id = pe.role_id
       WHERE pe.partner_id = ? AND pe.deleted_at IS NULL AND per.code = 'OWNER'
       ORDER BY pe.created_at ASC
       LIMIT 1`,
      [partnerId],
    );
    return rows[0]?.user_id ?? null;
  }

  /**
   * Company Public Profile (Step A1) — every currently-PUBLISHED,
   * non-deleted listing owned by this partner, across all 9 categories,
   * paginated newest-first. Deliberately does NOT re-check the partner's
   * own moderation status here (the Service layer already resolved the
   * partner via `findPublicBySlug`, which is the single source of truth
   * for "is this company publicly visible" — duplicating that gate on
   * every listing row would be redundant, not safer).
   *
   * `CARD_METADATA_SELECT` is the shared card-facts fragment
   * (`listings/repositories/listingCardMetadataSql.js`), the same one
   * Search and Favorites use, so a company's cards show the same facts as
   * everywhere else. Every fact is NULL whenever it was never authored —
   * never a guessed/fabricated default.
   *
   * Price intentionally uses the simpler listing-level
   * `listing_pricing` fallback (like `mysqlFavoriteRepository.js`'s own
   * listing price column), not `mysqlSearchRepository.js`'s fuller
   * "MIN across bookable units" resolution — this is a company's own
   * catalog list, not the primary Search results page, matching the
   * exact precedent Favorites already established for the same
   * "real price, simpler source" tradeoff.
   *
   * Lifecycle note: Step B4 extended the `conditions` array below with
   * `scopePubliclyVisibleListing()` — an expired/frozen listing is
   * excluded from a company's public catalog exactly like a DRAFT one
   * already was, without changing this method's shape.
   *
   * Step A4 (closure): title resolution now mirrors
   * `mysqlSearchRepository.js`'s own `COALESCE(lt.title, lt2.title, '')`
   * pattern exactly — `lt` scoped to the caller's resolved `localeId`,
   * `lt2` scoped to `defaultLocaleId` as the fallback — replacing the
   * Step A2 fix's "any available" correlated subquery, which fixed the
   * duplicate-row fan-out bug but never actually respected the visitor's
   * locale (it always rendered whichever language happened to sort
   * first). Both joins stay explicitly `language_id = ?`-scoped, never
   * unscoped, so the original fan-out bug can't reappear either.
   * @param {number} partnerId
   * @param {{cursor?: string|null, limit?: number, localeId?: number|null, defaultLocaleId?: number|null}} [paginationOpts]
   */
  async listPublicListingsForPartner(
    partnerId,
    { cursor = null, limit = 20, localeId = null, defaultLocaleId = null } = {},
  ) {
    const conditions = [
      'l.partner_id = ?',
      'l.deleted_at IS NULL',
      scopePubliclyVisibleListing(),
    ];
    const params = [partnerId];

    const decoded = decodeCursor(cursor);
    if (
      decoded &&
      decoded.createdAt !== undefined &&
      decoded.id !== undefined
    ) {
      conditions.push('(l.created_at, l.id) < (?, ?)');
      // Step A4 (closure) — real bug found while re-verifying pagination:
      // `decoded.createdAt` is a plain string (`encodeCursor`'s
      // `JSON.stringify` of the Date mysql2 handed back for the previous
      // page's last row, e.g. `"2026-09-13T09:38:01.148Z"`). Binding that
      // STRING directly as a query param made MySQL parse it as a naive
      // literal, silently dropping both the timezone and the
      // milliseconds (`CAST('...T09:38:01.148Z' AS DATETIME)` →
      // `2026-09-13 09:38:01`) — four hours off from the real, naive
      // `created_at` value on a server not running in UTC (this one runs
      // in Asia/Yerevan, UTC+4), which made the `<` comparison exclude
      // every remaining row: `has_more: true` on page 1, then an empty
      // page 2 forever after. Re-wrapping it in `new Date(...)` lets
      // mysql2 serialize it back through the exact same local-time path
      // it used to read the column in the first place, round-tripping to
      // the identical naive value instead of a re-parsed, shifted one.
      params.push(new Date(decoded.createdAt), decoded.id);
    }

    const [rows] = await this.#pool.query(
      `SELECT
         l.id, l.slug, ltype.code AS listing_type_code, l.created_at,
         COALESCE(lt.title, lt2.title, '') AS title,
         c.name AS city_name,
         m.url AS cover_image_url,
         ${CARD_PRICE_SELECT},
         (SELECT AVG(rv.rating) FROM reviews rv
            JOIN moderation_statuses rms ON rms.id = rv.status_id
            WHERE rv.listing_id = l.id AND rms.code = 'APPROVED' AND rv.deleted_at IS NULL
         ) AS rating_average,
         (SELECT COUNT(*) FROM reviews rv
            JOIN moderation_statuses rms ON rms.id = rv.status_id
            WHERE rv.listing_id = l.id AND rms.code = 'APPROVED' AND rv.deleted_at IS NULL
         ) AS review_count,
         ${CARD_METADATA_SELECT}
       FROM listings l
       JOIN listing_types ltype ON ltype.id = l.listing_type_id
       JOIN listing_statuses ls ON ls.id = l.status_id
       LEFT JOIN listing_locations loc ON loc.listing_id = l.id
       LEFT JOIN cities c ON c.id = loc.city_id
       LEFT JOIN listing_translations lt ON lt.listing_id = l.id AND lt.language_id = ?
       LEFT JOIN listing_translations lt2 ON lt2.listing_id = l.id AND lt2.language_id = ?
       LEFT JOIN media m ON m.mediable_type = 'listing' AND m.mediable_id = l.id AND m.is_cover = 1 AND m.deleted_at IS NULL
       LEFT JOIN listing_pricing lp ON lp.listing_id = l.id
       LEFT JOIN currencies cur ON cur.id = lp.currency_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT ?`,
      [localeId, defaultLocaleId, ...params, limit + 1],
    );

    const { rows: pageRows, meta } = buildPageMeta(rows, limit, (row) => ({
      createdAt: row.created_at,
      id: row.id,
    }));
    return { rows: pageRows.map(toPartnerListingDomain), meta };
  }
}

export default MySqlPartnerRepository;
