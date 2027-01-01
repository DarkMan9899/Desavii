/** A connection as a form, what is wrong with it, and what is sent. */

import { isWebAddress } from '../../../../utils/contactFormat.js';
import { connectorTypeOf, isReading, PURPOSES } from './connectionPurpose.js';

/** What the server accepts at most (`inventoryConnectionValidators.js`). */
export const NAME_LIMIT = 150;
const SECURE_PROTOCOL = /^https:/i;

export function toFormValues(connection = undefined) {
  return {
    purpose: connection?.direction ?? PURPOSES.IMPORT,
    listingId: connection?.listing_id ? String(connection.listing_id) : '',
    unitId: connection?.bookable_unit_id
      ? String(connection.bookable_unit_id)
      : '',
    // The saved address is never sent back; empty keeps it.
    feedUrl: '',
    name: connection?.name ?? '',
  };
}

/**
 * @param {object} values
 * @param {{hasSavedAddress?: boolean}} [saved]
 * @returns {object} the kind of mistake in each field that has one
 */
export function findMistakes(values, { hasSavedAddress = false } = {}) {
  const mistakes = {};
  const feedUrl = values.feedUrl.trim();
  const name = values.name.trim();
  if (!values.listingId) mistakes.listingId = 'listingRequired';
  if (isReading(values.purpose)) {
    if (values.listingId && !values.unitId) mistakes.unitId = 'unitRequired';
    if (!feedUrl && !hasSavedAddress) mistakes.feedUrl = 'addressRequired';
    else if (
      feedUrl &&
      !(isWebAddress(feedUrl) && SECURE_PROTOCOL.test(feedUrl))
    ) {
      mistakes.feedUrl = 'addressInvalid';
    }
  }
  if (!name) mistakes.name = 'nameRequired';
  else if (name.length > NAME_LIMIT) mistakes.name = 'nameTooLong';
  return mistakes;
}

export function toNewConnection(values, partnerId) {
  return {
    partnerId,
    listingId: Number(values.listingId),
    bookableUnitId: values.unitId ? Number(values.unitId) : undefined,
    connectorType: connectorTypeOf(values.purpose),
    direction: values.purpose,
    name: values.name.trim(),
    config: isReading(values.purpose)
      ? { feedUrl: values.feedUrl.trim() }
      : undefined,
  };
}

/**
 * What was changed: the connection's own fields, and its unit, which the
 * server keeps separately. Either is `undefined` when it stays as it was.
 */
export function toConnectionChanges(values, connection) {
  const name = values.name.trim();
  const feedUrl = values.feedUrl.trim();
  const fields = {
    ...(name !== connection.name && { name }),
    ...(feedUrl && { config: { feedUrl } }),
  };
  const unitId = values.unitId ? Number(values.unitId) : null;
  return {
    fields: Object.keys(fields).length > 0 ? fields : undefined,
    unitId:
      unitId && unitId !== connection.bookable_unit_id ? unitId : undefined,
  };
}
