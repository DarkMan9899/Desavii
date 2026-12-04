-- Phase B5 (docs/MENU_SERVICE_CATALOG_IMPLEMENTATION_PLAN.md): a listing's
-- own catalog of offerings for every category that is not a restaurant —
-- food and beverage menus (a hotel's room-service menu, a guest house's
-- breakfasts, an entertainment venue's drinks), optional services and
-- equipment (an airport transfer, a child seat) and packages.
--
-- Additive only. A restaurant keeps its own menu model (0045) and its
-- pre-order snapshots (0057) untouched; nothing here reads or moves them.
--
-- Sections group items under one offering type, in the partner's order.
-- Titles and descriptions live in translation tables (HY/EN/RU), like
-- every other multilingual listing content. A price is optional: an item
-- without one is display-only and never "free" — an explicit 0.00 is the
-- only free price. Only priced items may be offered for pre-order, which
-- the CHECK constraints enforce beside the service.
CREATE TABLE IF NOT EXISTS listing_catalog_sections (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  listing_id BIGINT UNSIGNED NOT NULL,
  offering_type VARCHAR(20) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  CONSTRAINT chk_listing_catalog_sections_offering_type
    CHECK (offering_type IN ('FOOD_BEVERAGE', 'SERVICE', 'PACKAGE')),
  CONSTRAINT fk_listing_catalog_sections_listing_id FOREIGN KEY (listing_id) REFERENCES listings (id),
  CONSTRAINT fk_listing_catalog_sections_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT fk_listing_catalog_sections_updated_by FOREIGN KEY (updated_by) REFERENCES users (id),
  KEY idx_listing_catalog_sections_listing (listing_id, offering_type, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS listing_catalog_section_translations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  section_id BIGINT UNSIGNED NOT NULL,
  language_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(150) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT uq_listing_catalog_section_translations UNIQUE (section_id, language_id),
  CONSTRAINT fk_listing_catalog_section_translations_section_id FOREIGN KEY (section_id) REFERENCES listing_catalog_sections (id),
  CONSTRAINT fk_listing_catalog_section_translations_language_id FOREIGN KEY (language_id) REFERENCES languages (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- `listing_id` repeats the section's listing so every public read and every
-- booking-time price lookup filters by the owning listing in one indexed
-- predicate (tenant isolation); the service always writes the section's.
CREATE TABLE IF NOT EXISTS listing_catalog_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  section_id BIGINT UNSIGNED NOT NULL,
  listing_id BIGINT UNSIGNED NOT NULL,
  price_amount DECIMAL(12,2) NULL,
  price_currency_id BIGINT UNSIGNED NULL,
  pricing_basis VARCHAR(30) NOT NULL DEFAULT 'PER_ITEM',
  is_preorderable TINYINT(1) NOT NULL DEFAULT 0,
  max_quantity_per_booking SMALLINT UNSIGNED NULL,
  media_id BIGINT UNSIGNED NULL,
  -- The same six venue-declared markers restaurant dishes use (0045);
  -- never an allergen-safety claim.
  dietary_markers JSON NULL,
  -- Hidden from the public when 0; shown as temporarily unavailable when
  -- `is_available` is 0.
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  CONSTRAINT chk_listing_catalog_items_pricing_basis
    CHECK (pricing_basis IN ('PER_ITEM', 'PER_BOOKING', 'PER_PERSON', 'PER_NIGHT', 'PER_PERSON_PER_NIGHT', 'PER_DAY')),
  CONSTRAINT chk_listing_catalog_items_price CHECK (price_amount IS NULL OR price_amount >= 0),
  CONSTRAINT chk_listing_catalog_items_price_currency
    CHECK ((price_amount IS NULL AND price_currency_id IS NULL) OR (price_amount IS NOT NULL AND price_currency_id IS NOT NULL)),
  CONSTRAINT chk_listing_catalog_items_preorder_priced
    CHECK (is_preorderable = 0 OR price_amount IS NOT NULL),
  CONSTRAINT chk_listing_catalog_items_max_quantity
    CHECK (max_quantity_per_booking IS NULL OR max_quantity_per_booking BETWEEN 1 AND 500),
  CONSTRAINT fk_listing_catalog_items_section_id FOREIGN KEY (section_id) REFERENCES listing_catalog_sections (id),
  CONSTRAINT fk_listing_catalog_items_listing_id FOREIGN KEY (listing_id) REFERENCES listings (id),
  CONSTRAINT fk_listing_catalog_items_price_currency_id FOREIGN KEY (price_currency_id) REFERENCES currencies (id),
  CONSTRAINT fk_listing_catalog_items_media_id FOREIGN KEY (media_id) REFERENCES media (id),
  CONSTRAINT fk_listing_catalog_items_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT fk_listing_catalog_items_updated_by FOREIGN KEY (updated_by) REFERENCES users (id),
  KEY idx_listing_catalog_items_section (section_id, sort_order),
  KEY idx_listing_catalog_items_listing (listing_id, is_active, is_preorderable)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS listing_catalog_item_translations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  item_id BIGINT UNSIGNED NOT NULL,
  language_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(150) NOT NULL,
  description TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT uq_listing_catalog_item_translations UNIQUE (item_id, language_id),
  CONSTRAINT fk_listing_catalog_item_translations_item_id FOREIGN KEY (item_id) REFERENCES listing_catalog_items (id),
  CONSTRAINT fk_listing_catalog_item_translations_language_id FOREIGN KEY (language_id) REFERENCES languages (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The optional selections a customer requested with one booking item, as
-- an immutable booking-time snapshot (the 0057 pattern): title, section,
-- pricing basis, the multiplier it resolved to (people, nights or days),
-- unit price and line total exactly as accepted. A later catalog edit,
-- price change or deletion never rewrites it; `catalog_item_id` only links
-- back while the item exists. Settled at the venue and subject to partner
-- confirmation — never part of the booking's charged total.
CREATE TABLE IF NOT EXISTS booking_item_catalog_selections (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_item_id BIGINT UNSIGNED NOT NULL,
  catalog_item_id BIGINT UNSIGNED NULL,
  offering_type_snapshot VARCHAR(20) NOT NULL,
  item_title_snapshot VARCHAR(150) NOT NULL,
  section_title_snapshot VARCHAR(150) NULL,
  language_code_snapshot VARCHAR(10) NOT NULL,
  pricing_basis_snapshot VARCHAR(30) NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  multiplier SMALLINT UNSIGNED NOT NULL,
  unit_price_amount DECIMAL(12,2) NOT NULL,
  line_total_amount DECIMAL(14,2) NOT NULL,
  currency_id BIGINT UNSIGNED NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT fk_booking_item_catalog_selections_booking_item_id
    FOREIGN KEY (booking_item_id) REFERENCES booking_items (id),
  CONSTRAINT fk_booking_item_catalog_selections_catalog_item_id
    FOREIGN KEY (catalog_item_id) REFERENCES listing_catalog_items (id) ON DELETE SET NULL,
  CONSTRAINT fk_booking_item_catalog_selections_currency_id
    FOREIGN KEY (currency_id) REFERENCES currencies (id),
  CONSTRAINT chk_booking_item_catalog_selections_quantity CHECK (quantity > 0),
  CONSTRAINT chk_booking_item_catalog_selections_multiplier CHECK (multiplier > 0),
  CONSTRAINT chk_booking_item_catalog_selections_unit_price CHECK (unit_price_amount >= 0),
  CONSTRAINT chk_booking_item_catalog_selections_line_total CHECK (line_total_amount >= 0),
  KEY idx_booking_item_catalog_selections_item (booking_item_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
