# Module: notifications

**Domain group:** Engagement
**Specification:** see `BACKEND_ARCHITECTURE.md` Part XI (Module Catalog) for
this module's Purpose, Responsibilities, Public/Internal Services,
Dependencies, Database Tables, Events, Queue Jobs, Transactions, Caching
Rules, Error Strategy, and Validation Strategy.
**Endpoint contract:** see `API_SPECIFICATION.md` for this module's exact
request/response shapes.

**Phase 13 status:** implemented — the Notifications Center. This module
is a **subscriber**, not a callee: business modules never call it
directly, they publish domain events (`src/core/events/`) that this
module's `events/notificationListener.js` reacts to. Delivery channels
(In-App, Email now; Push/SMS/Webhook reserved for later) are adapters
behind a channel interface (`channels/`) — the rest of this module never
knows which channel(s) fired.

No rendered title/body text is ever stored — `event_type` + a structured
`payload` JSON only, per this codebase's established rule that i18n owns
every user-facing label (Phase 4.2).

## Folder contents (per BACKEND_ARCHITECTURE.md §2)

- `controllers/` — HTTP-to-Service translation only (Ch. 5)
- `services/` — Application-layer use cases (Ch. 6): `NotificationService`,
  `NotificationPreferenceService`, `NotificationDeliveryService`,
  `EmailOutboxService`
- `repositories/` — database access (Ch. 7): `notifications`/
  `notification_preferences` (migration 0021)
- `dto/` — request/response shapes (Ch. 9)
- `validators/` — Layer 2 structural validation (Ch. 10)
- `events/` — `notificationListener.js` and, for what platform Managers are
  told, `managerBookingListener.js` and `managerAssignmentListener.js`: this
  module's `DomainEventBus`
  subscriber registrations — the only place this module reacts to events
  published elsewhere
- `channels/` — delivery-channel adapters (`emailChannelAdapter.js` port +
  `consoleEmailProvider.js` default implementation, swappable for a real
  provider later with zero business-logic change)
- `jobs/` — `notificationDeliveryQueue.js`, the BullMQ queue that sends an
  email at once but off the request's critical path, and
  `emailOutboxSweep.js`, which every minute sends what is due again
- `cli/` — `verifyEmailDelivery.js`, one controlled test message

## What an email says

`channels/emailTemplates.js` and `channels/operationalEmailTemplates.js` hold
one text per event in EN, HY and RU. An email names its subject and links to
the recipient's own page of it: a new booking and a cancellation by the
customer go to the partner owner (`/partner/bookings/:id`), the other booking
emails to the customer (`/account/bookings/:id`). The title of a listing is
looked up when the email is made, in the recipient's language. A new
subscription in `events/notificationListener.js` needs a text here;
`notificationEmails.test.js` fails without one.

A new booking (`PENDING_VENDOR`) sends two emails, from two events:
`booking.created` to the partner owner, who has to answer, and
`booking.requested` to the customer. The second one says that the request was
received and is **not a confirmed reservation yet**, and lists the listing, the
booking number, dates, times, number of people or units, extras and the total
(`channels/bookingDetailsText.js`). It never holds guest names, contact details
or notes. If the partner has answered before a delayed email could go out, it
is not sent any more; the answer has its own email.

If the partner does not answer within `BOOKING_PENDING_VENDOR_SLA_HOURS`, the
sweep of the bookings module (every quarter hour) expires the request, frees
its dates and publishes `booking.expired`: a notice and an email to the
customer that the booking was **not confirmed**, with the same details but no
price or extras, as nothing is owed. The sweep locks each booking first, so
several API processes expire it, free it and tell the customer only once.

## What platform Managers are told (TD-170)

`events/managerBookingListener.js` tells the Managers assigned to a company
about a new booking request, a confirmation, a rejection, a cancellation and a
request that expired, by the same notices, emails and `BOOKING` preferences as everybody
else. Their payload has `audience: 'manager'`, the company's id and name, the
booking number and the listing, and nothing about the guest. It selects the
texts of `channels/managerBookingEmailTemplates.js` and links to
`/manager/bookings/:id`, where the website selects the booking's company.

- **Who:** `getActiveManagersOfCompany` of the `managers` module, read when the
  event happens: a live assignment, the `MANAGER` role, an account that is not
  blocked. It is read again before an email leaves, so someone removed
  meanwhile does not get it (`OBSOLETE`), and neither does anyone get "awaiting
  confirmation" about a request that has been answered.
- **Once per person:** not about their own action, and not when they are told
  of the same event as the guest or as the company's owner. The unique key on
  event and recipient stands behind that rule.
- The owner and the guest are told exactly as without Managers.

## What is told about a company (Phase 03.4)

The owner is told of five decisions (`core/domain/companyDecisions.js`):
approved, rejected, corrections requested, suspended and restored. Notice and
email name the company, give the reason when there is one and lead to that
company: to its application when it has to be corrected, otherwise to the
workspace, with `?company=<id>`. The texts are in
`channels/companyEmailTemplates.js`. They follow the `PARTNER` preferences.

Except one (Phase 03.5): the email of a suspension is sent even when emails
about the company are off, because the company can take no new bookings until
its owner acts. `core/domain/essentialEmails.js` names such events, and
`NotificationDeliveryService` asks it before the preference. Everything after
that is the same: one email per decision, retried when the provider fails, and
not sent when the company was restored or changed its owner meanwhile.

A platform Manager is told of a company newly assigned to them
(`manager.company_assigned`), with a link to it in the Manager Workspace.

Everything is checked again before an email leaves, and it is not sent
(`OBSOLETE`) when:

- the company is no longer in the status the email speaks of, or the same
  decision was made again later with another reason;
- the recipient no longer owns the company, or the Manager is no longer
  assigned to it, lost the role or is blocked;
- the same assignment was announced again after a removal.

The notices in the app stay, as the history of what happened.

## Emails are not lost (TD-096)

`EmailOutboxService` keeps every email it owes in `email_outbox` (migration 0062) until the provider accepts it or it is no longer worth sending. Auth
uses it too, for password-reset links and security notices. A new kind of
email needs an entry in `core/domain/emailKind.js` and a composer registered
with `registerComposer`; the table must never hold a link, a token or another
secret. Behaviour in an outage: `OPERATIONS_ENVIRONMENT_CONFIGURATION.md` §4.1.
