/**
 * FavoritesPageContent — `/:locale/account/favorites`: every saved listing
 * once (TD-152), on the marketplace's own card, city by city. How many
 * there are comes from the server, not from the cards loaded so far.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Skeleton,
  EmptyState,
  ErrorState,
} from '@desavii/ui/components/feedback-overlays';
import { Heart } from 'lucide-react';
import AccountPage from '../../../../components/AccountPage/AccountPage.jsx';
import ListFooter from '../../../../components/workspace/ListFooter.jsx';
import FavoriteListingCard from '../FavoriteListingCard/FavoriteListingCard.jsx';
import FavoritesGrid from '../FavoritesGrid/FavoritesGrid.jsx';
import { useFavoritesQuery } from '../../queries/useFavoritesQuery.js';
import styles from './FavoritesPageContent.module.scss';

const SKELETON_IDS = ['first', 'second', 'third'];
const SKELETON_HEIGHT = 360;
const ICON_SIZE = 40;

function groupByDestination(favorites, ungroupedLabel) {
  const groups = new Map();
  favorites.forEach((favorite) => {
    const key = favorite.city_name || ungroupedLabel;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(favorite);
  });
  return Array.from(groups.entries()).map(([city, items]) => ({ city, items }));
}

export default function FavoritesPageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const navigate = useNavigate();
  const query = useFavoritesQuery();
  const { data, isPending, isError, refetch } = query;

  const favorites = useMemo(
    () => data?.pages.flatMap((page) => page.results) ?? [],
    [data],
  );
  const groups = useMemo(
    () => groupByDestination(favorites, t('favorites.page.otherPlaces')),
    [favorites, t],
  );
  const total = data?.pages[0].meta?.total;

  function renderContent() {
    if (isPending) {
      return (
        <FavoritesGrid>
          {SKELETON_IDS.map((id) => (
            <Skeleton key={id} variant="rect" height={SKELETON_HEIGHT} />
          ))}
        </FavoritesGrid>
      );
    }
    if (isError && favorites.length === 0) {
      return (
        <ErrorState
          title={t('favorites.page.errorTitle')}
          headingLevel={2}
          retryLabel={t('favorites.page.errorRetry')}
          onRetry={refetch}
        />
      );
    }
    if (favorites.length === 0) {
      return (
        <EmptyState
          illustration={<Heart size={ICON_SIZE} />}
          title={t('favorites.page.emptyTitle')}
          headingLevel={2}
          description={t('favorites.page.emptyDescription')}
          actionLabel={t('favorites.page.emptyAction')}
          onAction={() => navigate(`/${locale}/search`)}
        />
      );
    }
    return (
      <>
        {groups.map(({ city, items }) => (
          <section key={city} className={styles.group}>
            <h2 className={styles.groupHeading}>{city}</h2>
            <FavoritesGrid>
              {items.map((favorite) => (
                <FavoriteListingCard
                  key={favorite.favorite_id}
                  favorite={favorite}
                />
              ))}
            </FavoritesGrid>
          </section>
        ))}
        <ListFooter query={query} count={favorites.length} />
      </>
    );
  }

  return (
    <AccountPage
      title={t('favorites.page.heading')}
      description={
        total
          ? t('favorites.page.saved', { count: total })
          : t('favorites.page.description')
      }
    >
      {renderContent()}
    </AccountPage>
  );
}
