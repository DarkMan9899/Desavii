/**
 * What the messages to the customer about a booking request say of it. Built
 * from the booking as stored; never guest names, contact details or notes.
 */

import { summarizeOptionalSelections } from './optionalSelectionsSummary.js';

function requestedItem(item) {
  return {
    unitType: item.bookableUnitTypeCode,
    unitLabel: item.unitLabel,
    dateFrom: item.dateFrom,
    dateTo: item.dateTo,
    startTime: item.startTime,
    endTime: item.endTime,
    pickupLocation: item.pickupLocation,
    returnLocation: item.returnLocation,
    quantity: item.quantity,
    guestCount: item.guestCount,
    bookingMode: item.bookingMode,
  };
}

/**
 * What was asked for, when and for how many.
 * @param {object} booking - with its `items`
 */
export function summarizeRequestedItems(booking) {
  return {
    listingId: booking.listingId,
    bookingTypeCode: booking.bookingTypeCode,
    items: booking.items.map(requestedItem),
  };
}

/**
 * The same with the price and the extras, for a request that can still be
 * confirmed.
 * @param {object} booking - with its `items`
 */
export function summarizeBookingRequest(booking) {
  return {
    ...summarizeRequestedItems(booking),
    totalAmount: booking.totalAmount,
    currency: booking.currencyCode,
    displayTotalAmount: booking.displayTotalAmount ?? null,
    displayCurrency: booking.displayCurrencyCode ?? null,
    optionalSelections: summarizeOptionalSelections(booking),
  };
}

export default summarizeBookingRequest;
