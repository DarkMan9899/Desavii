/** The latest saved listings, on the account's Overview. */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { useFavoritesQuery } from '../../queries/useFavoritesQuery.js';
import FavoriteListingCard from '../FavoriteListingCard/FavoriteListingCard.jsx';
import FavoritesGrid from '../FavoritesGrid/FavoritesGrid.jsx';

const SHOWN = 3;

export default function SavedPlacesPanel() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const query = useFavoritesQuery();
  const [page] = query.data?.pages ?? [];
  const favorites = page?.results.slice(0, SHOWN) ?? [];
  const isEmpty = favorites.length === 0;

  return (
    <Panel
      title={t('dashboard.saved.heading')}
      description={
        isEmpty
          ? undefined
          : t('favorites.page.saved', { count: page.meta.total })
      }
      actions={
        !isEmpty && (
          <TextLink href={`/${locale}/account/favorites`}>
            {t('dashboard.viewAll')}
          </TextLink>
        )
      }
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={isEmpty ? t('dashboard.saved.empty') : undefined}
    >
      <FavoritesGrid>
        {favorites.map((favorite) => (
          <FavoriteListingCard key={favorite.favorite_id} favorite={favorite} />
        ))}
      </FavoritesGrid>
    </Panel>
  );
}
