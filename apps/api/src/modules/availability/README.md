# Module: availability

**Domain group:** Booking Engine
**Specification:** see `BACKEND_ARCHITECTURE.md` Part XI (Module Catalog) for
this module's Purpose, Responsibilities, Public/Internal Services,
Dependencies, Database Tables, Events, Queue Jobs, Transactions, Caching
Rules, Error Strategy, and Validation Strategy.
**Endpoint contract:** see `API_SPECIFICATION.md` for this module's exact
request/response shapes.

**Status:** implemented — bookable units, the `availability_calendar`
engine, reservation holds, manual blocks, external reservations, the
inventory ledger and connectors (see `services/availabilityService.js`).

**Step L6.2H4:** the one canonical per-range price (`priceUnitRange` /
`quoteUnitRange`, over `core/domain/unitRangePrice.js`) serves hold quotes,
booking charges and public stay totals. Calendar writes change only the
fields they carry (a price is cleared only by an explicit `null` pair), and
`DELETE /availability/{id}` is refused (`CALENDAR_ENTRY_IN_USE`) while the
inventory ledger shows the date consumed. Hold consume/release/expiry
row-lock their hold rows (`lockActiveByIds`, `lockExpiredByIds`) and require
every locked row deleted. See `API_SPECIFICATION.md` §48, §49.2, §51.4.

**Step L6.3A:** a hotel room's structured details — the sleeping setup
(`bed_configuration`, one integer count per bed type, including extra bed,
child bed and crib), its meal basis (`meal_plan`, migration 0053), size,
bathroom, view and smoking — are `HOTEL_ROOM`-only and enforced server-side
(`bookableUnitFieldApplicability.js`). An omitted field keeps its value, an
explicit `null` clears it. Room comforts are catalog amenities. See
`API_SPECIFICATION.md` §49.1.

**Step L6.3B:** a `HOTEL_ROOM` may opt in to same-day hourly stays (rate,
currency, whole-hour duration range and daily window — migration 0054,
validated on the effective configuration and backed by a DB `CHECK`). Rules
live in `core/domain/hourlyStay.js`. Hourly holds and bookings never change a
date's `quantity_available`: each room is a timed row in
`hourly_inventory_reservations` (`repositories/mysqlHourlyInventoryRepository.js`),
reserved under the date's calendar row lock plus a locking read of the active
rows, released with its hold, transferred to its booking item on conversion
and released on reject/cancel. Every date-level capacity write for a hotel
room (nightly holds, blocks, external reservations, calendar edits) subtracts
the date's busiest hourly hour. See `API_SPECIFICATION.md` §49.3.

**Phase 2.2 — connections:** a connection names the one unit its calendar
fills (`constants/connectionMapping.js`). `connectors/feedErrors.js` is the
only list of reasons a calendar cannot be read; clients get its codes, never
its sentences. A calendar's last day is the checkout day of a room and the
last taken day of everything else, both when read and when shared
(`core/domain/calendarExpansion.js`). The shared calendar contains Desavii
bookings, blocks and reservations, without any guest data.

## Folder contents (per BACKEND_ARCHITECTURE.md §2)

- `controllers/` — HTTP-to-Service translation only (Ch. 5)
- `services/` — Application-layer use cases (Ch. 6)
- `repositories/` — database access, implementing Domain-layer ports (Ch. 7)
- `models/` — domain entities (Ch. 8)
- `dto/` — request/response shapes (Ch. 9)
- `validators/` — Layer 2 structural validation (Ch. 10)
- `events/` — domain events this module publishes
- `jobs/` — BullMQ job definitions this module owns (Ch. 36)
