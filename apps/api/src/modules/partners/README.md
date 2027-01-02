# Module: partners

**Domain group:** Identity & Access
**Specification:** see `BACKEND_ARCHITECTURE.md` Part XI (Module Catalog) for
this module's Purpose, Responsibilities, Public/Internal Services,
Dependencies, Database Tables, Events, Queue Jobs, Transactions, Caching
Rules, Error Strategy, and Validation Strategy.
**Endpoint contract:** see `API_SPECIFICATION.md` for this module's exact
request/response shapes.

**Status:** implemented — applications and their verification, company
profiles, staff and invitations, and the company dashboard.

**Phase 2.2 — company dashboard:** `GET /partners/{id}/dashboard`
(`services/partnerDashboardService.js`, `repositories/
mysqlPartnerDashboardRepository.js`). Each block is read only when the
caller's company role has its capability; otherwise it is `null`, never `0`.
The period comes from `core/domain/dashboardPeriod.js`, shared with the admin
dashboard. See `API_SPECIFICATION.md` §30.

**Phase 2.3 — several companies at once:** `getCompaniesOverview` answers the
same questions for a list of companies in one set of queries. It checks no
rights: the `managers` module calls it with the companies assigned to the
person who asks.

**Phase 2.4 — decisions about a company:** the row is locked, so two decisions
happen one after the other, and one made on an older version than the current
is refused (`core/domain/decisionGuard.js`). Decision and audit record are one
transaction.

**Phase 2.5 — a day of a company:** `GET /partners/{id}/schedule` and
`GET /partners/{id}/booking-changes` (`services/partnerScheduleService.js`,
`repositories/mysqlPartnerScheduleRepository.js`): who starts, stays and ends
on a day, and which bookings changed in the last seven days. Both need
`VIEW_BOOKINGS` and only read. They carry no price.

## Folder contents (per BACKEND_ARCHITECTURE.md §2)

- `controllers/` — HTTP-to-Service translation only (Ch. 5)
- `services/` — Application-layer use cases (Ch. 6)
- `repositories/` — database access, implementing Domain-layer ports (Ch. 7)
- `models/` — domain entities (Ch. 8)
- `dto/` — request/response shapes (Ch. 9)
- `validators/` — Layer 2 structural validation (Ch. 10)
- `events/` — domain events this module publishes
- `jobs/` — BullMQ job definitions this module owns (Ch. 36)
