/**
 * Shared Layer-2 (structural) validation middleware factory.
 *
 * Implements BACKEND_ARCHITECTURE.md §10 (Validators) and §25 (Validation
 * Pipeline): every module's validators/ folder exports a Zod schema per
 * endpoint; this factory wraps that schema into Express middleware that
 * runs BEFORE any Controller/Service code, per the fixed middleware order
 * documented in src/app.js.
 *
 * This is Layer 2 only (structural/format validation from the request
 * payload alone) — Layer 3 (business-rule validation requiring a
 * database read, e.g. availability/ownership checks) belongs in the
 * Service layer, never here (BOOKING_ENGINE_ARCHITECTURE.md §11.1).
 *
 * Usage (inside a module's validators/ file, added in a later sprint):
 *   import { validate } from '../../../validation/validate.js';
 *   router.post('/booking-holds', validate(createHoldSchema), controller.create);
 */

import { ValidationError } from '../errors/AppError.js';
import { toIssueDetail } from './issueDetail.js';

// The largest list any endpoint accepts is a 500-row price import. The schema
// library reports every wrong element of a list, however long, so a 1 MB body
// of wrong elements would cost hundreds of megabytes.
const MAX_BODY_LIST_ITEMS = 5_000;

/** @returns {boolean} whether all lists in `body` together stay within the cap. */
function isWithinListCap(body) {
  let items = 0;
  const pending = [body];
  while (pending.length > 0) {
    const value = pending.pop();
    if (Array.isArray(value)) items += value.length;
    if (items > MAX_BODY_LIST_ITEMS) return false;
    if (
      value !== null &&
      typeof value === 'object' &&
      !Buffer.isBuffer(value)
    ) {
      Object.values(value).forEach((child) => pending.push(child));
    }
  }
  return true;
}

/**
 * @param {import('zod').ZodType} schema - validates { body, query, params }
 */
export function validate(schema) {
  return (req, res, next) => {
    if (!isWithinListCap(req.body)) {
      next(
        new ValidationError('The request contains too many list items.', [
          {
            field: 'body',
            issue: 'TOO_MANY_LIST_ITEMS',
            maximum: MAX_BODY_LIST_ITEMS,
          },
        ]),
      );
      return;
    }
    const result = schema.safeParse(
      { body: req.body, query: req.query, params: req.params },
      { reportInput: true },
    );

    if (!result.success) {
      const details = result.error.issues.map(toIssueDetail);
      next(new ValidationError('One or more fields are invalid.', details));
      return;
    }

    // Replace request data with the parsed/coerced result so downstream
    // Controllers receive already-validated, already-typed values.
    req.validated = result.data;
    next();
  };
}

export default validate;
