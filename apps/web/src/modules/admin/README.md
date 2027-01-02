# Module: admin

**Specification:** see `FRONTEND_ARCHITECTURE.md` Chapter 6 (Feature
Module Architecture) for this module's dependency rules, and the
corresponding `API_SPECIFICATION.md` module for the endpoints it will
consume.

**Status:** every page of the Admin Workspace except Messages and the
Notification list, which are shared with other workspaces. The shell
around the pages (header, menu, search, themes) is shared with the Partner
Workspace: `src/layouts/WorkspaceShell.jsx`.

## How a page is built

Pages are put together from `components/shared/`, so they look and behave
alike. Most of them hand over to `src/components/workspace/`, which the
Partner Workspace uses too, so a change there shows in both. Start there
before writing anything new:

- `AdminPage` — title, one-line description, breadcrumbs, page actions.
- `AdminFilters` with `AdminSearchField`, `AdminFilterSelect`,
  `AdminDateRangeField`, `AdminSortSelect` — one row; folded behind a
  "Filters" button on a phone. The filters live in the address
  (`useAdminListFilters`), so a link, a reload and "Back" keep them.
- `AdminTable` — loading, empty and error states, "Load more", row
  actions pinned to the end of the row.
- `AdminPanel`, `DetailColumns`, `DetailList`, `Timeline` — a record's page;
  `AdminRecordFallback` while the record is loading, missing or failed.
- `FormDialog`, `ReasonDialog`, `RecordPickerDialog`, `UserPickerDialog` —
  a dialog keeps what was typed and shows the error inside when the
  server refuses.
- `AdminStatusBadge` with `utils/adminStatus.js` — one table says which
  color and which words a status has.
- `useReviewModeration` — the decisions about a review, for the Admin and the
  Moderator Workspace. A review with open reports can also stay as it is,
  which closes them.
- `AdminListingModerationPageContent/CompanyScope.jsx` — names the company when
  the list shows only its listings (`partnerId` in the address, from "View
  listings" on a company) and leads back to all.
- `useAdminAction` — asks first when an action needs it, runs it, reports
  the result.

A button or link that the person's permissions do not allow is not
rendered, and nothing is requested for it. This is for clarity only: the
server decides.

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
