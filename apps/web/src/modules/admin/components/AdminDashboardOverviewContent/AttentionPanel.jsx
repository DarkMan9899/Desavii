/**
 * What waits for somebody: one tile for each queue this role works on,
 * opening exactly the records it counts. A queue the role cannot open is
 * left out, and an empty one keeps its place but steps back.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import {
  Banknote,
  Building2,
  CalendarClock,
  CircleCheck,
  GitCompareArrows,
  ListChecks,
  Mail,
  Megaphone,
  ReceiptText,
  Star,
  Unplug,
} from 'lucide-react';
import RouterLink from '../../../../components/RouterLink.jsx';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import useSectionHref from '../../hooks/useSectionHref.js';
import AdminPanel from '../shared/AdminPanel.jsx';
import styles from './AttentionPanel.module.scss';

const PREFIX = 'admin.dashboard.pendingActions';
const ICON_SIZE = 20;
const QUEUES = [
  {
    countKey: 'pending_partners',
    labelKey: 'partners',
    sectionId: 'partners',
    filters: { verificationStatus: 'PENDING' },
    Icon: Building2,
  },
  // The Listings page opens on what waits for moderation.
  {
    countKey: 'pending_listings',
    labelKey: 'listings',
    sectionId: 'listings',
    Icon: ListChecks,
  },
  {
    countKey: 'pending_reviews',
    labelKey: 'reviews',
    sectionId: 'reviews',
    filters: { moderationStatus: 'PENDING', hasReports: '' },
    Icon: Star,
  },
  {
    countKey: 'pending_bookings',
    labelKey: 'bookings',
    sectionId: 'bookings',
    filters: { status: 'PENDING_VENDOR' },
    Icon: CalendarClock,
  },
  {
    countKey: 'refund_reviews',
    labelKey: 'refunds',
    sectionId: 'bookings',
    filters: { refundStatus: 'REQUIRES_MANUAL_REVIEW' },
    Icon: Banknote,
  },
  {
    countKey: 'new_inquiries',
    labelKey: 'inquiries',
    sectionId: 'contact-inquiries',
    filters: { status: 'NEW' },
    Icon: Mail,
  },
  {
    countKey: 'requested_promotions',
    labelKey: 'promotionRequests',
    sectionId: 'promotions',
    filters: { status: 'REQUEST_SUBMITTED' },
    Icon: Megaphone,
  },
  {
    countKey: 'paid_promotions',
    labelKey: 'paidPromotions',
    sectionId: 'promotions',
    filters: { status: 'PAID_MANUAL' },
    Icon: ReceiptText,
  },
  {
    countKey: 'failing_connections',
    labelKey: 'connections',
    sectionId: 'inventory',
    filters: { connectionStatus: 'ERROR' },
    Icon: Unplug,
  },
  {
    countKey: 'open_conflicts',
    labelKey: 'conflicts',
    sectionId: 'inventory',
    Icon: GitCompareArrows,
  },
];

export default function AttentionPanel({ pendingActions }) {
  const { t } = useTranslation();
  const { formatNumber } = useAdminFormat();
  const sectionHref = useSectionHref();
  const queues = QUEUES.map((queue) => ({
    ...queue,
    count: pendingActions[queue.countKey] ?? null,
    href: sectionHref(queue.sectionId, queue.filters),
  })).filter(({ count, href }) => count !== null && href !== null);

  if (queues.length === 0) return null;

  return (
    <AdminPanel title={t(`${PREFIX}.heading`)}>
      {queues.every(({ count }) => count === 0) ? (
        <p className={styles.allClear}>
          <CircleCheck size={ICON_SIZE} aria-hidden="true" />
          {t(`${PREFIX}.allClear`)}
        </p>
      ) : (
        <ul className={styles.queues}>
          {queues.map(({ countKey, labelKey, href, count, Icon }) => (
            <li key={countKey}>
              <RouterLink
                href={href}
                className={[styles.queue, count === 0 && styles['queue--empty']]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span className={styles.icon}>
                  <Icon size={ICON_SIZE} aria-hidden="true" />
                </span>
                <span className={styles.count}>{formatNumber(count)}</span>
                <span className={styles.label}>
                  {t(`${PREFIX}.${labelKey}`)}
                </span>
              </RouterLink>
            </li>
          ))}
        </ul>
      )}
    </AdminPanel>
  );
}

AttentionPanel.propTypes = {
  // By queue; `null` where the role may not know.
  pendingActions: PropTypes.objectOf(PropTypes.number).isRequired,
};
