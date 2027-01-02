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

**Phase 03.1 — company standing:** guests see a company and its listings, and
can book them, only while it is approved and not suspended. The rule is
`core/domain/companyStanding.js`; `repositories/companyStandingSql.js` is the
same rule for SQL, and every public query uses it. Suspending and restoring is
only for an approved company (`409 COMPANY_NOT_APPROVED`), and an approval does
not lift a suspension, so neither decision can stand in for the other. None of
them changes the status of a listing or of a booking. `GET /partners/mine`
keeps a company whose approval was withdrawn: its people still serve its
bookings. See `API_SPECIFICATION.md` §30.

**Phase 03.2 — preparation before the approval (D06):** an application is the
company itself, not a copy of it: the same `partners` row, with its owner as
the first member, from the first draft on. So while it is a draft, waits for a
decision or was returned, its people have the
workspace with the rights of their company role, and an approval changes only
the company's status: no new company, no new member, no role, no listing. In
`GET /partners/mine` such a company comes after those that were approved once,
so that it never becomes the one a workspace opens first. A change of the
description counts as a change of the company, so a decision made on the older
text is refused like any other.

**Phase 03.3 — several companies (D02):** a person owns any number of
companies, each with its own application, and there is no limit to them.
Creating one locks its owner's user row first, editing and sending one lock
the company's, so requests at the same moment wait for each other: the same
name twice, while neither was decided, is `409 COMPANY_APPLICATION_EXISTS`,
and one application is sent once. A rejected company keeps its workspace, is corrected
and is sent again as the same row; only `verification_status` changes, so a
suspension (`moderation_status`) stays. The reason of a rejection is
`review_note`, which only the owner reads.
Descriptions are stored per language (`descriptions`), and readers of a
language without one are shown another (`DISPLAYED_DESCRIPTION`), which is
never stored.

**Phase 03.4 — reasons and notices:** a rejection, a request for corrections
and a suspension need a reason for the owner (`reviewNote`). The first two are
kept in `review_note`; the reason of a suspension is read from its entry in
the audit log, and only while the company is suspended, so it needs no column
and cannot outlive the suspension. There is no field for internal notes: what
a reviewer writes here is read by the owner. The event of a decision is
published after its transaction has committed, and repeating the decision a
company already has is `409 DECISION_ALREADY_MADE`. Who is told what is in the
README of the `notifications` module.

**Phase 03.5 — invitations of people who work here already:** neither the owner
nor an active employee can be invited to their own company
(`409 ALREADY_STAFF_MEMBER`); who left can. Inviting and accepting both lock the
company's row, so at the same moment one of them waits and sees the other's
result. The Admin list also finds a company by its legal name; `%` and `_` in
the searched text are plain characters
(`infrastructure/database/containsPattern.js`).

## Folder contents (per BACKEND_ARCHITECTURE.md §2)

- `controllers/` — HTTP-to-Service translation only (Ch. 5)
- `services/` — Application-layer use cases (Ch. 6)
- `repositories/` — database access, implementing Domain-layer ports (Ch. 7)
- `models/` — domain entities (Ch. 8)
- `dto/` — request/response shapes (Ch. 9)
- `validators/` — Layer 2 structural validation (Ch. 10)
- `events/` — domain events this module publishes
- `jobs/` — BullMQ job definitions this module owns (Ch. 36)
