/**
 * DashboardOverviewContent — `/:locale/account`: what a traveller comes
 * back for. The nearest confirmed trip, then requests nobody has answered
 * yet — apart, because they are not reservations — later trips, news,
 * conversations and saved places. Every part loads and fails on its own.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { ErrorState, Skeleton } from '@desavii/ui/components/feedback-overlays';
import { LifeBuoy, Search, Sparkles } from 'lucide-react';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import ActionCards from '../../../../components/ActionCards/ActionCards.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { RecommendationsSection } from '../../../ai/index.js';
import { BOOKING_SORTS, useMyBookingsQuery } from '../../../bookings/index.js';
import { SavedPlacesPanel } from '../../../favorites/index.js';
import { RecentConversationsPanel } from '../../../messaging/index.js';
import { BookingNewsPanel } from '../../../notifications/index.js';
import NextTripPanel from '../NextTripPanel/NextTripPanel.jsx';
import NoTripPanel from '../NoTripPanel/NoTripPanel.jsx';
import BookingsPreview from './BookingsPreview.jsx';
import styles from './DashboardOverviewContent.module.scss';

const SHOWN = 3;
// The nearest trip, and those after it.
const UPCOMING_LIMIT = SHOWN + 1;
const HERO_HEIGHT = 320;

const rowsOf = (query) => query.data?.pages[0].results ?? [];

export default function DashboardOverviewContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { user } = useAuth();
  const upcoming = useMyBookingsQuery({
    group: 'upcoming',
    sort: BOOKING_SORTS.SOONEST,
    limit: UPCOMING_LIMIT,
  });
  const requests = useMyBookingsQuery({
    group: 'requests',
    sort: BOOKING_SORTS.NEWEST,
    limit: SHOWN,
  });
  const [nextTrip, ...laterTrips] = rowsOf(upcoming);
  const failed = [upcoming, requests].filter((query) => query.isError);
  // How much of the page the trips take is known only now. The rest already
  // loads, but shown earlier it would jump down.
  const areTripsPending = upcoming.isPending || requests.isPending;

  function renderHero() {
    if (upcoming.isPending) {
      return <Skeleton variant="rect" height={HERO_HEIGHT} />;
    }
    if (nextTrip) return <NextTripPanel booking={nextTrip} />;
    return upcoming.isError ? null : <NoTripPanel />;
  }

  return (
    <AccountPage title={t('dashboard.greeting', { name: user.first_name })}>
      {failed.length > 0 && (
        <ErrorState
          title={t('bookings.list.error.title')}
          headingLevel={2}
          retryLabel={t('bookings.list.error.retry')}
          onRetry={() => failed.forEach((query) => query.refetch())}
        />
      )}
      {renderHero()}
      <div hidden={areTripsPending} className={styles.rest}>
        <BookingsPreview
          title={t('dashboard.requests.heading')}
          description={t('dashboard.requests.description')}
          group="requests"
          bookings={rowsOf(requests)}
        />
        <BookingsPreview
          title={t('dashboard.upcoming.heading')}
          group="upcoming"
          bookings={laterTrips}
        />
        <div className={styles.columns}>
          <BookingNewsPanel />
          <RecentConversationsPanel />
        </div>
        <SavedPlacesPanel />
        <ActionCards
          label={t('dashboard.actions.heading')}
          actions={[
            {
              id: 'search',
              icon: Search,
              title: t('dashboard.actions.search'),
              hint: t('dashboard.actions.searchHint'),
              href: `/${locale}/search`,
            },
            {
              id: 'plan',
              icon: Sparkles,
              title: t('dashboard.actions.plan'),
              hint: t('dashboard.actions.planHint'),
              href: `/${locale}/account/trip-planner`,
            },
            {
              id: 'support',
              icon: LifeBuoy,
              title: t('dashboard.actions.support'),
              hint: t('dashboard.actions.supportHint'),
              href: `/${locale}/account/support`,
            },
          ]}
        />
        <RecommendationsSection />
      </div>
    </AccountPage>
  );
}
