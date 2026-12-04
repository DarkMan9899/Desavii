/**
 * Price-field validation shared by the Partner menu and catalog editors.
 *
 * Step L4.1 — mirrors the backend's own `decimalMoneyAmountSchema`
 * (apps/api/src/validation/decimalMoneyAmount.js): nonnegative (zero is a
 * real, free price), the `DECIMAL(12,2)` ceiling, at most two decimals.
 * Phase B5: a catalog item's price is optional (`required: false`) — blank
 * means "shown without a price" (display-only), never free.
 */

const PRICE_STRING_PATTERN = /^-?\d*\.?\d*$/;
const PRICE_MAX = 9999999999.99;

/**
 * @returns {{ value: number|null|undefined, error: string|undefined }}
 *   `null` for an allowed blank (optional price), `undefined` with an error otherwise.
 */
export function validatePriceAmount(rawValue, t, { required = true } = {}) {
  const trimmed = String(rawValue ?? '').trim();
  if (trimmed === '') {
    return required
      ? {
          value: undefined,
          error: t('partner.listingMenu.priceAmountRequired'),
        }
      : { value: null, error: undefined };
  }
  if (!PRICE_STRING_PATTERN.test(trimmed)) {
    return {
      value: undefined,
      error: t('partner.listingMenu.priceAmountInvalid'),
    };
  }
  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric)) {
    return {
      value: undefined,
      error: t('partner.listingMenu.priceAmountInvalid'),
    };
  }
  if (numeric < 0) {
    return {
      value: undefined,
      error: t('partner.listingMenu.priceAmountNegative'),
    };
  }
  if (numeric > PRICE_MAX) {
    return {
      value: undefined,
      error: t('partner.listingMenu.priceAmountTooLarge'),
    };
  }
  if (Math.abs(Math.round(numeric * 100) - numeric * 100) >= 1e-6) {
    return {
      value: undefined,
      error: t('partner.listingMenu.priceAmountPrecision'),
    };
  }
  return { value: numeric, error: undefined };
}

export default validatePriceAmount;
