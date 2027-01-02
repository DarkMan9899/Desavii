/**
 * Tells a platform Manager that a company was assigned to them (TD-202).
 *
 * Whether they may act for it is read again here, as it is for bookings
 * (`managerBookingListener.js`), and once more before the email leaves
 * (`NotificationDeliveryService`): somebody without the role, with a blocked
 * account or already unassigned is not told. Nobody is told of what they did
 * themselves.
 */

import { EVENT_TYPES } from '../../../core/events/eventTypes.js';
import { NOTIFICATION_AUDIENCE } from '../../../core/domain/notificationAudience.js';
import { PRIORITY, createEventNotifier } from './eventNotifier.js';

export function registerManagerAssignmentListener({
  eventBus,
  notificationService,
  managerService,
}) {
  const notify = createEventNotifier(notificationService);

  eventBus.subscribe(EVENT_TYPES.MANAGER_COMPANY_ASSIGNED, async (event) => {
    const { partnerId, managerUserId, companyName } = event.payload;
    if (managerUserId === event.actorId) return;
    const { managerUserIds } =
      await managerService.getActiveManagersOfCompany(partnerId);
    if (!managerUserIds.includes(managerUserId)) return;
    await notify(event, {
      recipientUserId: managerUserId,
      categoryCode: 'PARTNER',
      priorityCode: PRIORITY.HIGH,
      payload: {
        audience: NOTIFICATION_AUDIENCE.MANAGER,
        partnerId,
        companyName,
      },
    });
  });
}

export default registerManagerAssignmentListener;
