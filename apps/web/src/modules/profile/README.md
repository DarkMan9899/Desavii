# Module: profile

**Specification:** see `FRONTEND_ARCHITECTURE.md` Chapter 6 (Feature
Module Architecture) for this module's dependency rules, and the
corresponding `API_SPECIFICATION.md` module for the endpoints it will
consume.

## What it does

The account's own pages, all behind `RequireAuth`:

- `/:locale/account` — `DashboardOverviewContent`: the nearest confirmed trip,
  requests still waiting for an answer (apart: they are not reservations),
  later trips, booking news, conversations and saved places. Each part comes
  from the module that owns it and fails on its own.
  What stands below the trips is asked for at once but shown only when the
  trips are known, so nothing jumps down; a stay already under way is
  called the current trip, not the next one.
- `/:locale/account/profile` — `ProfilePageContent`: photo, name, phone,
  language and currency. The email address is shown, not edited: changing it
  needs a flow of its own that does not exist yet (TD-098).
- `/:locale/account/security` — `SecurityPageContent`: password, two-factor
  authentication and active sessions (the panels of the `auth` module).
- `/:locale/account/settings` — `SettingsPageContent`: which notifications to
  get, and where to ask for the account to be closed; there is no endpoint
  to close it.

`AccountSettings` is the same security and preferences on one page, for the
staff workspaces.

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
