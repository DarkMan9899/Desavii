/**
 * Messaging module DI container (BACKEND_ARCHITECTURE.md §17).
 *
 * Takes `permissionResolver`/`auditLogger`/`eventBus` as injected
 * dependencies from the composition root — same shared instances every
 * other module uses, never a second copy. Messaging never imports
 * anything from `notifications` — the dependency direction (Messaging
 * publishes, Notifications subscribes) is enforced by this file simply
 * never importing that module.
 */

import { MySqlConversationRepository } from './repositories/mysqlConversationRepository.js';
import { MySqlMessageRepository } from './repositories/mysqlMessageRepository.js';
import { MySqlMessageReactionRepository } from './repositories/mysqlMessageReactionRepository.js';
import { MySqlMessageAttachmentRepository } from './repositories/mysqlMessageAttachmentRepository.js';
import { ConversationService } from './services/conversationService.js';
import { ConversationAccessPolicy } from './services/conversationAccessPolicy.js';
import { MessageService } from './services/messageService.js';
import { MessageReactionService } from './services/messageReactionService.js';
import { MessageAttachmentService } from './services/messageAttachmentService.js';
import { TypingIndicatorService } from './services/typingIndicatorService.js';
import { createConversationController } from './controllers/conversationController.js';
import { createMessageController } from './controllers/messageController.js';
import { createTypingController } from './controllers/typingController.js';
import { createPrivateStorageProvider } from '../../infrastructure/storage/createStorageProvider.js';

export default function createMessagingContainer({
  permissionResolver,
  auditLogger,
  eventBus,
  bookingService,
  listingService,
  partnerService,
  userService,
}) {
  const conversationRepository = new MySqlConversationRepository();
  const messageRepository = new MySqlMessageRepository();
  const messageReactionRepository = new MySqlMessageReactionRepository();
  const messageAttachmentRepository = new MySqlMessageAttachmentRepository();
  const storageProvider = createPrivateStorageProvider();

  // Phase 1.7: who may start a conversation with whom — reads other
  // modules only through their public Service interfaces.
  const conversationAccessPolicy = new ConversationAccessPolicy({
    bookingService,
    listingService,
    partnerService,
    userService,
    permissionResolver,
    conversationRepository,
  });
  const conversationService = new ConversationService({
    conversationRepository,
    permissionResolver,
    auditLogger,
    accessPolicy: conversationAccessPolicy,
    eventBus,
  });

  const messageService = new MessageService({
    messageRepository,
    conversationRepository,
    conversationService,
    messageAttachmentRepository,
    messageReactionRepository,
    permissionResolver,
    eventBus,
  });

  const messageReactionService = new MessageReactionService({
    messageReactionRepository,
    messageRepository,
    conversationService,
  });

  const messageAttachmentService = new MessageAttachmentService({
    messageAttachmentRepository,
    conversationService,
    storageProvider,
    eventBus,
  });

  const typingIndicatorService = new TypingIndicatorService({
    conversationService,
  });

  const conversationController =
    createConversationController(conversationService);
  const messageController = createMessageController(
    messageService,
    messageReactionService,
    messageAttachmentService,
  );
  const typingController = createTypingController(typingIndicatorService);

  return {
    conversationRepository,
    messageRepository,
    messageReactionRepository,
    messageAttachmentRepository,
    conversationService,
    messageService,
    messageReactionService,
    messageAttachmentService,
    typingIndicatorService,
    conversationController,
    messageController,
    typingController,
  };
}
