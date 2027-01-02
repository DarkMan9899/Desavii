/**
 * The new-promotion form: what it starts with, when it is complete, and
 * the requests it makes. Home and Category are two separate promotions
 * with their own prices; "both" is a choice of the form only and makes one
 * request for each.
 */

import { PLACEMENT_CODES } from '../../../advertising/index.js';
import { getBusinessToday } from '../../../../utils/businessDate.js';

export const BOTH_PLACEMENTS = 'BOTH';

export const createEmptyForm = () => ({
  placementCode: PLACEMENT_CODES.HOME,
  categoryId: '',
  // The chosen price of each place, by placement code.
  productIds: {},
  startDate: getBusinessToday(),
  endDate: '',
  displayPriority: '',
  markPaidNow: true,
  note: '',
});

/** @returns {string[]} the places this form promotes the listing in */
export const placementsOf = (form) =>
  form.placementCode === BOTH_PLACEMENTS
    ? [PLACEMENT_CODES.HOME, PLACEMENT_CODES.CATEGORY]
    : [form.placementCode];

const isCustomPeriod = (product) => product?.duration_days === null;

const productsOf = (catalog, placementCode) =>
  catalog.find(({ code }) => code === placementCode)?.products ?? [];

const chosenProduct = (catalog, form, placementCode) =>
  productsOf(catalog, placementCode).find(
    ({ id }) => String(id) === form.productIds[placementCode],
  );

/** A custom period has one end date, so it is not offered for two places. */
export const offeredProducts = (catalog, form, placementCode) =>
  productsOf(catalog, placementCode).filter(
    (product) =>
      form.placementCode !== BOTH_PLACEMENTS || !isCustomPeriod(product),
  );

export const needsCategory = (form) =>
  placementsOf(form).includes(PLACEMENT_CODES.CATEGORY);

export const needsEndDate = (catalog, form) =>
  placementsOf(form).some((code) =>
    isCustomPeriod(chosenProduct(catalog, form, code)),
  );

export function isComplete(catalog, form) {
  return (
    Boolean(form.startDate) &&
    placementsOf(form).every((code) => chosenProduct(catalog, form, code)) &&
    (!needsCategory(form) || Boolean(form.categoryId)) &&
    (!needsEndDate(catalog, form) || Boolean(form.endDate))
  );
}

/** The request that promotes a listing in one place. */
export function toRequest(catalog, form, placementCode, listingId) {
  return {
    listingId,
    placementCode,
    categoryId:
      placementCode === PLACEMENT_CODES.CATEGORY
        ? Number(form.categoryId)
        : undefined,
    productId: Number(form.productIds[placementCode]),
    startDate: form.startDate,
    endDate: isCustomPeriod(chosenProduct(catalog, form, placementCode))
      ? form.endDate
      : undefined,
    displayPriority:
      form.displayPriority === '' ? undefined : Number(form.displayPriority),
    markPaidNow: form.markPaidNow,
    note: form.note.trim() || undefined,
  };
}
