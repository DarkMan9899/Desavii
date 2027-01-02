# Module: partner

**Specification:** see `FRONTEND_ARCHITECTURE.md` Chapter 6 (Feature
Module Architecture) for this module's dependency rules, and the
corresponding `API_SPECIFICATION.md` module for the endpoints it will
consume.

**Status:** every page of the Partner Workspace; the pages about one company's
work also serve the Manager and, for daily operations, the Employee Workspace
(`routes/companyPages.jsx`). The shell around the pages (header, menu, search,
themes) is in `src/layouts/`; the parts the pages are
built from are in `src/components/workspace/`, shared with Admin.

## The company in use

- The company is never part of an address. `PartnerCompanySwitcher` in the
  header changes it, and `PartnerLayout` remounts the pages, so nothing of
  the previous company can stay on screen.
- `PartnerCompanyContext` names the company on every page.
- A link to a booking or a listing of another of the person's companies opens
  it in that company (`hooks/useAlignActiveCompany.js`,
  `guards/AlignListingCompany.jsx`). A record of a company the person does not
  belong to is refused.
- Build addresses with `hooks/usePartnerHref.js`: it keeps a link in the
  workspace the page is open in.

## How a page is built

- `components/shared/PartnerPage.jsx` — title, breadcrumbs, page actions.
  While a record is loading, its page is another `PartnerPage` with a `key` of
  its own, so the record replaces it and nothing is pushed down.
- `components/PartnerListingPage/` — the frame of every page of one listing
  (overview, edit, units, menu or services, opening hours): its name, status
  and the way between its pages. `listingPages.js` says which of them a
  listing type has.
- `components/shared/WizardSheet.jsx` — holds the shared listing wizard of
  `modules/listings` in the workspace's own surface.
- `hooks/useCompanyBookingActions.jsx` and `hooks/useCompanyListingActions.jsx`
  — what can be done with a booking or a listing in its state, for lists and
  detail pages alike. Confirming a request takes one press; everything that
  cannot be undone asks first.
- `components/PartnerProfilePageContent/` — the public page of the company, in
  three languages. `RegisteredCompany` shows its owner the registered legal
  name, to read only.
- `components/shared/AnswerDeadline.jsx` — until when a request can be
  answered.
- `components/PartnerCalendarPageContent/` — month, week and day of one unit;
  a unit with hours is drawn by the hour. Actions on chosen days are in
  `useDateActions.js`, their dialogs in `dialogs/`.

What a company role may not do is not rendered and not requested
(`modules/availability`, `usePartnerCapability`). This is for clarity only:
the server decides.

Tests render a page with `tests/renderPartnerPage.jsx`: the real queries over
faked `src/api/*` modules, as a chosen company role and in a chosen workspace.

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
