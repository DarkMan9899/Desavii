/** What the listeners of this module share. */

export const PRIORITY = Object.freeze({
  LOW: 'LOW',
  NORMAL: 'NORMAL',
  HIGH: 'HIGH',
  URGENT: 'URGENT',
});

/** Whether the guest did it themselves, rather than somebody of the company. */
export function isByCustomer({ actorId, payload }) {
  return actorId === payload.customerUserId;
}

/** @returns a function that tells one person about an event; nobody without an id */
export function createEventNotifier(notificationService) {
  return async function notify(
    event,
    { recipientUserId, categoryCode, priorityCode, payload },
  ) {
    if (!recipientUserId) return;
    await notificationService.createNotification({
      recipientUserId,
      eventId: event.eventId,
      eventType: event.eventType,
      categoryCode,
      priorityCode,
      actorId: event.actorId,
      resourceType: event.resourceType,
      resourceId: event.resourceId,
      payload,
    });
  };
}
