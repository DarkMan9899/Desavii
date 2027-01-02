/**
 * NotificationRow — one notification, shared by `NotificationDropdown`
 * (compact) and `NotificationsPageContent` (full list). Renders its
 * message via `notificationCopy.js` — the backend stores only
 * `event_type` + `payload`, never rendered text (Phase 4.2's "i18n owns
 * all labels" rule).
 *
 * P2.2E: a booking-lifecycle notification now links to the booking it's
 * about. `resolveBookingId` reads whichever field actually carries it —
 * `notificationListener.js` puts the booking's own id on
 * `resource_type`/`resource_id` for BOOKING_* events (the row's own
 * `resourceType: 'booking', resourceId: booking.id`), but on
 * `payload.bookingId` for PAYMENT_ and REFUND_ events (those set
 * `resourceType: 'payment'`/`'refund'` instead, pointing at a DIFFERENT
 * record) — never both, so checking `resource_type` first and falling
 * back to the payload is exhaustive, not a guess. Every other category
 * (REVIEW/FAVORITE/PARTNER/LISTING/ADMIN) has neither field set and stays
 * a plain, non-navigable row exactly as before.
 *
 * `audience` picks which of the three booking-detail pages this
 * recipient should land on — mirrors `BookingCard.jsx`'s own
 * `hrefBase`/`audience` prop convention exactly, threaded down from
 * whichever layout mounted `NotificationBell`/`NotificationsPageContent`
 * (a customer's own notification always resolves to *their* booking
 * view; the same booking id would 404/403 under the wrong audience's
 * route for anyone who isn't also that booking's partner/admin).
 *
 * Listing Lifetime / Renewal, Step B6 — `listing.expiring_soon` is the
 * first LISTING-category event to link anywhere. Unlike the booking
 * pattern above, it links to the Partner listings LIST page, never a
 * per-listing id: this codebase has no dedicated `/partner/listings/:id`
 * detail/edit route (editing/renewing happens inline from that list's own
 * row actions — see `PartnerListingsList.jsx`), so a deep link to a
 * specific id would 404. This event is only ever sent to the listing's
 * partner owner, so — unlike bookings — there is no `audience` variant to
 * pick between.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import {
  Calendar,
  Star,
  Heart,
  Building2,
  Home,
  Megaphone,
  Bell,
  MessageSquare,
  CreditCard,
  Check,
  Archive,
  Trash2,
} from 'lucide-react';
import { Icon, Button } from '@desavii/ui/components/primitives';
import RouterLink from '../../../../components/RouterLink.jsx';
import { getNotificationCopy } from '../../constants/notificationCopy.js';
import { formatRelativeTime } from '../../utils/formatRelativeTime.js';
import notificationHref from '../../utils/notificationHref.js';
import styles from './NotificationRow.module.scss';

const CATEGORY_ICONS = {
  BOOKING: Calendar,
  REVIEW: Star,
  FAVORITE: Heart,
  PARTNER: Building2,
  LISTING: Home,
  MESSAGE: MessageSquare,
  PAYMENT: CreditCard,
  ADMIN: Megaphone,
  // Sprint E (TOP/Featured Listings + Promotion Engine).
  PROMOTION: Megaphone,
};

export default function NotificationRow({
  notification,
  audience = 'customer',
  onMarkRead,
  onArchive = undefined,
  onDelete = undefined,
  isReadOnOpen = false,
  hasActions = true,
  isStackable = false,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const copy = getNotificationCopy(
    notification.event_type,
    notification.payload,
  );
  const IconComponent = CATEGORY_ICONS[notification.category] ?? Bell;
  const actionHref = notificationHref(notification, audience, locale);
  const message = copy.isAnnouncement ? (
    <>
      <strong>{copy.title}</strong>
      {copy.body && <span> — {copy.body}</span>}
    </>
  ) : (
    t(copy.key, copy.params)
  );

  return (
    <li
      className={[
        styles.row,
        !notification.is_read && styles['row--unread'],
        isStackable && styles['row--stackable'],
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className={styles.iconWrap}>
        <Icon icon={IconComponent} size="md" />
        {!notification.is_read && (
          <span
            className={styles.unreadDot}
            role="img"
            aria-label={t('notifications.a11y.unread')}
          />
        )}
      </span>
      <div className={styles.body}>
        <p className={styles.message}>
          {actionHref ? (
            <RouterLink
              href={actionHref}
              onClick={
                isReadOnOpen && !notification.is_read
                  ? () => onMarkRead(notification.id)
                  : undefined
              }
            >
              {message}
            </RouterLink>
          ) : (
            message
          )}
        </p>
        {copy.reason && (
          <p className={styles.reason}>
            {t('notifications.reason', { reason: copy.reason })}
          </p>
        )}
        <span className={styles.timestamp}>
          {formatRelativeTime(notification.created_at, locale)}
        </span>
      </div>
      {hasActions && (
        <div className={styles.actions}>
          {!notification.is_read && (
            <Button
              variant="ghost"
              size="sm"
              ariaLabel={t('notifications.actions.markAsRead')}
              iconLeft={<Check size={16} aria-hidden="true" />}
              onClick={() => onMarkRead(notification.id)}
            />
          )}
          {!notification.is_archived && (
            <Button
              variant="ghost"
              size="sm"
              ariaLabel={t('notifications.actions.archive')}
              iconLeft={<Archive size={16} aria-hidden="true" />}
              onClick={() => onArchive(notification.id)}
            />
          )}
          <Button
            variant="ghost"
            size="sm"
            ariaLabel={t('notifications.actions.delete')}
            iconLeft={<Trash2 size={16} aria-hidden="true" />}
            onClick={() => onDelete(notification.id)}
          />
        </div>
      )}
    </li>
  );
}

NotificationRow.propTypes = {
  // Real GET /notifications row shape (FRONTEND_ARCHITECTURE.md §10.8's
  // normalized-but-untyped response), not a hand-authored prop contract.
  // eslint-disable-next-line react/forbid-prop-types
  notification: PropTypes.object.isRequired,
  audience: PropTypes.oneOf([
    'customer',
    'partner',
    'employee',
    'manager',
    'moderator',
    'admin',
  ]),
  onMarkRead: PropTypes.func.isRequired,
  // The last two only where the row has its actions.
  onArchive: PropTypes.func,
  onDelete: PropTypes.func,
  // Following its link counts as reading it.
  isReadOnOpen: PropTypes.bool,
  hasActions: PropTypes.bool,
  // In a narrow list the actions go under the words instead of beside them.
  isStackable: PropTypes.bool,
};
