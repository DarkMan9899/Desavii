# Module: employee

The pages of the Employee Workspace (`/:locale/employee`): the working day of
somebody who is an Employee of a company. An Employee answers requests, looks
after guests and keeps the calendar; what the company sells, earns and who
works there is changed by its Owner and Managers in the Partner Workspace.

- `components/EmployeeDashboardContent/` — the day in the order it is worked
  through: requests that expire without an answer, today's schedule, the next
  bookings, the latest changes, unread notifications.
- `components/EmployeeScheduleContent/` — one day of the company: who starts,
  who ends and who stays. The day is in the address (`?date=`), `DayPicker`
  changes it.
- `components/EmployeeListingContent/` — one listing, to read. The server
  does not say whose a listing is to somebody who may not manage it, so
  `hooks/useCompanyOfListing.js` looks for it in the lists of the person's
  own companies; one that is in none of them is not found.
- `components/EmployeeCompanyContent/` — the company's contact details and
  the colleagues, to read.
- `components/EmployeeAccountContent/` — the account's own settings
  (`modules/profile`).
- `components/shared/ScheduleRows.jsx`, `utils/scheduleRow.js` — a booking on
  a day, in the words of its category: check-in, car pick-up, table, start.

Bookings, one booking, the calendar, messages, notifications and the list of
listings are the pages of `modules/partner`, shared by all three company
workspaces (`routes/companyPages.jsx`). They ask `hasPartnerCapability` what
to offer, never which workspace they are in. Only one thing is left out for
the workspace itself: a booking's payments.

## Who works here

`utils/companyMemberships.js` decides, from the role in each company: an
Owner or a Manager works in the Partner Workspace, everybody else here. A
person can have both, for different companies, and each workspace lists only
its own (`PartnerProvider`, `RequirePartner`, prop `workspace`).

Until Phase 2.5 employees worked in `/partner`. An address of theirs from then
still arrives (`guards/MovedAddress.jsx`, `utils/employeeAddresses.js`); a page
an Employee never could open is refused there as before.

The menu and the capability each entry needs are in
`layouts/employeeNavigation.js`. The server decides on every request.
