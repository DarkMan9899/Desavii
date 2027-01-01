/** How much there is altogether, whatever period is looked at below. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import useSectionHref from '../../hooks/useSectionHref.js';
import MetricGrid from '../shared/MetricGrid.jsx';
import DashboardSection from '../../../../components/workspace/DashboardSection.jsx';

const PREFIX = 'admin.dashboard.stats';
// `ofKey`: the count this one is a part of.
const TOTALS = [
  { countKey: 'users', labelKey: 'users', sectionId: 'users' },
  {
    countKey: 'active_partners',
    ofKey: 'partners',
    labelKey: 'activePartners',
    sectionId: 'partners',
    filters: { verificationStatus: 'APPROVED', moderationStatus: 'APPROVED' },
  },
  {
    countKey: 'published_listings',
    ofKey: 'listings',
    labelKey: 'publishedListings',
    sectionId: 'listings',
    filters: { status: 'PUBLISHED' },
  },
  { countKey: 'bookings', labelKey: 'bookings', sectionId: 'bookings' },
  {
    countKey: 'completed_bookings',
    labelKey: 'completedBookings',
    sectionId: 'bookings',
    filters: { status: 'COMPLETED' },
  },
  {
    countKey: 'reviews',
    labelKey: 'reviews',
    sectionId: 'reviews',
    filters: { hasReports: '' },
  },
];

export default function TotalsSection({ counts }) {
  const { t } = useTranslation();
  const { formatNumber } = useAdminFormat();
  const sectionHref = useSectionHref();
  const metrics = TOTALS.map(
    ({ countKey, ofKey, labelKey, sectionId, filters }) => ({
      id: countKey,
      count: counts[countKey] ?? null,
      label: t(`${PREFIX}.${labelKey}`),
      value: formatNumber(counts[countKey]),
      detail: ofKey
        ? t(`${PREFIX}.outOf`, { value: formatNumber(counts[ofKey]) })
        : undefined,
      href: sectionHref(sectionId, filters),
    }),
  ).filter(({ count, href }) => count !== null && href !== null);

  if (metrics.length === 0) return null;

  return (
    <DashboardSection title={t(`${PREFIX}.heading`)}>
      <MetricGrid metrics={metrics} />
    </DashboardSection>
  );
}

TotalsSection.propTypes = {
  // `null` where the role may not know.
  counts: PropTypes.objectOf(PropTypes.number).isRequired,
};
