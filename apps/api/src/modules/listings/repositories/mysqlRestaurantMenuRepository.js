/**
 * MySQL implementation of the Restaurant Menu repository (Pass 3
 * remediation — Restaurant vertical). Owns `restaurant_menus`,
 * `restaurant_menu_sections`, `restaurant_menu_items` (migration 0045).
 *
 * Kept as its own file rather than added to `mysqlListingRepository.js`
 * (already 1200+ lines) — a genuine 3-level parent/child/grandchild CRUD
 * surface with its own concerns (per-row create/update/delete/reorder,
 * not `listing_highlights`' full-replace-per-language shape) is a
 * separate enough responsibility to warrant its own Repository, the same
 * way `mysqlListingMetadataRepository.js` already sits beside the main
 * listing repository rather than inside it.
 */

import { getMysqlPool } from '../../../infrastructure/database/mysqlPool.js';

function toMenuDomain(row) {
  return {
    id: row.id,
    listingId: row.listing_id,
    languageId: row.language_id,
    languageCode: row.language_code,
    name: row.name,
    description: row.description,
    isActive: Boolean(row.is_active),
    acceptsPreorders: Boolean(row.accepts_preorders),
    sortOrder: row.sort_order,
  };
}

function toSectionDomain(row) {
  return {
    id: row.id,
    menuId: row.menu_id,
    title: row.title,
    sortOrder: row.sort_order,
  };
}

function toItemDomain(row) {
  return {
    id: row.id,
    sectionId: row.section_id,
    title: row.title,
    description: row.description,
    priceAmount: row.price_amount === null ? null : Number(row.price_amount),
    priceCurrencyId: row.price_currency_id,
    priceCurrencyCode: row.price_currency_code,
    mediaId: row.media_id,
    mediaUrl: row.media_url ?? null,
    mediaThumbnailUrl: row.media_thumbnail_url ?? null,
    dietaryMarkers: row.dietary_markers ?? [],
    isActive: Boolean(row.is_active),
    sortOrder: row.sort_order,
  };
}

// Phase B5: a dish photo is only ever one of the restaurant listing's own,
// non-deleted media — joined through the menu, so a stale or foreign
// `media_id` can never surface another listing's image.
const ITEM_SELECT = `
  SELECT rmi.id, rmi.section_id, rmi.title, rmi.description,
         rmi.price_amount, rmi.price_currency_id, cur.code AS price_currency_code,
         rmi.media_id, m.url AS media_url, m.thumbnail_url AS media_thumbnail_url,
         rmi.dietary_markers, rmi.is_active, rmi.sort_order
  FROM restaurant_menu_items rmi
  JOIN currencies cur ON cur.id = rmi.price_currency_id
  JOIN restaurant_menu_sections rms ON rms.id = rmi.section_id
  JOIN restaurant_menus rm ON rm.id = rms.menu_id
  LEFT JOIN media m
    ON m.id = rmi.media_id AND m.mediable_type = 'listing'
    AND m.mediable_id = rm.listing_id AND m.deleted_at IS NULL`;

export class MySqlRestaurantMenuRepository {
  #pool;

  constructor(pool = getMysqlPool()) {
    this.#pool = pool;
  }

  /**
   * Full menu tree (menus -> sections -> items) for a listing, one language.
   * Phase B5: `visibleOnly` (the public read) returns active menus and
   * active dishes only — a dish the partner hid never leaves the server for
   * the public. The management read passes `false` and sees everything.
   */
  async listMenuTreeForListing(
    listingId,
    languageId,
    { visibleOnly = false } = {},
    connection = this.#pool,
  ) {
    const [menuRows] = await connection.query(
      `SELECT rm.id, rm.listing_id, rm.language_id, lang.code AS language_code,
              rm.name, rm.description, rm.is_active, rm.accepts_preorders,
              rm.sort_order
       FROM restaurant_menus rm
       JOIN languages lang ON lang.id = rm.language_id
       WHERE rm.listing_id = ? AND rm.language_id = ?
         ${visibleOnly ? 'AND rm.is_active = 1' : ''}
       ORDER BY rm.sort_order ASC, rm.id ASC`,
      [listingId, languageId],
    );
    const menus = menuRows.map(toMenuDomain);
    if (menus.length === 0) return [];

    const menuIds = menus.map((menu) => menu.id);
    const [sectionRows] = await connection.query(
      `SELECT id, menu_id, title, sort_order FROM restaurant_menu_sections
       WHERE menu_id IN (?) ORDER BY sort_order ASC, id ASC`,
      [menuIds],
    );
    const sections = sectionRows.map(toSectionDomain);
    const sectionIds = sections.map((section) => section.id);

    let items = [];
    if (sectionIds.length > 0) {
      const [itemRows] = await connection.query(
        `${ITEM_SELECT}
         WHERE rmi.section_id IN (?) ${visibleOnly ? 'AND rmi.is_active = 1' : ''}
         ORDER BY rmi.sort_order ASC, rmi.id ASC`,
        [sectionIds],
      );
      items = itemRows.map(toItemDomain);
    }

    const tree = menus.map((menu) => ({
      ...menu,
      sections: sections
        .filter((section) => section.menuId === menu.id)
        .map((section) => ({
          ...section,
          items: items.filter((item) => item.sectionId === section.id),
        })),
    }));
    if (!visibleOnly) return tree;
    // The public never sees an empty section or an empty menu.
    return tree
      .map((menu) => ({
        ...menu,
        sections: menu.sections.filter((section) => section.items.length > 0),
      }))
      .filter((menu) => menu.sections.length > 0);
  }

  async listSectionIdsForMenu(menuId, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT id FROM restaurant_menu_sections WHERE menu_id = ?',
      [menuId],
    );
    return rows.map((row) => Number(row.id));
  }

  async listItemIdsForSection(sectionId, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT id FROM restaurant_menu_items WHERE section_id = ?',
      [sectionId],
    );
    return rows.map((row) => Number(row.id));
  }

  /** Phase B5: rewrites `sort_order` to the given order (ids already verified). */
  async reorderSections(orderedIds, connection = this.#pool) {
    for (const [index, id] of orderedIds.entries()) {
      // eslint-disable-next-line no-await-in-loop -- bounded list, inside the caller's transaction.
      await connection.query(
        'UPDATE restaurant_menu_sections SET sort_order = ? WHERE id = ?',
        [index, id],
      );
    }
  }

  async reorderItems(orderedIds, connection = this.#pool) {
    for (const [index, id] of orderedIds.entries()) {
      // eslint-disable-next-line no-await-in-loop -- bounded list, inside the caller's transaction.
      await connection.query(
        'UPDATE restaurant_menu_items SET sort_order = ? WHERE id = ?',
        [index, id],
      );
    }
  }

  /**
   * The restaurant's own orderable dishes among `itemIds`: an active item
   * in an active menu of THIS listing that accepts pre-orders. A dish of
   * another restaurant, an inactive dish or menu, a display-only menu's
   * dish, or a deleted one simply isn't returned — the caller reports every
   * requested id it didn't get back. One query, read inside the booking
   * transaction.
   */
  async findOrderableItems(listingId, itemIds, connection = this.#pool) {
    if (itemIds.length === 0) return [];
    const [rows] = await connection.query(
      `SELECT rmi.id, rmi.title, rms.title AS section_title,
              lang.code AS language_code, rmi.price_amount,
              cur.code AS price_currency_code
       FROM restaurant_menu_items rmi
       JOIN restaurant_menu_sections rms ON rms.id = rmi.section_id
       JOIN restaurant_menus rm ON rm.id = rms.menu_id
       JOIN languages lang ON lang.id = rm.language_id
       JOIN currencies cur ON cur.id = rmi.price_currency_id
       WHERE rm.listing_id = ? AND rm.is_active = 1 AND rm.accepts_preorders = 1
         AND rmi.is_active = 1 AND rmi.id IN (?)`,
      [listingId, itemIds],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      title: row.title,
      sectionTitle: row.section_title,
      languageCode: row.language_code,
      priceAmount: String(row.price_amount),
      currencyCode: row.price_currency_code,
    }));
  }

  /**
   * Phase A1 — a restaurant's pre-orderable dishes (active dishes of its
   * active, pre-order-accepting menus, the same set `findOrderableItems`
   * serves) and how many
   * carry a price a pre-order could not charge: negative, or with no
   * currency. Publication readiness reads only these two counts.
   */
  async countOrderableItemPrices(listingId, connection = this.#pool) {
    const [[row]] = await connection.query(
      `SELECT COUNT(*) AS orderable,
              COALESCE(SUM(rmi.price_amount IS NULL OR rmi.price_amount < 0
                           OR cur.id IS NULL), 0) AS invalid
       FROM restaurant_menu_items rmi
       JOIN restaurant_menu_sections rms ON rms.id = rmi.section_id
       JOIN restaurant_menus rm ON rm.id = rms.menu_id
       LEFT JOIN currencies cur ON cur.id = rmi.price_currency_id
       WHERE rm.listing_id = ? AND rm.is_active = 1 AND rm.accepts_preorders = 1
         AND rmi.is_active = 1`,
      [listingId],
    );
    return { orderable: Number(row.orderable), invalid: Number(row.invalid) };
  }

  async findMenuById(menuId, connection = this.#pool) {
    const [rows] = await connection.query(
      `SELECT rm.id, rm.listing_id, rm.language_id, lang.code AS language_code,
              rm.name, rm.description, rm.is_active, rm.accepts_preorders,
              rm.sort_order
       FROM restaurant_menus rm
       JOIN languages lang ON lang.id = rm.language_id
       WHERE rm.id = ? LIMIT 1`,
      [menuId],
    );
    return rows[0] ? toMenuDomain(rows[0]) : null;
  }

  async createMenu(
    {
      listingId,
      languageId,
      name,
      description,
      acceptsPreorders,
      sortOrder,
      userId,
    },
    connection = this.#pool,
  ) {
    const [result] = await connection.query(
      `INSERT INTO restaurant_menus
         (listing_id, language_id, name, description, accepts_preorders,
          sort_order, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        listingId,
        languageId,
        name,
        description ?? null,
        acceptsPreorders ? 1 : 0,
        sortOrder,
        userId,
        userId,
      ],
    );
    return this.findMenuById(result.insertId, connection);
  }

  async updateMenu(
    menuId,
    { name, description, isActive, acceptsPreorders, sortOrder, userId },
    connection = this.#pool,
  ) {
    await connection.query(
      `UPDATE restaurant_menus
       SET name = ?, description = ?, is_active = ?, accepts_preorders = ?,
           sort_order = ?, updated_by = ?
       WHERE id = ?`,
      [
        name,
        description ?? null,
        isActive ? 1 : 0,
        acceptsPreorders ? 1 : 0,
        sortOrder,
        userId,
        menuId,
      ],
    );
    return this.findMenuById(menuId, connection);
  }

  async deleteMenu(menuId, connection = this.#pool) {
    await connection.query('DELETE FROM restaurant_menus WHERE id = ?', [
      menuId,
    ]);
  }

  async countSectionsForMenu(menuId, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT COUNT(*) AS count FROM restaurant_menu_sections WHERE menu_id = ?',
      [menuId],
    );
    return Number(rows[0].count);
  }

  async findSectionById(sectionId, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT id, menu_id, title, sort_order FROM restaurant_menu_sections WHERE id = ? LIMIT 1',
      [sectionId],
    );
    return rows[0] ? toSectionDomain(rows[0]) : null;
  }

  async createSection(
    { menuId, title, sortOrder, userId },
    connection = this.#pool,
  ) {
    const [result] = await connection.query(
      `INSERT INTO restaurant_menu_sections (menu_id, title, sort_order, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?)`,
      [menuId, title, sortOrder, userId, userId],
    );
    return this.findSectionById(result.insertId, connection);
  }

  async updateSection(
    sectionId,
    { title, sortOrder, userId },
    connection = this.#pool,
  ) {
    await connection.query(
      'UPDATE restaurant_menu_sections SET title = ?, sort_order = ?, updated_by = ? WHERE id = ?',
      [title, sortOrder, userId, sectionId],
    );
    return this.findSectionById(sectionId, connection);
  }

  async deleteSection(sectionId, connection = this.#pool) {
    await connection.query(
      'DELETE FROM restaurant_menu_sections WHERE id = ?',
      [sectionId],
    );
  }

  async countItemsForSection(sectionId, connection = this.#pool) {
    const [rows] = await connection.query(
      'SELECT COUNT(*) AS count FROM restaurant_menu_items WHERE section_id = ?',
      [sectionId],
    );
    return Number(rows[0].count);
  }

  async findItemById(itemId, connection = this.#pool) {
    const [rows] = await connection.query(
      `${ITEM_SELECT} WHERE rmi.id = ? LIMIT 1`,
      [itemId],
    );
    return rows[0] ? toItemDomain(rows[0]) : null;
  }

  async createItem(
    {
      sectionId,
      title,
      description,
      priceAmount,
      priceCurrencyId,
      mediaId,
      dietaryMarkers,
      sortOrder,
      userId,
    },
    connection = this.#pool,
  ) {
    const [result] = await connection.query(
      `INSERT INTO restaurant_menu_items
         (section_id, title, description, price_amount, price_currency_id, media_id, dietary_markers, sort_order, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sectionId,
        title,
        description ?? null,
        priceAmount,
        priceCurrencyId,
        mediaId ?? null,
        dietaryMarkers ? JSON.stringify(dietaryMarkers) : null,
        sortOrder,
        userId,
        userId,
      ],
    );
    return this.findItemById(result.insertId, connection);
  }

  async updateItem(
    itemId,
    {
      title,
      description,
      priceAmount,
      priceCurrencyId,
      mediaId,
      dietaryMarkers,
      isActive,
      sortOrder,
      userId,
    },
    connection = this.#pool,
  ) {
    await connection.query(
      `UPDATE restaurant_menu_items
       SET title = ?, description = ?, price_amount = ?, price_currency_id = ?,
           media_id = ?, dietary_markers = ?, is_active = ?, sort_order = ?, updated_by = ?
       WHERE id = ?`,
      [
        title,
        description ?? null,
        priceAmount,
        priceCurrencyId,
        mediaId ?? null,
        dietaryMarkers ? JSON.stringify(dietaryMarkers) : null,
        isActive ? 1 : 0,
        sortOrder,
        userId,
        itemId,
      ],
    );
    return this.findItemById(itemId, connection);
  }

  async deleteItem(itemId, connection = this.#pool) {
    await connection.query('DELETE FROM restaurant_menu_items WHERE id = ?', [
      itemId,
    ]);
  }
}

export default MySqlRestaurantMenuRepository;
