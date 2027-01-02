/**
 * `/api/v1` router aggregator.
 *
 * Implements BACKEND_ARCHITECTURE.md §49 (API Versioning): URL path
 * versioning, routing versioned by directory rather than runtime
 * feature-flagging — this file is that directory's entry point.
 *
 * Sprint 6: the first modules are wired in. Each module owns its own
 * `module.container.js` (constructs that module's Repositories/Services,
 * §17) and `module.routes.js` (route wiring only, §2) — this file's only
 * job is composing them together with the shared guards/services
 * constructed once in `src/app.js`'s composition root.
 */

import { Router } from 'express';
import createUsersContainer from '../modules/users/module.container.js';
import createUserRoutes from '../modules/users/module.routes.js';
import createAuthContainer, {
  createAccountSecurityNotifier,
  createSessionService,
} from '../modules/auth/module.container.js';
import createAuthRoutes from '../modules/auth/module.routes.js';
import createListingsContainer from '../modules/listings/module.container.js';
import createListingRoutes from '../modules/listings/module.routes.js';
import createSearchContainer from '../modules/search/module.container.js';
import createSearchRoutes from '../modules/search/module.routes.js';
import createAvailabilityContainer from '../modules/availability/module.container.js';
import createAvailabilityRoutes from '../modules/availability/module.routes.js';
import createInventoryConnectionRoutes from '../modules/availability/module.connectionRoutes.js';
import createBookingHoldsContainer from '../modules/booking-holds/module.container.js';
import createBookingHoldRoutes from '../modules/booking-holds/module.routes.js';
import createBookingsContainer from '../modules/bookings/module.container.js';
import createBookingRoutes from '../modules/bookings/module.routes.js';
import createPartnersContainer from '../modules/partners/module.container.js';
import createPartnerRoutes from '../modules/partners/module.routes.js';
import createAdminContainer from '../modules/admin/module.container.js';
import createAdminRoutes from '../modules/admin/module.routes.js';
import createCmsContainer from '../modules/cms/module.container.js';
import createCmsRoutes from '../modules/cms/module.routes.js';
import createReviewsContainer from '../modules/reviews/module.container.js';
import createReviewRoutes from '../modules/reviews/module.routes.js';
import createFavoritesContainer from '../modules/favorites/module.container.js';
import createFavoriteRoutes from '../modules/favorites/module.routes.js';
import createNotificationsContainer, {
  createEmailOutboxService,
} from '../modules/notifications/module.container.js';
import createNotificationRoutes from '../modules/notifications/module.routes.js';
import { registerManagerAssignmentListener } from '../modules/notifications/events/managerAssignmentListener.js';
import { registerManagerBookingListener } from '../modules/notifications/events/managerBookingListener.js';
import { registerNotificationListeners } from '../modules/notifications/events/notificationListener.js';
import createMessagingContainer from '../modules/messaging/module.container.js';
import createMessagingRoutes from '../modules/messaging/module.routes.js';
import createAiContainer from '../modules/ai/module.container.js';
import createAiRoutes from '../modules/ai/module.routes.js';
import { registerAiListeners } from '../modules/ai/events/aiListener.js';
import createPaymentsContainer from '../modules/payments/module.container.js';
import createPaymentRoutes from '../modules/payments/module.routes.js';
import createAdvertisingContainer from '../modules/advertising/module.container.js';
import createAdvertisingRoutes from '../modules/advertising/module.routes.js';
import createManagersContainer from '../modules/managers/module.container.js';
import createManagerRoutes from '../modules/managers/module.routes.js';
import createContactContainer from '../modules/contact/module.container.js';
import createContactRoutes from '../modules/contact/module.routes.js';
import createBlogContainer from '../modules/blog/module.container.js';
import createBlogRoutes from '../modules/blog/module.routes.js';
import createFxContainer from '../modules/fx/module.container.js';
import createFxRoutes from '../modules/fx/module.routes.js';
import createEngagementAnalyticsContainer from '../modules/engagementAnalytics/module.container.js';
import createEngagementAnalyticsRoutes from '../modules/engagementAnalytics/module.routes.js';
import { registerEngagementAnalyticsListeners } from '../modules/engagementAnalytics/events/engagementAnalyticsListener.js';

export default function createV1Router({
  guards,
  auditLogger,
  permissionResolver,
  eventBus,
}) {
  const router = Router();

  const sessionService = createSessionService({ auditLogger });
  // Shared by Auth and Notifications: one outbox knows every kind of email.
  const emailOutboxService = createEmailOutboxService();
  const accountSecurityNotifier = createAccountSecurityNotifier({
    emailOutboxService,
  });
  const usersContainer = createUsersContainer({
    auditLogger,
    permissionResolver,
    sessionService,
    accountSecurityNotifier,
  });
  // Auth depends on Users' public Service interface, never its
  // Repository directly (BACKEND_ARCHITECTURE.md §4's cross-module rule).
  const authContainer = createAuthContainer({
    userService: usersContainer.userService,
    sessionService,
    accountSecurityNotifier,
    emailOutboxService,
    auditLogger,
    permissionResolver,
  });
  const listingsContainer = createListingsContainer({
    auditLogger,
    permissionResolver,
    eventBus,
  });
  const searchContainer = createSearchContainer({ permissionResolver });
  // Pass 8 (Multi-Currency / CBA FX Pricing): no dependency on any other
  // module's Service — FX rates are a pure reference concept, same
  // rationale as Contact/Search above. Constructed early since Bookings
  // (below) needs `exchangeRateService` for its server-side FX snapshot.
  const fxContainer = createFxContainer();
  // Sprint E (Promotion Engine): depends on Listings' (`getListingAdminDetail`,
  // listing existence + category membership) and Search's
  // (`getListingsByIds`, public card hydration) public Service
  // interfaces only — never a second Repository over either module's own
  // tables (BACKEND_ARCHITECTURE.md §4).
  const advertisingContainer = createAdvertisingContainer({
    listingService: listingsContainer.listingService,
    searchService: searchContainer.searchService,
    auditLogger,
    eventBus,
  });
  // Availability depends on Listings' public Service interface, never its
  // Repository directly (BACKEND_ARCHITECTURE.md §4's cross-module rule).
  const availabilityContainer = createAvailabilityContainer({
    listingService: listingsContainer.listingService,
    // A restaurant reservation must fall inside the published hours.
    openingHoursService: listingsContainer.openingHoursService,
    permissionResolver,
    auditLogger,
    eventBus,
  });
  // Publication readiness needs the listing's active bookable units (the
  // unit rule and, Phase A1, the standing-price rule) — late-bound (not a
  // constructor dependency) because AvailabilityService already depends on
  // ListingService above; the reverse import would be circular
  // (BACKEND_ARCHITECTURE.md §4).
  listingsContainer.listingService.setBookableUnitReader(
    (listingId, connection) =>
      availabilityContainer.availabilityService.listUnitsForReadiness(
        listingId,
        connection,
      ),
  );
  // Sprint 10: Booking-Holds/Bookings depend on Availability's (and,
  // for Bookings, Listings') public Service interfaces only — never a
  // second Repository over bookable_units/availability_calendar/
  // reservation_holds/listings (BACKEND_ARCHITECTURE.md §4).
  const bookingHoldsContainer = createBookingHoldsContainer({
    availabilityService: availabilityContainer.availabilityService,
    eventBus,
  });
  // Moved ahead of Bookings (Partners has no dependency on any other
  // module's Service, so this ordering is free) — Bookings needs
  // Partners' public `getOwnerUserId` to resolve who a customer can
  // message about a booking (Phase 14.9's "message the partner about
  // this booking" entry point).
  // P1.4 (Master Roadmap): also depends on Users' public Service
  // interface (`userService`) — resolving the accepting user's email
  // against an invitation, never a second Repository over `users`
  // (BACKEND_ARCHITECTURE.md §4), same cross-module rule as Auth above.
  const partnersContainer = createPartnersContainer({
    permissionResolver,
    auditLogger,
    eventBus,
    userService: usersContainer.userService,
  });
  // Sprint F (Manager Workspace + Analytics): depends on Partners' and
  // Users' public Service interfaces only (existence/role validation on
  // assignment) — never a second Repository over either module's own
  // tables (BACKEND_ARCHITECTURE.md §4). The actual authorization
  // boundary Managers rely on (ListingService's/BookingService's
  // `isManagerAssignedToPartner` check) lives directly in those two
  // services, not here — this container only wires the Admin-management
  // and Manager-self-service HTTP surface.
  const managersContainer = createManagersContainer({
    partnerService: partnersContainer.partnerService,
    partnerDashboardService: partnersContainer.partnerDashboardService,
    userService: usersContainer.userService,
    permissionResolver,
    auditLogger,
    eventBus,
  });
  const bookingsContainer = createBookingsContainer({
    availabilityService: availabilityContainer.availabilityService,
    listingService: listingsContainer.listingService,
    partnerService: partnersContainer.partnerService,
    // Pass 8: server-side-only FX snapshot resolution at booking creation
    // (brief §30 — a client-supplied FX rate is never trusted).
    exchangeRateService: fxContainer.exchangeRateService,
    restaurantMenuService: listingsContainer.restaurantMenuService,
    listingCatalogService: listingsContainer.listingCatalogService,
    permissionResolver,
    auditLogger,
    eventBus,
  });
  // Phase 12 (Product Polish): Reviews/Favorites depend on Bookings'/
  // Listings' public Service interfaces only — never a second Repository
  // over `bookings`/`listings` (BACKEND_ARCHITECTURE.md §4).
  const reviewsContainer = createReviewsContainer({
    bookingService: bookingsContainer.bookingService,
    listingService: listingsContainer.listingService,
    permissionResolver,
    auditLogger,
    eventBus,
  });
  const favoritesContainer = createFavoritesContainer({
    listingService: listingsContainer.listingService,
    eventBus,
  });
  // Step A2 (Engagement Analytics): depends on Listings'/Partners'/
  // Advertising's public Service interfaces only, for server-side target
  // resolution — never a second Repository over `listings`/`partners`/
  // `advertisements` (BACKEND_ARCHITECTURE.md §4). Step A5 (Partner
  // Analytics Read API) added a `favoriteService` dependency too (current
  // net-saves count), which is why this container's construction moved
  // here — after Favorites, not immediately after Advertising/Partners
  // like it originally was — rather than earlier where `favoritesContainer`
  // doesn't exist yet. Nothing between the old and new construction points
  // ever read `engagementAnalyticsContainer`, so this reordering changes
  // nothing else.
  const engagementAnalyticsContainer = createEngagementAnalyticsContainer({
    listingService: listingsContainer.listingService,
    partnerService: partnersContainer.partnerService,
    advertisementService: advertisingContainer.advertisementService,
    favoriteService: favoritesContainer.favoriteService,
  });
  // Step A2: the ONLY place this module subscribes to another module's
  // domain events, same established rule `notificationListener.js`/
  // `aiListener.js` already follow.
  registerEngagementAnalyticsListeners({
    eventBus,
    engagementAnalyticsService:
      engagementAnalyticsContainer.engagementAnalyticsService,
  });
  // Phase 13 (Notifications): depends on Users' public Service interface
  // (announcement audience resolution), Managers' (who is assigned to a
  // company now) and Partners' (where a company stands now) — never a second
  // Repository over their tables (BACKEND_ARCHITECTURE.md §4).
  const notificationsContainer = createNotificationsContainer({
    userService: usersContainer.userService,
    partnerService: partnersContainer.partnerService,
    managerService: managersContainer.managerService,
    auditLogger,
    emailOutboxService,
  });
  // Phase 14 (Messaging): no dependency on any other module's Service —
  // participants are just user ids, resolved from the request body.
  const messagingContainer = createMessagingContainer({
    permissionResolver,
    auditLogger,
    eventBus,
    bookingService: bookingsContainer.bookingService,
    listingService: listingsContainer.listingService,
    partnerService: partnersContainer.partnerService,
    userService: usersContainer.userService,
  });
  // Phase 13 (Notifications): the ONLY place this module subscribes to
  // another module's domain events — business services above publish,
  // they never call `notificationService` directly.
  registerNotificationListeners({
    eventBus,
    notificationService: notificationsContainer.notificationService,
    partnerService: partnersContainer.partnerService,
    conversationService: messagingContainer.conversationService,
    // P1.5 (Master Roadmap): moderator/admin audience resolution for
    // REVIEW_REPORTED — same `usersContainer.userService` every other
    // cross-module listener dependency already reuses.
    userService: usersContainer.userService,
  });
  registerManagerBookingListener({
    eventBus,
    notificationService: notificationsContainer.notificationService,
    partnerService: partnersContainer.partnerService,
    managerService: managersContainer.managerService,
  });
  registerManagerAssignmentListener({
    eventBus,
    notificationService: notificationsContainer.notificationService,
    managerService: managersContainer.managerService,
  });
  // Phase 15 (AI Platform): depends on Bookings'/Listings' public Service
  // interfaces only (memory-affinity resolution in aiListener.js) — never
  // a second Repository over `bookings`/`listings`.
  const aiContainer = createAiContainer({
    permissionResolver,
    auditLogger,
    searchService: searchContainer.searchService,
    listingService: listingsContainer.listingService,
    bookingService: bookingsContainer.bookingService,
  });
  // Phase 15: the second place this module subscribes to another
  // module's domain events (after Notifications) — AI is a subscriber
  // only, it never publishes.
  registerAiListeners({
    eventBus,
    aiMemoryService: aiContainer.aiMemoryService,
    bookingService: bookingsContainer.bookingService,
    listingService: listingsContainer.listingService,
  });
  // Phase 16 (Payment Infrastructure): depends on Bookings' public
  // Service interface only (`recordPaymentOutcome`, `getBooking`) — never
  // a second Repository over `bookings`, same cross-module rule every
  // other module above already follows.
  const paymentsContainer = createPaymentsContainer({
    bookingService: bookingsContainer.bookingService,
    permissionResolver,
    auditLogger,
    eventBus,
  });
  // P0.2 (Master Roadmap): the reverse dependency Bookings' own
  // constructor can't take directly, since Payments is constructed AFTER
  // Bookings (it needs bookingService itself, just above) — same
  // "construct both, then wire the late half via a setter" pattern
  // `availability/module.container.js`'s `setAvailabilityService` already
  // establishes for an identical ordering constraint.
  bookingsContainer.bookingService.setPaymentService(
    paymentsContainer.paymentService,
  );
  const adminContainer = createAdminContainer({
    permissionResolver,
    auditLogger,
  });
  const cmsContainer = createCmsContainer({ permissionResolver, auditLogger });
  // Sprint G (public Contact form): no dependency on any other module's
  // Service — a contact inquiry is self-contained.
  const contactContainer = createContactContainer({
    permissionResolver,
    auditLogger,
    eventBus,
  });
  // Sprint H (Blog + Marketing/SMM CMS): depends on Users' public
  // Service interface only (Marketing role assignment, spec §17) —
  // never a second Repository over `users`.
  const blogContainer = createBlogContainer({
    permissionResolver,
    auditLogger,
    userService: usersContainer.userService,
  });

  router.use(
    '/auth',
    createAuthRoutes({
      authController: authContainer.authController,
      twoFactorController: authContainer.twoFactorController,
      sessionController: authContainer.sessionController,
      emailVerificationController: authContainer.emailVerificationController,
      guards,
    }),
  );
  router.use(
    '/users',
    createUserRoutes({ userController: usersContainer.userController, guards }),
  );
  router.use(
    '/listings',
    createListingRoutes({
      listingController: listingsContainer.listingController,
      restaurantMenuController: listingsContainer.restaurantMenuController,
      listingCatalogController: listingsContainer.listingCatalogController,
      openingHoursController: listingsContainer.openingHoursController,
      guards,
    }),
  );
  router.use(
    '/search',
    createSearchRoutes({ searchController: searchContainer.searchController }),
  );
  router.use(
    '/availability',
    createAvailabilityRoutes({
      availabilityController: availabilityContainer.availabilityController,
      guards,
    }),
  );
  router.use(
    '/inventory-connections',
    createInventoryConnectionRoutes({
      inventoryConnectionController:
        availabilityContainer.inventoryConnectionController,
      guards,
    }),
  );
  router.use(
    '/booking-holds',
    createBookingHoldRoutes({
      bookingHoldController: bookingHoldsContainer.bookingHoldController,
      guards,
    }),
  );
  router.use(
    '/bookings',
    createBookingRoutes({
      bookingController: bookingsContainer.bookingController,
      guards,
    }),
  );
  router.use(
    '/partners',
    createPartnerRoutes({
      partnerController: partnersContainer.partnerController,
      partnerStaffController: partnersContainer.partnerStaffController,
      partnerDashboardController: partnersContainer.partnerDashboardController,
      partnerScheduleController: partnersContainer.partnerScheduleController,
      guards,
    }),
  );
  router.use(
    '/admin',
    createAdminRoutes({
      adminController: adminContainer.adminController,
      marketplaceConfigController: adminContainer.marketplaceConfigController,
      auditLogController: adminContainer.auditLogController,
      moderationController: adminContainer.moderationController,
      systemHealthController: adminContainer.systemHealthController,
      settingsController: adminContainer.settingsController,
      guards,
    }),
  );
  router.use(
    '/cms',
    createCmsRoutes({ cmsController: cmsContainer.cmsController, guards }),
  );
  router.use(
    '/reviews',
    createReviewRoutes({
      reviewController: reviewsContainer.reviewController,
      guards,
    }),
  );
  router.use(
    '/favorites',
    createFavoriteRoutes({
      favoriteController: favoritesContainer.favoriteController,
      guards,
    }),
  );
  router.use(
    '/notifications',
    createNotificationRoutes({
      notificationController: notificationsContainer.notificationController,
      guards,
    }),
  );
  router.use(
    '/messaging',
    createMessagingRoutes({
      conversationController: messagingContainer.conversationController,
      messageController: messagingContainer.messageController,
      typingController: messagingContainer.typingController,
      guards,
    }),
  );
  router.use(
    '/payments',
    createPaymentRoutes({
      paymentController: paymentsContainer.paymentController,
      ledgerController: paymentsContainer.ledgerController,
      guards,
    }),
  );
  router.use(
    '/advertising',
    createAdvertisingRoutes({
      advertisementController: advertisingContainer.advertisementController,
      guards,
    }),
  );
  router.use(
    '/managers',
    createManagerRoutes({
      managerController: managersContainer.managerController,
      guards,
    }),
  );
  router.use(
    '/contact',
    createContactRoutes({
      contactController: contactContainer.contactController,
      guards,
    }),
  );
  router.use(
    '/blog',
    createBlogRoutes({
      blogController: blogContainer.blogController,
      guards,
    }),
  );
  router.use('/fx', createFxRoutes({ fxController: fxContainer.fxController }));
  router.use(
    '/analytics',
    createEngagementAnalyticsRoutes({
      engagementAnalyticsController:
        engagementAnalyticsContainer.engagementAnalyticsController,
      partnerAnalyticsController:
        engagementAnalyticsContainer.partnerAnalyticsController,
      guards,
    }),
  );
  router.use(
    '/ai',
    createAiRoutes({
      aiMemoryController: aiContainer.aiMemoryController,
      tripPlannerController: aiContainer.tripPlannerController,
      aiSearchController: aiContainer.aiSearchController,
      assistantController: aiContainer.assistantController,
      recommendationController: aiContainer.recommendationController,
      partnerAiController: aiContainer.partnerAiController,
      moderationController: aiContainer.moderationController,
      aiUsageController: aiContainer.aiUsageController,
      guards,
    }),
  );

  return {
    router,
    // Sprint 10: server.js (the composition root's process-entry
    // counterpart) needs these two Service instances to register the
    // hold-expiry/pending-vendor-SLA scheduled jobs — app.js/tests never
    // read this, they only use `router`.
    availabilityService: availabilityContainer.availabilityService,
    // Phase 17: server.js needs this to register the scheduled inventory
    // reconciliation sweep — same "app.js/tests never read this" rule.
    inventoryConnectionService:
      availabilityContainer.inventoryConnectionService,
    bookingService: bookingsContainer.bookingService,
    // Phase 13: server.js needs these to register the notification
    // delivery worker and the email outbox sweep (and close them on
    // shutdown) — same "app.js never reads this" rule as the two above.
    emailOutboxService,
    notificationDeliveryQueue: notificationsContainer.notificationDeliveryQueue,
    // Phase 01 closure (TD-090): the clean-up of expired personal data.
    expiredDataCleanupService: authContainer.expiredDataCleanupService,
    // Phase 16: server.js needs this to register the local-provider
    // settlement worker (and close its Queue/Worker on shutdown) — same
    // "app.js/tests never read this" rule as the others above.
    paymentService: paymentsContainer.paymentService,
    // Sprint E: server.js needs this to register the advertisement
    // lifecycle sweep — same "app.js/tests never read this" rule.
    advertisementService: advertisingContainer.advertisementService,
    // Sprint H: server.js needs this to register the scheduled-publish
    // sweep — same "app.js/tests never read this" rule.
    blogService: blogContainer.blogService,
    // Listing Lifetime / Renewal, Step B4: server.js needs this to
    // register the hourly listing-expiry sweep — same "app.js/tests
    // never read this" rule as the others above.
    listingService: listingsContainer.listingService,
    // Step A4: server.js needs this to register the daily engagement
    // analytics aggregation + retention sweep — same "app.js/tests never
    // read this" rule as the others above.
    engagementAnalyticsAggregationService:
      engagementAnalyticsContainer.engagementAnalyticsAggregationService,
  };
}
