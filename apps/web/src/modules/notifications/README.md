# Module: notifications

**Specification:** see `FRONTEND_ARCHITECTURE.md` Chapter 6 (Feature
Module Architecture) for this module's dependency rules, and the
corresponding `API_SPECIFICATION.md` module for the endpoints it will
consume.

**Phase 13 status:** implemented — the Notifications Center. `NotificationBell`
(header dropdown, polling unread count every 30s), `NotificationsPageContent`
(full filterable/searchable/paginated list, reused across the customer/
partner/admin route wrappers), and `NotificationPreferencesSection`
(per-category in-app/email toggles). Renders every notification's message
via `constants/notificationCopy.js` — the backend stores only `event_type`

- `payload`, never rendered text (Phase 4.2's "i18n owns all labels" rule).

**Phase 2.2:** `NotificationList` is the workspace version of the list, used
by the Partner Workspace; the Admin and Moderator pages keep `NotificationsPageContent`.
`utils/notificationHref.js` decides where a notification leads from the
workspace it is read in, so a partner's notification never opens a customer
page. What somebody is told as the platform manager of a company carries
`payload.audience: 'manager'` (`utils/isForManager.js`): it has texts of its own
that name the company, and always opens in the Manager Workspace. A reported
review opens in the Moderator or the Admin Workspace, in the one it is read in;
a moderator's own trips open in their account.

**Phase 2.6 — the Customer Account:** `NotificationCenter` is the page of the
workspace version, in whatever page frame it is given
(`CustomerNotificationsPageContent` gives it the account's). A customer is
offered the subjects that can concern them; `NotificationPreferencesSection`
leaves out the same ones through `hiddenCategories`. `BookingNewsPanel` is the
latest booking news on the Overview, to read only (`hasActions={false}`).

**Phase 03.4 — companies:** a decision about a company names it, shows the
reason given to its owner (`reason` in `constants/notificationCopy.js`) and
leads to that company (`COMPANY_PAGES` in `utils/notificationHref.js`): to its
application after a rejection or a request for corrections, otherwise to the
workspace. A newly assigned company opens in the Manager Workspace.

**Phase 03.5:** the preferences say beside the company emails that a suspension
is emailed in any case.

## Folder contents (per FRONTEND_ARCHITECTURE.md §3.2 / §6.2)

- `components/` — `NotificationBell`, `NotificationDropdown`,
  `NotificationRow`, `NotificationsPageContent`, `NotificationCenter`,
  `NotificationPreferences`
- `queries/` — `useNotificationsQuery`, `useUnreadCountQuery` (this
  codebase's first polling hook), `useNotificationPreferencesQuery` (Ch. 14)
- `mutations/` — mark-read/mark-all-read/archive/delete/update-preference (Ch. 14)
- `utils/` — `formatRelativeTime.js` (re-exports `@desavii/ui`'s
  `Intl.RelativeTimeFormat` formatter with its `date-fns` locale fallback)
- `constants/` — `queryKeys.js`, `notificationCopy.js`
- `index.js` — this module's public export surface (Ch. 6.2) — the ONLY
  entry point other modules may import from (Ch. 6.3's cross-module rule)
