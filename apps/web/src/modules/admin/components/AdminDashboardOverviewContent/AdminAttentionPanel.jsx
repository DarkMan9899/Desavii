/**
 * "Needs your attention" — the Admin Dashboard's work-queue shortcuts.
 * Each tile links into an already-filtered queue (Partners'
 * `verificationStatus=PENDING`, Listings' default PENDING filter, Bookings'
 * `status=PENDING_VENDOR`).
 *
 * Phase 1.4 (TD-004): a tile is shown only when the signed-in role may open
 * its section — the same `canOpenAdminSection` rule (and the same
 * `requiredPermission` each section's API enforces) the Admin navigation
 * uses — so a Moderator or Support agent is never sent to a page that
 * would refuse them. The total and the all-clear state count only the
 * tiles this role can act on; with no tile at all the panel is omitted.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import PropTypes from 'prop-types';
import {
  CircleCheck,
  UserCheck,
  ListChecks,
  CalendarClock,
} from 'lucide-react';
import { Stack } from '@desavii/ui/components/layout';
import { Card } from '@desavii/ui/components/primitives';
import { Skeleton } from '@desavii/ui/components/feedback-overlays';
import RouterLink from '../../../../components/RouterLink.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import {
  ADMIN_NAV_ITEMS,
  adminSectionHref,
  canOpenAdminSection,
} from '../../../../layouts/adminNavigation.js';
import styles from './AdminDashboardOverviewContent.module.scss';

const ATTENTION_TILES = [
  {
    sectionId: 'partners',
    search: '?verificationStatus=PENDING',
    countKey: 'pending_partners',
    labelKey: 'admin.dashboard.pendingActions.partners',
    Icon: UserCheck,
  },
  {
    sectionId: 'listings',
    search: '',
    countKey: 'pending_listings',
    labelKey: 'admin.dashboard.pendingActions.listings',
    Icon: ListChecks,
  },
  {
    sectionId: 'bookings',
    search: '?status=PENDING_VENDOR',
    countKey: 'pending_bookings',
    labelKey: 'admin.dashboard.pendingActions.bookings',
    Icon: CalendarClock,
  },
];

function AttentionTile({ href, icon, count = undefined, label, isLoading }) {
  const isZero = !isLoading && (count ?? 0) === 0;
  return (
    <Card
      as={RouterLink}
      href={href}
      padding="md"
      interactive
      className={[styles.attentionTile, isZero && styles['attentionTile--zero']]
        .filter(Boolean)
        .join(' ')}
    >
      <span className={styles.attentionIcon}>{icon}</span>
      <span>
        {isLoading ? (
          <Skeleton variant="text" width="40%" />
        ) : (
          <p className={styles.attentionValue}>{count}</p>
        )}
        <p className={styles.attentionLabel}>{label}</p>
      </span>
    </Card>
  );
}

AttentionTile.propTypes = {
  href: PropTypes.string.isRequired,
  icon: PropTypes.node.isRequired,
  count: PropTypes.number,
  label: PropTypes.string.isRequired,
  isLoading: PropTypes.bool.isRequired,
};

export default function AdminAttentionPanel({
  pendingActions = undefined,
  isPending,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { permissions } = useAuth();

  const tiles = ATTENTION_TILES.map((tile) => ({
    ...tile,
    section: ADMIN_NAV_ITEMS.find((item) => item.id === tile.sectionId),
  })).filter(({ section }) => canOpenAdminSection(section, permissions));

  if (tiles.length === 0) return null;

  const totalPending = tiles.reduce(
    (sum, tile) => sum + (pendingActions?.[tile.countKey] ?? 0),
    0,
  );

  return (
    <Stack gap="3">
      <h2 className={styles.sectionHeading}>
        {t('admin.dashboard.pendingActions.heading')}
      </h2>
      {!isPending && totalPending === 0 ? (
        <p className={styles.allClear}>
          <CircleCheck aria-hidden="true" focusable="false" />
          {t('admin.dashboard.pendingActions.allClear')}
        </p>
      ) : (
        <div className={styles.attentionGrid}>
          {tiles.map(
            ({ sectionId, section, search, countKey, labelKey, Icon }) => (
              <AttentionTile
                key={sectionId}
                href={`${adminSectionHref(locale, section)}${search}`}
                icon={<Icon aria-hidden="true" focusable="false" />}
                count={pendingActions?.[countKey]}
                label={t(labelKey)}
                isLoading={isPending}
              />
            ),
          )}
        </div>
      )}
    </Stack>
  );
}

AdminAttentionPanel.propTypes = {
  pendingActions: PropTypes.shape({
    pending_partners: PropTypes.number,
    pending_listings: PropTypes.number,
    pending_bookings: PropTypes.number,
  }),
  isPending: PropTypes.bool.isRequired,
};
