/**
 * Tells the platform's Managers about the bookings of the companies assigned
 * to them (TD-170): a new request, its confirmation or rejection, a
 * cancellation, and a request nobody answered in time.
 *
 * Who is assigned is read when the event happens, and once more before an
 * email leaves (`NotificationDeliveryService`), so somebody whose assignment
 * or Manager role has ended, or whose account is blocked, is not told.
 *
 * One person gets one message about one event, whatever their roles: not
 * about what they did themselves, and not again when they are told as the
 * guest or as the company's owner (`notificationListener.js`). Those two are
 * always told in their own words, never in a Manager's.
 */

import { EVENT_TYPES } from '../../../core/events/eventTypes.js';
import { NOTIFICATION_AUDIENCE } from '../../../core/domain/notificationAudience.js';
import {
  PRIORITY,
  createEventNotifier,
  isByCustomer,
} from './eventNotifier.js';

const PRIORITY_BY_EVENT = Object.freeze({
  [EVENT_TYPES.BOOKING_CREATED]: PRIORITY.HIGH,
  [EVENT_TYPES.BOOKING_CONFIRMED]: PRIORITY.NORMAL,
  [EVENT_TYPES.BOOKING_REJECTED]: PRIORITY.NORMAL,
  [EVENT_TYPES.BOOKING_CANCELLED]: PRIORITY.NORMAL,
  [EVENT_TYPES.BOOKING_EXPIRED]: PRIORITY.HIGH,
});

/** The owner hears of a request, and of a cancellation by the guest. */
function isOwnerTold(event) {
  return (
    event.eventType === EVENT_TYPES.BOOKING_CREATED ||
    (event.eventType === EVENT_TYPES.BOOKING_CANCELLED && isByCustomer(event))
  );
}

export function registerManagerBookingListener({
  eventBus,
  notificationService,
  partnerService,
  managerService,
}) {
  const notify = createEventNotifier(notificationService);

  async function notifyManagers(event) {
    const { partnerId, customerUserId, bookingReference, listingId } =
      event.payload;
    const { companyName, managerUserIds } =
      await managerService.getActiveManagersOfCompany(partnerId);
    if (managerUserIds.length === 0) return;

    const alreadyKnow = new Set([event.actorId, customerUserId]);
    if (isOwnerTold(event)) {
      alreadyKnow.add(await partnerService.getOwnerUserId(partnerId));
    }
    await Promise.all(
      managerUserIds
        .filter((userId) => !alreadyKnow.has(userId))
        .map((recipientUserId) =>
          notify(event, {
            recipientUserId,
            categoryCode: 'BOOKING',
            priorityCode: PRIORITY_BY_EVENT[event.eventType],
            payload: {
              audience: NOTIFICATION_AUDIENCE.MANAGER,
              bookingReference,
              listingId,
              partnerId,
              companyName,
            },
          }),
        ),
    );
  }

  Object.keys(PRIORITY_BY_EVENT).forEach((eventType) =>
    eventBus.subscribe(eventType, notifyManagers),
  );
}

export default registerManagerBookingListener;
