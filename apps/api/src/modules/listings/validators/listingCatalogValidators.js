/**
 * Listing catalog validators (Phase B5) — structural only, the same split
 * as `restaurantMenuValidators.js`: ownership, category applicability,
 * listing-owned media and the pre-order price rule live in
 * `ListingCatalogService`.
 */

import { z } from 'zod';
import { decimalMoneyAmountSchema } from '../../../validation/decimalMoneyAmount.js';
import {
  MAX_CATALOG_QUANTITY,
  OFFERING_TYPES,
  PRICING_BASES,
} from '../../../core/domain/listingCatalog.js';
import { DIETARY_MARKER_CODES } from './restaurantMenuValidators.js';

const LANGUAGE_CODES = ['en', 'hy', 'ru'];
const MAX_REORDER_IDS = 500;

const idParam = (name) =>
  z.object({ [name]: z.coerce.number().int().positive() });
const emptyQuery = z.object({}).optional();
const emptyBody = z.object({}).optional();

function translationsSchema(valueSchema) {
  return z
    .object(
      Object.fromEntries(
        LANGUAGE_CODES.map((code) => [code, valueSchema.nullable().optional()]),
      ),
    )
    .strict();
}

const sectionTranslation = z.object({
  title: z.string().trim().min(1).max(150),
});
const itemTranslation = z.object({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().max(1000).nullable().optional(),
});

const createTranslations = (valueSchema) =>
  translationsSchema(valueSchema).refine(
    (value) => Object.values(value).some(Boolean),
    { message: 'Give a title in at least one language.' },
  );

const orderedIdsBody = z.object({
  orderedIds: z
    .array(z.coerce.number().int().positive())
    .min(1)
    .max(MAX_REORDER_IDS),
});

const itemFields = {
  priceAmount: decimalMoneyAmountSchema.nullable(),
  priceCurrencyCode: z.string().trim().length(3).nullable(),
  pricingBasis: z.enum(Object.values(PRICING_BASES)),
  isPreorderable: z.boolean(),
  maxQuantityPerBooking: z
    .number()
    .int()
    .min(1)
    .max(MAX_CATALOG_QUANTITY)
    .nullable(),
  mediaId: z.coerce.number().int().positive().nullable(),
  dietaryMarkers: z.array(z.enum(DIETARY_MARKER_CODES)).max(10),
  isActive: z.boolean(),
  isAvailable: z.boolean(),
};

export const publicCatalogSchema = z.object({
  params: idParam('id'),
  query: z.object({ locale: z.enum(LANGUAGE_CODES).optional() }),
  body: emptyBody,
});

export const manageCatalogSchema = z.object({
  params: idParam('id'),
  query: emptyQuery,
  body: emptyBody,
});

export const createSectionSchema = z.object({
  params: idParam('id'),
  query: emptyQuery,
  body: z
    .object({
      offeringType: z.enum(Object.values(OFFERING_TYPES)),
      isActive: z.boolean().optional(),
      translations: createTranslations(sectionTranslation),
    })
    .strict(),
});

export const updateSectionSchema = z.object({
  params: idParam('sectionId'),
  query: emptyQuery,
  body: z
    .object({
      isActive: z.boolean().optional(),
      translations: translationsSchema(sectionTranslation).optional(),
    })
    .strict(),
});

export const sectionIdOnlySchema = z.object({
  params: idParam('sectionId'),
  query: emptyQuery,
  body: emptyBody,
});

export const reorderSectionsSchema = z.object({
  params: idParam('id'),
  query: emptyQuery,
  body: orderedIdsBody,
});

export const createItemSchema = z.object({
  params: idParam('sectionId'),
  query: emptyQuery,
  body: z
    .object({
      ...Object.fromEntries(
        Object.entries(itemFields).map(([key, schema]) => [
          key,
          schema.optional(),
        ]),
      ),
      translations: createTranslations(itemTranslation),
    })
    .strict(),
});

export const updateItemSchema = z.object({
  params: idParam('itemId'),
  query: emptyQuery,
  body: z
    .object({
      ...Object.fromEntries(
        Object.entries(itemFields).map(([key, schema]) => [
          key,
          schema.optional(),
        ]),
      ),
      translations: translationsSchema(itemTranslation).optional(),
    })
    .strict(),
});

export const itemIdOnlySchema = z.object({
  params: idParam('itemId'),
  query: emptyQuery,
  body: emptyBody,
});

export const reorderItemsSchema = z.object({
  params: idParam('sectionId'),
  query: emptyQuery,
  body: orderedIdsBody,
});
