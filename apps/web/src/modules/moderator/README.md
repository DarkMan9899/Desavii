# Module: moderator

The pages of the Moderator Workspace (`/:locale/moderator`): what waits for a
decision, one record read in full with the decision beside it, and what was
decided before.

- `components/ModeratorDashboardContent/` — the queues as they are now, and
  apart from them the decisions of a chosen period (`useDecisionSummary`). It
  opens when both sets of figures are there, so nothing moves while loading.
- `components/ListingQueueContent/`, `CompanyQueueContent/`,
  `ReviewQueueContent/` — the queues. Each opens on what waits, the longest
  waiting first; its filters reach every other record. `ReviewQueueContent`
  is the list of reports too (`isReports`). On a wide screen a review opens
  beside the list, on a narrower one on its own page.
- `components/ListingReviewContent/`, `CompanyReviewContent/`,
  `ReviewDetailContent/` — one record. `CategoryPanels` shows what the
  listing's category adds: units, menu in every language, catalog, opening
  hours. If a part could not be loaded, the page says so before a decision.
- `components/DecisionHistoryContent/` — decisions about every subject, by
  whom, when and why.
- `components/shared/` — `DecisionLayout` (the record, and the decision that
  stays in view), `NextWaiting`, `RecordDecisions`, `DecisionResult`.

The decisions themselves are not here. The rules for which decision a record
allows, their dialogs and their error handling belong to `modules/admin`
(`useListingModeration`, `useApplicationReview`, `useReviewModeration`), which
the Admin Workspace uses as well. Every decision sends the version of the
record that was read, so a colleague's decision is never overwritten; after
one, all counts and lists are asked for again (`useDecisionRefresh`).

The menu and its permissions are in `layouts/moderatorNavigation.js`. The
server decides on every request.

Not here, because later phases of the roadmap own them: assigning records to
a moderator, priorities, comments on single fields, comparing versions and
partial approval.
