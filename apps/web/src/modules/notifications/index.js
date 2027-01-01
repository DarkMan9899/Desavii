/**
 * `notifications` module public export surface (FRONTEND_ARCHITECTURE.md
 * §6.2) — the ONLY entry point another module/page may import from
 * (§6.3). Consumed by every layout (`NotificationBell`, added to the
 * shared `actions` fragment), by the customer and Admin pages
 * (`NotificationsPageContent`) and by the Partner page, which builds its
 * own from the list and the queries. The backend scopes everything by the
 * requester's own id.
 */

export { default as NotificationBell } from './components/NotificationBell/NotificationBell.jsx';
export { default as NotificationsPageContent } from './components/NotificationsPageContent/NotificationsPageContent.jsx';
export { default as NotificationPreferencesSection } from './components/NotificationPreferences/NotificationPreferencesSection.jsx';
export { default as UnreadNotificationsPanel } from './components/UnreadNotificationsPanel/UnreadNotificationsPanel.jsx';
export { default as NotificationCenter } from './components/NotificationCenter/NotificationCenter.jsx';
export { default as CustomerNotificationsPageContent } from './components/CustomerNotificationsPageContent/CustomerNotificationsPageContent.jsx';
export { default as BookingNewsPanel } from './components/BookingNewsPanel/BookingNewsPanel.jsx';
export { default as NotificationList } from './components/NotificationList/NotificationList.jsx';
export { useMarkAllNotificationsReadMutation } from './mutations/useMarkAllNotificationsReadMutation.js';
export { useNotificationsQuery } from './queries/useNotificationsQuery.js';
export { useUnreadCountQuery } from './queries/useUnreadCountQuery.js';
