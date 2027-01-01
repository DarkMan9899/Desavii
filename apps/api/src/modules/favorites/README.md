# Module: favorites

**Domain group:** Engagement
**Specification:** see `BACKEND_ARCHITECTURE.md` Part XI (Module Catalog) for
this module's Purpose, Responsibilities, Public/Internal Services,
Dependencies, Database Tables, Events, Queue Jobs, Transactions, Caching
Rules, Error Strategy, and Validation Strategy.
**Endpoint contract:** see `API_SPECIFICATION.md` for this module's exact
request/response shapes.

## Endpoints (signed-in user, own saved listings only)

- `POST /favorites` and `DELETE /favorites/:listingId`: save and remove; repeating either is harmless.
- `GET /favorites/ids`: ids of all saved listings, for the hearts on cards.
- `GET /favorites?locale=&limit=&cursor=`: each saved listing once, newest first, titled in `locale` (then the default language, then whichever exists). `meta.total` counts all of them. A listing that is not public is left out but stays saved, so it returns when it is published again.

## Folder contents (per BACKEND_ARCHITECTURE.md §2)

- `controllers/` — HTTP-to-Service translation only (Ch. 5)
- `services/` — Application-layer use cases (Ch. 6)
- `repositories/` — database access, implementing Domain-layer ports (Ch. 7)
- `models/` — domain entities (Ch. 8)
- `dto/` — request/response shapes (Ch. 9)
- `validators/` — Layer 2 structural validation (Ch. 10)
- `events/` — domain events this module publishes
- `jobs/` — BullMQ job definitions this module owns (Ch. 36)
