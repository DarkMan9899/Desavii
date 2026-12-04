/**
 * MySQL repository for a listing's catalog (Phase B5, migration 0058):
 * `listing_catalog_sections`, `listing_catalog_items` and their translation
 * tables. Kept beside — never inside — the restaurant menu repository: the
 * two models are deliberately separate (architecture option C).
 *
 * Translations: the public read resolves each title/description to the
 * requested language, else the platform default, else the first language
 * the partner wrote — and reports which language it served, so the client
 * can mark the text truthfully (`lang`). The management read returns every
 * translation untouched.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';

function parseMarkers(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.length > 0) return JSON.parse(value);
  return [];
}

function toSectionDomain(row) {
  return {
    id: Number(row.id),
    listingId: Number(row.listing_id),
    offeringType: row.offering_type,
    isActive: Boolean(row.is_active),
    sortOrder: row.sort_order,
  };
}

function toItemDomain(row) {
  return {
    id: Number(row.id),
    sectionId: Number(row.section_id),
    listingId: Number(row.listing_id),
    offeringType: row.offering_type,
    priceAmount: row.price_amount === null ? null : String(row.price_amount),
    priceCurrencyId: row.price_currency_id,
    priceCurrencyCode: row.price_currency_code ?? null,
    pricingBasis: row.pricing_basis,
    isPreorderable: Boolean(row.is_preorderable),
    maxQuantityPerBooking: row.max_quantity_per_booking,
    mediaId: row.media_id === null ? null : Number(row.media_id),
    mediaUrl: row.media_url ?? null,
    mediaThumbnailUrl: row.media_thumbnail_url ?? null,
    dietaryMarkers: parseMarkers(row.dietary_markers),
    isActive: Boolean(row.is_active),
    isAvailable: Boolean(row.is_available),
    sortOrder: row.sort_order,
  };
}

/**
 * Requested language -> default language -> first written language.
 * @returns {{languageCode: string, title: string, description?: string|null}|null}
 */
export function pickCatalogTranslation(
  translations,
  languageCode,
  defaultCode,
) {
  if (!translations || translations.length === 0) return null;
  return (
    translations.find((row) => row.languageCode === languageCode) ??
    translations.find((row) => row.languageCode === defaultCode) ??
    translations[0]
  );
}

function groupBy(rows, key) {
  const map = new Map();
  rows.forEach((row) => {
    const id = Number(row[key]);
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(row);
  });
  return map;
}

const ITEM_COLUMNS = `
  lci.id, lci.section_id, lci.listing_id, lcs.offering_type,
  lci.price_amount, lci.price_currency_id, cur.code AS price_currency_code,
  lci.pricing_basis, lci.is_preorderable, lci.max_quantity_per_booking,
  lci.media_id, m.url AS media_url, m.thumbnail_url AS media_thumbnail_url,
  lci.dietary_markers, lci.is_active, lci.is_available, lci.sort_order`;

const ITEM_JOINS = `
  JOIN listing_catalog_sections lcs ON lcs.id = lci.section_id
  LEFT JOIN currencies cur ON cur.id = lci.price_currency_id
  LEFT JOIN media m
    ON m.id = lci.media_id AND m.mediable_type = 'listing'
    AND m.mediable_id = lci.listing_id AND m.deleted_at IS NULL`;

export class MySqlListingCatalogRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  /**
   * The listing's catalog tree with every translation attached.
   * `visibleOnly` keeps active sections and active items only — the one
   * public read; hidden content never leaves the server for the public.
   */
  async listCatalogTree(listingId, { visibleOnly }, connection = this.#pool) {
    const [sectionRows] = await connection.query(
      `SELECT id, listing_id, offering_type, is_active, sort_order
       FROM listing_catalog_sections
       WHERE listing_id = ? ${visibleOnly ? 'AND is_active = 1' : ''}
       ORDER BY sort_order ASC, id ASC`,
      [listingId],
    );
    if (sectionRows.length === 0) return [];
    const sectionIds = sectionRows.map((row) => row.id);

    const [[sectionTranslationRows], [itemRows]] = await Promise.all([
      connection.query(
        `SELECT t.section_id, l.code AS language_code, t.title
         FROM listing_catalog_section_translations t
         JOIN languages l ON l.id = t.language_id
         WHERE t.section_id IN (?)
         ORDER BY t.language_id ASC`,
        [sectionIds],
      ),
      connection.query(
        `SELECT ${ITEM_COLUMNS}
         FROM listing_catalog_items lci ${ITEM_JOINS}
         WHERE lci.section_id IN (?) ${visibleOnly ? 'AND lci.is_active = 1' : ''}
         ORDER BY lci.sort_order ASC, lci.id ASC`,
        [sectionIds],
      ),
    ]);
    const items = itemRows.map(toItemDomain);
    let itemTranslationRows = [];
    if (items.length > 0) {
      [itemTranslationRows] = await connection.query(
        `SELECT t.item_id, l.code AS language_code, t.title, t.description
         FROM listing_catalog_item_translations t
         JOIN languages l ON l.id = t.language_id
         WHERE t.item_id IN (?)
         ORDER BY t.language_id ASC`,
        [items.map((item) => item.id)],
      );
    }
    const sectionTranslations = groupBy(sectionTranslationRows, 'section_id');
    const itemTranslations = groupBy(itemTranslationRows, 'item_id');

    return sectionRows.map(toSectionDomain).map((section) => ({
      ...section,
      translations: (sectionTranslations.get(section.id) ?? []).map((row) => ({
        languageCode: row.language_code,
        title: row.title,
      })),
      items: items
        .filter((item) => item.sectionId === section.id)
        .map((item) => ({
          ...item,
          translations: (itemTranslations.get(item.id) ?? []).map((row) => ({
            languageCode: row.language_code,
            title: row.title,
            description: row.description,
          })),
        })),
    }));
  }

  async findSectionById(sectionId, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT id, listing_id, offering_type, is_active, sort_order
       FROM listing_catalog_sections WHERE id = ? LIMIT 1`,
      [sectionId],
    );
    return rows[0] ? toSectionDomain(rows[0]) : null;
  }

  async findItemById(itemId, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT ${ITEM_COLUMNS} FROM listing_catalog_items lci ${ITEM_JOINS}
       WHERE lci.id = ? LIMIT 1`,
      [itemId],
    );
    return rows[0] ? toItemDomain(rows[0]) : null;
  }

  async createSection(
    { listingId, offeringType, isActive, sortOrder, userId },
    connection = this.#pool,
  ) {
    const [result] = await connection.query(
      `INSERT INTO listing_catalog_sections
         (listing_id, offering_type, is_active, sort_order, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [listingId, offeringType, isActive ? 1 : 0, sortOrder, userId, userId],
    );
    return Number(result.insertId);
  }

  async updateSection(
    sectionId,
    { isActive, userId },
    connection = this.#pool,
  ) {
    await connection.query(
      `UPDATE listing_catalog_sections SET is_active = ?, updated_by = ? WHERE id = ?`,
      [isActive ? 1 : 0, userId, sectionId],
    );
  }

  async countItemsForSection(sectionId, connection = this.#pool) {
    const [[row]] = await connection.query(
      'SELECT COUNT(*) AS total FROM listing_catalog_items WHERE section_id = ?',
      [sectionId],
    );
    return Number(row.total);
  }

  async deleteSection(sectionId, connection = this.#pool) {
    await connection.query(
      'DELETE FROM listing_catalog_section_translations WHERE section_id = ?',
      [sectionId],
    );
    await connection.query(
      'DELETE FROM listing_catalog_sections WHERE id = ?',
      [sectionId],
    );
  }

  async nextSectionSortOrder(listingId, connection = this.#pool) {
    const [[row]] = await connection.query(
      `SELECT COALESCE(MAX(sort_order) + 1, 0) AS next
       FROM listing_catalog_sections WHERE listing_id = ?`,
      [listingId],
    );
    return Number(row.next);
  }

  async nextItemSortOrder(sectionId, connection = this.#pool) {
    const [[row]] = await connection.query(
      `SELECT COALESCE(MAX(sort_order) + 1, 0) AS next
       FROM listing_catalog_items WHERE section_id = ?`,
      [sectionId],
    );
    return Number(row.next);
  }

  async upsertSectionTranslation(
    sectionId,
    languageId,
    title,
    connection = this.#pool,
  ) {
    await connection.query(
      `INSERT INTO listing_catalog_section_translations (section_id, language_id, title)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title)`,
      [sectionId, languageId, title],
    );
  }

  async deleteSectionTranslation(
    sectionId,
    languageId,
    connection = this.#pool,
  ) {
    await connection.query(
      `DELETE FROM listing_catalog_section_translations
       WHERE section_id = ? AND language_id = ?`,
      [sectionId, languageId],
    );
  }

  async countSectionTranslations(sectionId, connection = this.#pool) {
    const [[row]] = await connection.query(
      `SELECT COUNT(*) AS total FROM listing_catalog_section_translations WHERE section_id = ?`,
      [sectionId],
    );
    return Number(row.total);
  }

  async createItem(fields, connection = this.#pool) {
    const [result] = await connection.query(
      `INSERT INTO listing_catalog_items
         (section_id, listing_id, price_amount, price_currency_id, pricing_basis,
          is_preorderable, max_quantity_per_booking, media_id, dietary_markers,
          is_active, is_available, sort_order, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        fields.sectionId,
        fields.listingId,
        fields.priceAmount,
        fields.priceCurrencyId,
        fields.pricingBasis,
        fields.isPreorderable ? 1 : 0,
        fields.maxQuantityPerBooking,
        fields.mediaId,
        fields.dietaryMarkers.length > 0
          ? JSON.stringify(fields.dietaryMarkers)
          : null,
        fields.isActive ? 1 : 0,
        fields.isAvailable ? 1 : 0,
        fields.sortOrder,
        fields.userId,
        fields.userId,
      ],
    );
    return Number(result.insertId);
  }

  async updateItem(itemId, fields, connection = this.#pool) {
    await connection.query(
      `UPDATE listing_catalog_items
       SET price_amount = ?, price_currency_id = ?, pricing_basis = ?,
           is_preorderable = ?, max_quantity_per_booking = ?, media_id = ?,
           dietary_markers = ?, is_active = ?, is_available = ?, updated_by = ?
       WHERE id = ?`,
      [
        fields.priceAmount,
        fields.priceCurrencyId,
        fields.pricingBasis,
        fields.isPreorderable ? 1 : 0,
        fields.maxQuantityPerBooking,
        fields.mediaId,
        fields.dietaryMarkers.length > 0
          ? JSON.stringify(fields.dietaryMarkers)
          : null,
        fields.isActive ? 1 : 0,
        fields.isAvailable ? 1 : 0,
        fields.userId,
        itemId,
      ],
    );
  }

  async deleteItem(itemId, connection = this.#pool) {
    await connection.query(
      'DELETE FROM listing_catalog_item_translations WHERE item_id = ?',
      [itemId],
    );
    await connection.query('DELETE FROM listing_catalog_items WHERE id = ?', [
      itemId,
    ]);
  }

  async upsertItemTranslation(
    itemId,
    languageId,
    { title, description },
    connection = this.#pool,
  ) {
    await connection.query(
      `INSERT INTO listing_catalog_item_translations (item_id, language_id, title, description)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description)`,
      [itemId, languageId, title, description ?? null],
    );
  }

  async deleteItemTranslation(itemId, languageId, connection = this.#pool) {
    await connection.query(
      `DELETE FROM listing_catalog_item_translations WHERE item_id = ? AND language_id = ?`,
      [itemId, languageId],
    );
  }

  async countItemTranslations(itemId, connection = this.#pool) {
    const [[row]] = await connection.query(
      `SELECT COUNT(*) AS total FROM listing_catalog_item_translations WHERE item_id = ?`,
      [itemId],
    );
    return Number(row.total);
  }

  /** Rewrites `sort_order` to the given id order (ids already verified). */
  async reorderSections(orderedIds, connection = this.#pool) {
    for (const [index, id] of orderedIds.entries()) {
      // eslint-disable-next-line no-await-in-loop -- bounded list, inside the caller's transaction.
      await connection.query(
        'UPDATE listing_catalog_sections SET sort_order = ? WHERE id = ?',
        [index, id],
      );
    }
  }

  async reorderItems(orderedIds, connection = this.#pool) {
    for (const [index, id] of orderedIds.entries()) {
      // eslint-disable-next-line no-await-in-loop -- bounded list, inside the caller's transaction.
      await connection.query(
        'UPDATE listing_catalog_items SET sort_order = ? WHERE id = ?',
        [index, id],
      );
    }
  }

  async listSectionIdsForListing(listingId, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT id FROM listing_catalog_sections WHERE listing_id = ?',
      [listingId],
    );
    return rows.map((row) => Number(row.id));
  }

  async listItemIdsForSection(sectionId, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT id FROM listing_catalog_items WHERE section_id = ?',
      [sectionId],
    );
    return rows.map((row) => Number(row.id));
  }

  /**
   * The listing's own orderable items among `itemIds`: visible, available,
   * offered for pre-order, priced, in a visible section of THIS listing.
   * A display-only, hidden, unavailable or foreign item is simply not
   * returned — the caller names every id it did not get back. Read inside
   * the booking transaction; one query plus one translation query.
   */
  async findOrderableItems(listingId, itemIds, connection = this.#pool) {
    if (itemIds.length === 0) return [];
    const [rows] = await connection.query(
      `SELECT ${ITEM_COLUMNS} FROM listing_catalog_items lci ${ITEM_JOINS}
       WHERE lci.listing_id = ? AND lcs.listing_id = ? AND lci.id IN (?)
         AND lci.is_active = 1 AND lci.is_available = 1 AND lcs.is_active = 1
         AND lci.is_preorderable = 1 AND lci.price_amount IS NOT NULL`,
      [listingId, listingId, itemIds],
    );
    if (rows.length === 0) return [];
    const items = rows.map(toItemDomain);
    const [translationRows] = await connection.query(
      `SELECT t.item_id, l.code AS language_code, t.title
       FROM listing_catalog_item_translations t
       JOIN languages l ON l.id = t.language_id
       WHERE t.item_id IN (?) ORDER BY t.language_id ASC`,
      [items.map((item) => item.id)],
    );
    const [sectionTranslationRows] = await connection.query(
      `SELECT t.section_id, l.code AS language_code, t.title
       FROM listing_catalog_section_translations t
       JOIN languages l ON l.id = t.language_id
       WHERE t.section_id IN (?) ORDER BY t.language_id ASC`,
      [[...new Set(items.map((item) => item.sectionId))]],
    );
    const itemTranslations = groupBy(translationRows, 'item_id');
    const sectionTranslations = groupBy(sectionTranslationRows, 'section_id');
    const toTranslation = (row) => ({
      languageCode: row.language_code,
      title: row.title,
    });
    return items.map((item) => ({
      ...item,
      translations: (itemTranslations.get(item.id) ?? []).map(toTranslation),
      sectionTranslations: (sectionTranslations.get(item.sectionId) ?? []).map(
        toTranslation,
      ),
    }));
  }

  /**
   * Phase B5 readiness input: how many visible pre-orderable items exist and
   * how many of them carry a price a pre-order could not use (missing,
   * negative or without a currency).
   */
  async countPreorderablePrices(listingId, connection = this.#pool) {
    const [[row]] = await connection.query(
      `SELECT COUNT(*) AS preorderable,
              COALESCE(SUM(lci.price_amount IS NULL OR lci.price_amount < 0
                           OR cur.id IS NULL), 0) AS invalid
       FROM listing_catalog_items lci
       JOIN listing_catalog_sections lcs ON lcs.id = lci.section_id
       LEFT JOIN currencies cur ON cur.id = lci.price_currency_id
       WHERE lci.listing_id = ? AND lcs.is_active = 1
         AND lci.is_active = 1 AND lci.is_preorderable = 1`,
      [listingId],
    );
    return {
      preorderable: Number(row.preorderable),
      invalid: Number(row.invalid),
    };
  }
}

export default MySqlListingCatalogRepository;
