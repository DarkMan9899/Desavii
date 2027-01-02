# Module: admin

**Domain group:** Platform
**Specification:** see `BACKEND_ARCHITECTURE.md` Part XI (Module Catalog) for
this module's Purpose, Responsibilities, Public/Internal Services,
Dependencies, Database Tables, Events, Queue Jobs, Transactions, Caching
Rules, Error Strategy, and Validation Strategy.
**Endpoint contract:** see `API_SPECIFICATION.md` for this module's exact
request/response shapes.

**Status:** `GET /admin/dashboard` reports the marketplace now (totals and
waiting work) and one period of business days against the days before it,
from the existing tables. `AdminService` decides by the caller's
permissions which parts are read at all; the DTO gives `null` for the
rest. A waiting count uses the same condition as the list it leads to, so
the two always agree. Every route in this module
requires one of the four admin-area roles (ADMIN/SUPER_ADMIN/MODERATOR/
SUPPORT) via `requireRole`. Audit-log reads, system health, and
settings/feature-flags live here too — per-entity admin
actions (suspend a user, verify a partner, moderate a listing) live in
their own existing modules instead, never duplicated here.

**Moderation overview (Phase 2.4):** `ModerationService` reads how much waits
for a decision and the decisions already made, for the Moderator Workspace.
Decisions come from `audit_logs`, limited to moderation actions the reader's
role takes part in and without network addresses, so they do not need
`audit.view`. See `API_SPECIFICATION.md` §68.

## Folder contents (per BACKEND_ARCHITECTURE.md §2)

- `controllers/` — HTTP-to-Service translation only (Ch. 5)
- `services/` — Application-layer use cases (Ch. 6)
- `repositories/` — database access, implementing Domain-layer ports (Ch. 7)
- `models/` — domain entities (Ch. 8)
- `dto/` — request/response shapes (Ch. 9)
- `validators/` — Layer 2 structural validation (Ch. 10)
- `events/` — domain events this module publishes
- `jobs/` — BullMQ job definitions this module owns (Ch. 36)
