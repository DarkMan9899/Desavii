# Module: bookings

**Specification:** see `FRONTEND_ARCHITECTURE.md` Chapter 6 (Feature
Module Architecture) for this module's dependency rules, and the
corresponding `API_SPECIFICATION.md` module for the endpoints it will
consume.

**The customer's own bookings (Phase 2.6).** `BookingsPageContent`
(`/:locale/account/bookings`) lists them in four groups — awaiting an answer,
upcoming, past, not confirmed or cancelled — with the group, status and order
in the address; the groups are the API's (`constants/customerBookings.js`).
Each is a `BookingTicket`: a request nobody has answered is drawn as an
outline, a reservation is not, so the two are never mistaken for each other.
`BookingDetailPageContent` (`/:locale/account/bookings/:id`) is one booking of
any category: where it stands in words, the days, what was booked
(`utils/bookingItemRows.js`, also used by the workspaces), the place and its
rules, the price recorded at booking time, its history, and what can be done:
write to the company, and cancel a confirmed reservation. A request can not
be withdrawn; `bookingStatusTransitions.js` in the API has no such step.

**Checkout.** `BookingCheckoutPageContent` (`/:locale/booking/checkout`)
converts an active reservation hold (created by `modules/listings`'
`ListingReservationWidget`) into a real, `PENDING_VENDOR` booking via `POST
/bookings`. This is the MVP "request to book, pay at property" model —
see `apps/api/src/infrastructure/database/migrations/0008_bookings.up.sql`'s
own header comment for why there is no online payment/checkout step yet.

## Folder contents (per FRONTEND_ARCHITECTURE.md §3.2 / §6.2)

- `components/` — module-owned UI, composing `@desavii/ui` primitives
- `hooks/` — module-specific custom hooks
- `queries/` — React Query query definitions (Ch. 14)
- `mutations/` — React Query mutation definitions (Ch. 14)
- `schemas/` — React Hook Form validation schemas (Ch. 15)
- `utils/` — module-specific pure helpers
- `constants/` — module-specific enums/constants
- `index.js` — this module's public export surface (Ch. 6.2) — the ONLY
  entry point other modules may import from (Ch. 6.3's cross-module rule)
