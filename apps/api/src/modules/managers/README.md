# Module: managers

**Domain group:** Identity & Access

The platform's `MANAGER` role: which companies an administrator assigned to a
manager, and what the manager sees of all of them together.

- Assignment (`/managers/admin`, administrators) — `manager_companies`; an ended
  assignment keeps its row with `deleted_at`.
- `GET /managers/admin/:userId` — one manager: their companies, how many
  bookings these received, and the listings the manager created. The bookings
  are counted by the calculation behind `/managers/mine/analytics`, so the
  administrator and the manager read the same number. Deleted records and
  ended assignments are never counted, here and in the list of managers.
- `GET /managers/mine/companies` — the caller's companies.
- `GET /managers/mine/dashboard` — today in each of them. The figures come
  from `getCompaniesOverview` of the `partners` module, so a company reads the
  same here and on its own dashboard.
- `GET /managers/mine/analytics` — bookings received, with filters. A company
  outside the caller's assignments answers `404`.

Other modules ask `getActiveManagersOfCompany` whom to tell about a company;
`notifications` uses it for bookings. A new assignment is published as
`manager.company_assigned` once it is stored, and the Manager is told of it.
Of several equal requests at once one assigns; the others are
`409 ALREADY_ASSIGNED`.

The list of companies is read from the database for every request and never
taken from the client. What a manager may do inside a company is decided by
`resolveCompanyRole` (`core/domain`): an assigned manager acts as the
company's Manager. See `API_SPECIFICATION.md` §30.
