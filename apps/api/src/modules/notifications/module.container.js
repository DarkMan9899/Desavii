/**
 * Notifications module DI container (BACKEND_ARCHITECTURE.md §17).
 *
 * Takes `userService` as an injected dependency (announcement audience
 * resolution, delivery recipient lookup), `partnerService` (is a decision
 * about a company still true when an email leaves) and `managerService` (is a
 * Manager still assigned then) — never a second Repository over their tables, the same cross-module rule every other module in this
 * codebase follows.
 *
 * `createEmailAdapter()` — P0.3 (Master Roadmap): selects `ResendEmailProvider` when
 * `config.email.provider === 'resend'`, `OutboxEmailProvider` (files, for
 * tests) when it is `'outbox'`, `ConsoleEmailProvider` otherwise. Outside
 * production Resend sends only to the allowed recipients.
 *
 * `emailOutboxService` is one instance per process, because each kind of
 * email registers its composer there: the composition root builds it with
 * `createEmailOutboxService` and gives it to Notifications and Auth.
 */

import { MySqlNotificationRepository } from './repositories/mysqlNotificationRepository.js';
import { MySqlNotificationPreferenceRepository } from './repositories/mysqlNotificationPreferenceRepository.js';
import { MySqlEmailDeliveryRepository } from './repositories/mysqlEmailDeliveryRepository.js';
import { MySqlEmailOutboxRepository } from './repositories/mysqlEmailOutboxRepository.js';
import { EmailOutboxService } from './services/emailOutboxService.js';
import { NotificationService } from './services/notificationService.js';
import { NotificationPreferenceService } from './services/notificationPreferenceService.js';
import { NotificationDeliveryService } from './services/notificationDeliveryService.js';
import { ConsoleEmailProvider } from './channels/consoleEmailProvider.js';
import { OutboxEmailProvider } from './channels/outboxEmailProvider.js';
import { ResendEmailProvider } from './channels/resendEmailProvider.js';
import { RestrictedEmailProvider } from './channels/restrictedEmailProvider.js';
import { createNotificationDeliveryQueue } from './jobs/notificationDeliveryQueue.js';
import { createNotificationController } from './controllers/notificationController.js';
import config from '../../config/index.js';

// P1.4 (Master Roadmap) — exported so `partnersContainer` can send a
// staff-invitation email directly (no `recipientUserId` exists yet for
// an invitee who may not have an account), reusing the exact same
// provider-selection logic rather than a second copy of it.
export function createEmailAdapter() {
  if (config.email.provider === 'resend') {
    const provider = new ResendEmailProvider(config.email.resend);
    if (config.isProduction) return provider;
    return new RestrictedEmailProvider({
      provider,
      heldBy: new OutboxEmailProvider(config.email.outbox),
      allowedRecipients: config.email.allowedRecipients,
    });
  }
  if (config.email.provider === 'outbox') {
    return new OutboxEmailProvider(config.email.outbox);
  }
  return new ConsoleEmailProvider();
}

export function createEmailOutboxService({
  emailAdapter = createEmailAdapter(),
} = {}) {
  return new EmailOutboxService({
    repository: new MySqlEmailOutboxRepository(),
    emailDeliveryRepository: new MySqlEmailDeliveryRepository(),
    emailAdapter,
  });
}

export default function createNotificationsContainer({
  userService,
  partnerService,
  managerService,
  auditLogger,
  emailOutboxService,
}) {
  const notificationRepository = new MySqlNotificationRepository();
  const preferenceRepository = new MySqlNotificationPreferenceRepository();

  const notificationPreferenceService = new NotificationPreferenceService({
    preferenceRepository,
  });

  const { queue: notificationDeliveryQueue, requestDelivery } =
    createNotificationDeliveryQueue();
  const notificationDeliveryService = new NotificationDeliveryService({
    notificationRepository,
    preferenceService: notificationPreferenceService,
    userService,
    partnerService,
    managerService,
    emailOutboxService,
    requestDelivery,
  });

  const notificationService = new NotificationService({
    notificationRepository,
    userService,
    auditLogger,
    deliveryService: notificationDeliveryService,
    preferenceService: notificationPreferenceService,
  });

  const notificationController = createNotificationController(
    notificationService,
    notificationPreferenceService,
  );

  return {
    notificationRepository,
    preferenceRepository,
    notificationService,
    notificationPreferenceService,
    notificationDeliveryService,
    notificationDeliveryQueue,
    notificationController,
  };
}
