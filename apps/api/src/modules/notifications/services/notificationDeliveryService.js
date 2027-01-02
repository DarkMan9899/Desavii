/**
 * NotificationDeliveryService — Phase 13.
 *
 * The one place that knows a notification might go out over more than
 * one channel. In-app is already satisfied by the row `NotificationService`
 * just wrote — nothing further to do for it. An email is written to the
 * outbox (TD-096) and then sent by the `notifications.delivery` queue, so a
 * slow provider never blocks the HTTP request that triggered the event, and
 * neither the provider nor Redis being down loses the email.
 */

import {
  isCompanyDecision,
  isDecisionStillTrue,
} from '../../../core/domain/companyDecisions.js';
import { EMAIL_KIND } from '../../../core/domain/emailKind.js';
import { isEssentialEmail } from '../../../core/domain/essentialEmails.js';
import { NOTIFICATION_AUDIENCE } from '../../../core/domain/notificationAudience.js';
import { EVENT_TYPES } from '../../../core/events/eventTypes.js';
import { findBookingStatusCode } from '../../../infrastructure/database/repositories/bookingStatusRepository.js';
import { findLanguageCodeById } from '../../../infrastructure/database/repositories/languageRepository.js';
import { findListingTitle } from '../../../infrastructure/database/repositories/listingTitleRepository.js';
import { getModuleLogger } from '../../../logging/logger.js';
import { renderEmail } from '../channels/emailTemplates.js';

const AWAITING_PARTNER = 'PENDING_VENDOR';

/** As what the templates know the record a notification is about. */
const SUBJECT_ID = Object.freeze({
  booking: 'bookingId',
  partner: 'companyId',
});

const isForManager = ({ payload }) =>
  payload?.audience === NOTIFICATION_AUDIENCE.MANAGER;

/** Whether it says that a booking waits for the partner's answer. */
const isAboutWaiting = (notification) =>
  notification.eventType === EVENT_TYPES.BOOKING_REQUESTED ||
  (notification.eventType === EVENT_TYPES.BOOKING_CREATED &&
    isForManager(notification));

/** Whether it says how one person and one company stand to each other now. */
const isAboutCompany = ({ eventType }) =>
  isCompanyDecision(eventType) ||
  eventType === EVENT_TYPES.MANAGER_COMPANY_ASSIGNED;

const log = getModuleLogger('notifications');

export class NotificationDeliveryService {
  #notificationRepository;

  #preferenceService;

  #userService;

  #partnerService;

  #managerService;

  #emailOutboxService;

  #requestDelivery;

  #resolveLanguageCode;

  #resolveListingTitle;

  #resolveBookingStatus;

  constructor({
    notificationRepository,
    preferenceService,
    userService,
    partnerService,
    managerService,
    emailOutboxService,
    requestDelivery,
    // Injectable so unit tests never need a real database — mirrors this
    // codebase's own `fetchImpl = fetch` precedent (icalConnector.js,
    // stripePaymentProvider.js) for swapping a low-level dependency.
    resolveLanguageCode = findLanguageCodeById,
    resolveListingTitle = findListingTitle,
    resolveBookingStatus = findBookingStatusCode,
  }) {
    this.#notificationRepository = notificationRepository;
    this.#preferenceService = preferenceService;
    this.#userService = userService;
    this.#partnerService = partnerService;
    this.#managerService = managerService;
    this.#emailOutboxService = emailOutboxService;
    this.#requestDelivery = requestDelivery;
    this.#resolveLanguageCode = resolveLanguageCode;
    this.#resolveListingTitle = resolveListingTitle;
    this.#resolveBookingStatus = resolveBookingStatus;
    emailOutboxService.registerComposer(EMAIL_KIND.NOTIFICATION, (email) =>
      this.#compose(email),
    );
  }

  async #compose({ notificationId, locale }) {
    const notification =
      await this.#notificationRepository.findByIdUnscoped(notificationId);
    if (
      !notification ||
      (await this.#isOutdated(notification)) ||
      (await this.#isForFormerManager(notification)) ||
      (await this.#isPastDecision(notification)) ||
      (await this.#isRepeated(notification))
    ) {
      return null;
    }
    const { eventType, payload } = notification;
    return renderEmail(
      eventType,
      { ...payload, ...(await this.#describeSubject(notification, locale)) },
      locale,
    );
  }

  /**
   * After an outage an email can be hours late. "Awaiting confirmation" must
   * not arrive once the partner has answered: that answer has its own email.
   */
  async #isOutdated(notification) {
    if (!isAboutWaiting(notification)) return false;
    const status = await this.#resolveBookingStatus(notification.resourceId);
    return status !== AWAITING_PARTNER;
  }

  /** Someone can lose a company while an email about it still waits. */
  async #isForFormerManager(notification) {
    if (!isForManager(notification)) return false;
    const { managerUserIds } =
      await this.#managerService.getActiveManagersOfCompany(
        notification.payload.partnerId,
      );
    return !managerUserIds.includes(notification.recipientUserId);
  }

  /**
   * A later decision, or the owner sending the application again, overtakes
   * an email about an earlier one. Neither does it go to a former owner.
   */
  async #isPastDecision({ eventType, resourceId, recipientUserId, payload }) {
    if (!isCompanyDecision(eventType)) return false;
    const [company, recipient] = await Promise.all([
      this.#partnerService.getDecisionState(resourceId),
      this.#userService.findById(recipientUserId),
    ]);
    return (
      !recipient ||
      company?.ownerUserId !== recipientUserId ||
      !isDecisionStillTrue(eventType, payload ?? {}, company)
    );
  }

  /** The same news again makes the earlier email a second copy. */
  async #isRepeated(notification) {
    return (
      isAboutCompany(notification) &&
      this.#notificationRepository.hasLaterOfSameKind(notification)
    );
  }

  /** What the email names or links to and the notification only has by id. */
  async #describeSubject({ resourceType, resourceId, payload }, locale) {
    const subject = SUBJECT_ID[resourceType]
      ? { [SUBJECT_ID[resourceType]]: resourceId }
      : {};
    const { listingId } = payload ?? {};
    if (!listingId) return subject;
    const title = await this.#resolveListingTitle(listingId, locale);
    return { ...subject, listingTitle: title ?? `#${listingId}` };
  }

  async #isEmailWanted({ eventType, recipientUserId, categoryCode }) {
    return (
      isEssentialEmail(eventType) ||
      this.#preferenceService.isChannelEnabled(
        recipientUserId,
        categoryCode,
        'EMAIL',
      )
    );
  }

  /** Called right after `NotificationService.createNotification` writes the in-app row. */
  async dispatch(notification) {
    if (!(await this.#isEmailWanted(notification))) return;
    const recipient = await this.#userService.findById(
      notification.recipientUserId,
    );
    if (!recipient) return;

    const emailId = await this.#emailOutboxService.enqueue({
      kind: EMAIL_KIND.NOTIFICATION,
      userId: recipient.id,
      recipientEmail: recipient.email,
      locale: await this.#resolveLanguageCode(recipient.preferredLanguageId),
      notificationId: notification.id,
    });
    if (!emailId) return;
    // Not awaited: with Redis down this would never answer. The email is
    // safe in the outbox, and the next sweep sends it.
    this.#requestDelivery(emailId).catch((err) => {
      log.error({ err, emailId }, 'email job not queued; the sweep sends it');
    });
  }
}

export default NotificationDeliveryService;
