# Module: manager

The pages of the Manager Workspace that are about every company assigned to
the manager at once. The daily work of one company (bookings, calendar,
listings, reviews, analytics, promotions) uses the pages of `modules/partner`
in this workspace's own menu and addresses: see `routes/companyPages.jsx`.

- `components/ManagerDashboardContent/` — the overview: figures over all
  assigned companies, the requests that wait longest, a table of the
  companies, and below it the day of the company selected in the header.
  What covers all companies and what covers one always says so.
- `components/AssignedCompaniesPageContent/` — a card for each company with
  the way into its pages. `hooks/useOpenCompany` (`modules/partner`) selects
  the company first, then opens the page.
- `components/BookingsByCompanyPageContent/` — bookings received in a period,
  by company, status and listing.
- `components/ManagerCompanyContext.jsx` — names the selected company on every
  page about one company.

Data comes from `modules/managers` (`/managers/mine/*`). A manager without
companies is told so (`guards/RequireAssignedCompany.jsx`); messages and
notifications, which are personal, stay open.

A company's profile, staff, connections and AI spending belong to its owner
and have no page here. The server decides on every request.
