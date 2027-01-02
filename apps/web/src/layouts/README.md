# layouts

Chrome shared across a set of pages — header, footer, sidebar,
breadcrumbs, and a content outlet — `FRONTEND_ARCHITECTURE.md` §3.1/
Chapter 5. Seven named layouts are specified there (`PublicLayout`,
`AuthLayout`, `CustomerAccountLayout`, `PartnerLayout`, `AdminLayout`,
`CheckoutLayout`, `ErrorLayout`); only `PublicLayout` exists so far
(Sprint 1), refactored this sprint to compose the new `AppLayout` shell.

## AppLayout

Generic page-shell primitive — not one of the seven named layouts
itself, but the shared scaffold they all compose from: skip-link,
optional header slot, `<main>` landmark, optional footer slot. §5's own
framing ("Every layout is chrome only... never business logic")
describes exactly this shape, common to all seven; centralizing it here
is what satisfies this sprint's "no duplicated layout logic"
requirement.

**Props:** `header` (node, optional) · `footer` (node, optional) ·
`children` (node, required — the route outlet or other main content) ·
`sidebar` (node, optional — a column beside `<main>` that runs from the
header to the bottom of the window).

**Usage:**

```jsx
import { Outlet } from 'react-router-dom';
import AppLayout from './AppLayout.jsx';
import Header from '../components/Header/Header.jsx';
import Footer from '../components/Footer/Footer.jsx';

export default function PublicLayout() {
  return (
    <AppLayout header={<Header logo="Desavii Armenia" />} footer={<Footer />}>
      <Outlet />
    </AppLayout>
  );
}
```

**Accessibility notes:** renders a real skip-to-content link
(translated via `a11y.skipToContent`) as the very first focusable
element, targeting `<main id="main-content" tabIndex={-1}>` — WCAG 2.4.1
Bypass Blocks. Router-agnostic on purpose (takes `children` rather than
rendering `<Outlet />` itself), so it works as a plain wrapper anywhere,
not only as a route element — the composing layout (e.g. `PublicLayout`)
is the one that knows about react-router.

## WorkspaceShell

The shell of the Admin, Partner, Manager and Moderator Workspaces; its parts are in
`workspace/`. The layouts are loaded on demand (`routes/index.jsx`), so
visitors of the public site do not download them. `AdminLayout`,
`PartnerLayout`, `ManagerLayout` and `ModeratorLayout` give it their sections, account menu and,
for a partner or a manager, the company switcher.

- `adminNavigation.js`, `partnerNavigation.js`, `managerNavigation.js` and
  `moderatorNavigation.js` are the lists of sections:
  group, icon, address, who may open it. The menu, the header's search and the
  "access restricted" page all read them, so a new section is added once.
- `useSidebarState` — the menu is a full column, an icons-only rail (the
  default below 1280 px) or, below 1024 px, a rail with a drawer; on a phone
  only the drawer. The person's choice and the folded groups are remembered
  per workspace; the group of the open page is always unfolded.
- `WorkspaceSearch` — goes to a section, or opens a section's list already
  searched for the typed words (`recordFilters` widens a list that by itself
  shows only a part). It offers only what the person may open. It
  is not the public Search. In a header that has no room for a field (several
  companies and long words) it is the same button as an icon; that follows from
  the room it is given, not from the width of the window.
- `count` of a section — how much waits there: a number beside its name, a dot
  in the rail, and words for assistive technology.
- `useWorkspaceTheme` — puts `data-workspace-theme` on `<html>` while such a
  workspace is on screen and takes it away afterwards. `workspaceTheme.scss`
  gives the color roles of `packages/ui/src/tokens/_theme.scss` their values
  under that attribute; no other part of the site sets them.
  `workspaceTheme.test.js` computes the contrast of every pair in both themes.
- `displayPreferences.js` — the choices above, in `localStorage`. They are
  conveniences, never permissions.

## PublicLayout

Chrome for the Customer Website route tree (`FRONTEND_ARCHITECTURE.md`
§5.1). Composes `AppLayout` + `Header` + `Footer` with locale-aware nav
links (via `useParams()`'s `locale` segment). Still minimal relative to
the full §5.1 spec — sticky search, currency switcher, auth entry point,
real footer link columns, and mobile navigation are real content/
business decisions for a future sprint that has the modules/pages
needing them.
