# Module: reviews

**Domain group:** Engagement
**Specification:** see `BACKEND_ARCHITECTURE.md` Part XI (Module Catalog) for
this module's Purpose, Responsibilities, Public/Internal Services,
Dependencies, Database Tables, Events, Queue Jobs, Transactions, Caching
Rules, Error Strategy, and Validation Strategy.
**Endpoint contract:** see `API_SPECIFICATION.md` for this module's exact
request/response shapes.

**Status:** implemented — reviews of completed bookings, their moderation and
reports, and the company's replies.

**Phase 2.2 — a company's reviews:** `GET /reviews/company` lists what
travelers see, for those who may answer (`RESPOND_TO_REVIEWS`), with the
company's rating and how many reviews still wait for a reply. See
`API_SPECIFICATION.md` §54.

**Phase 2.6 — own reviews:** `GET /reviews/mine` lists what the signed-in person
wrote, with its moderation status and the booking it is about.

**Phase 2.4 — decisions:** an approval or a rejection closes the review's open
reports, also when it only confirms the status the review has. The row is
locked, and a decision made on an older version than the current one is
refused (`core/domain/decisionGuard.js`). `API_SPECIFICATION.md` §68.

**Phase 03.1 — a listing's reviews:** `GET /reviews?listingId=` answers
whoever may open the listing, and `404` everybody else.

## Folder contents (per BACKEND_ARCHITECTURE.md §2)

- `controllers/` — HTTP-to-Service translation only (Ch. 5)
- `services/` — Application-layer use cases (Ch. 6)
- `repositories/` — database access, implementing Domain-layer ports (Ch. 7)
- `models/` — domain entities (Ch. 8)
- `dto/` — request/response shapes (Ch. 9)
- `validators/` — Layer 2 structural validation (Ch. 10)
- `events/` — domain events this module publishes
- `jobs/` — BullMQ job definitions this module owns (Ch. 36)
