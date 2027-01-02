# Module: listings

**Domain group:** Catalog
**Specification:** see `BACKEND_ARCHITECTURE.md` Part XI (Module Catalog) for
this module's Purpose, Responsibilities, Public/Internal Services,
Dependencies, Database Tables, Events, Queue Jobs, Transactions, Caching
Rules, Error Strategy, and Validation Strategy.
**Endpoint contract:** see `API_SPECIFICATION.md` for this module's exact
request/response shapes.

**Sprint 1 status:** folder scaffold only. No controllers, services,
repositories, or business logic exist yet — this module is implemented in
a future sprint per the project roadmap.

**Phase 03.1 — the company counts too:** a listing is public and bookable only
while its company is active (`listingVisibilitySql.js`, `isPubliclyVisible`,
`assertBookable`). Publishing, approving and reviving a listing of a company
that is not active is `409 COMPANY_NOT_ACTIVE`; returning it, unpublishing it
and extending a running publication stay possible. The listing keeps its own
status, so it is public again when the company is.

**Phase 03.2 — drafts before the approval (D06):** a company that is not
approved yet, or was rejected (Phase 03.3), creates and edits listings and
sends them for review like any other. They cannot be approved or published until the company is active, and
the company's approval publishes none of them.

## Folder contents (per BACKEND_ARCHITECTURE.md §2)

- `controllers/` — HTTP-to-Service translation only (Ch. 5)
- `services/` — Application-layer use cases (Ch. 6)
- `repositories/` — database access, implementing Domain-layer ports (Ch. 7)
- `models/` — domain entities (Ch. 8)
- `dto/` — request/response shapes (Ch. 9)
- `validators/` — Layer 2 structural validation (Ch. 10)
- `events/` — domain events this module publishes
- `jobs/` — BullMQ job definitions this module owns (Ch. 36)
