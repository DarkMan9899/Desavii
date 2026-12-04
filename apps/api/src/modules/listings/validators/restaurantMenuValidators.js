/**
 * Restaurant Menu module Zod validators (Pass 3 remediation) — structural
 * validation only, same split as `listingValidators.js`: business-rule
 * checks (ownership, RESTAURANT-only, unknown currency) live in
 * `RestaurantMenuService`.
 */

import { z } from 'zod';
import { decimalMoneyAmountSchema } from '../../../validation/decimalMoneyAmount.js';
import { INT_UNSIGNED_MAX } from '../../../validation/sqlIntegerBounds.js';

// Every `sort_order` column in the menu tables is `INT UNSIGNED` (0045).
const sortOrderSchema = z.coerce.number().int().min(0).max(INT_UNSIGNED_MAX);

const listingIdParams = z.object({ id: z.coerce.number().int().positive() });
const menuIdParams = z.object({
  menuId: z.coerce.number().int().positive(),
});
const sectionIdParams = z.object({
  sectionId: z.coerce.number().int().positive(),
});
const itemIdParams = z.object({
  itemId: z.coerce.number().int().positive(),
});
const emptyBody = z.object({}).optional();

export const listMenusSchema = z.object({
  params: listingIdParams,
  query: z.object({ locale: z.enum(['en', 'hy', 'ru']).optional() }),
  body: emptyBody,
});

export const createMenuSchema = z.object({
  params: listingIdParams,
  query: z.object({}).optional(),
  body: z.object({
    languageCode: z.enum(['en', 'hy', 'ru']).optional(),
    name: z.string().trim().min(1).max(150),
    description: z.string().trim().max(2000).optional(),
    acceptsPreorders: z.boolean().optional(),
    sortOrder: sortOrderSchema.optional(),
  }),
});

export const updateMenuSchema = z.object({
  params: menuIdParams,
  query: z.object({}).optional(),
  body: z.object({
    name: z.string().trim().min(1).max(150).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    isActive: z.boolean().optional(),
    acceptsPreorders: z.boolean().optional(),
    sortOrder: sortOrderSchema.optional(),
  }),
});

export const menuIdOnlySchema = z.object({
  params: menuIdParams,
  query: z.object({}).optional(),
  body: emptyBody,
});

export const createSectionSchema = z.object({
  params: menuIdParams,
  query: z.object({}).optional(),
  body: z.object({
    title: z.string().trim().min(1).max(150),
    sortOrder: sortOrderSchema.optional(),
  }),
});

export const updateSectionSchema = z.object({
  params: sectionIdParams,
  query: z.object({}).optional(),
  body: z.object({
    title: z.string().trim().min(1).max(150).optional(),
    sortOrder: sortOrderSchema.optional(),
  }),
});

export const sectionIdOnlySchema = z.object({
  params: sectionIdParams,
  query: z.object({}).optional(),
  body: emptyBody,
});

/**
 * The six venue-declared food markers (Phase B5, owner decision D5: shown
 * as information the venue declares — never verified, never an allergen
 * safety guarantee). Shared with the listing catalog's food items.
 */
export const DIETARY_MARKER_CODES = Object.freeze([
  'vegetarian',
  'vegan',
  'gluten-free',
  'dairy-free',
  'spicy',
  'nuts',
]);

const DIETARY_MARKERS = z
  .array(z.enum(DIETARY_MARKER_CODES))
  .max(10)
  .optional();

const MAX_REORDER_IDS = 500;
const orderedIdsBody = z.object({
  orderedIds: z
    .array(z.coerce.number().int().positive())
    .min(1)
    .max(MAX_REORDER_IDS),
});

/** Phase B5: a menu's sections in a new order (every section, once). */
export const reorderSectionsSchema = z.object({
  params: menuIdParams,
  query: z.object({}).optional(),
  body: orderedIdsBody,
});

/** Phase B5: a section's dishes in a new order (every dish, once). */
export const reorderItemsSchema = z.object({
  params: sectionIdParams,
  query: z.object({}).optional(),
  body: orderedIdsBody,
});

export const createItemSchema = z.object({
  params: sectionIdParams,
  query: z.object({}).optional(),
  body: z.object({
    title: z.string().trim().min(1).max(150),
    description: z.string().trim().max(1000).optional(),
    priceAmount: decimalMoneyAmountSchema,
    priceCurrencyCode: z.string().trim().length(3),
    mediaId: z.coerce.number().int().positive().optional(),
    dietaryMarkers: DIETARY_MARKERS,
    sortOrder: sortOrderSchema.optional(),
  }),
});

export const updateItemSchema = z.object({
  params: itemIdParams,
  query: z.object({}).optional(),
  body: z.object({
    title: z.string().trim().min(1).max(150).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    priceAmount: decimalMoneyAmountSchema.optional(),
    priceCurrencyCode: z.string().trim().length(3).optional(),
    mediaId: z.coerce.number().int().positive().nullable().optional(),
    dietaryMarkers: DIETARY_MARKERS,
    isActive: z.boolean().optional(),
    sortOrder: sortOrderSchema.optional(),
  }),
});

export const itemIdOnlySchema = z.object({
  params: itemIdParams,
  query: z.object({}).optional(),
  body: emptyBody,
});
