/** The main facts of a listing, with its cover photo. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { formatRatingAverage } from '../../../../utils/formatRating.js';
import {
  localizeLocation,
  useListingCategoriesQuery,
} from '../../../listings/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import styles from './ListingFactsPanel.module.scss';

const PREFIX = 'partner.listingPages.facts';

export default function ListingFactsPanel({ listing }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatAmount, formatDate, formatNumber } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { data: categories = [] } = useListingCategoriesQuery(locale);
  const [categoryId] = listing.category_ids;
  const cover =
    listing.media.find(({ is_cover: isCover }) => isCover) ?? listing.media[0];
  const { pricing, review_count: reviewCount } = listing;

  return (
    <Panel title={t(`${PREFIX}.heading`)}>
      {cover && (
        <img
          src={cover.thumbnail_url ?? cover.url}
          alt=""
          className={styles.cover}
        />
      )}
      <DetailList
        items={[
          {
            label: t(`${PREFIX}.category`),
            value: categories.find(({ id }) => id === categoryId)?.name,
          },
          {
            label: t(`${PREFIX}.place`),
            value: localizeLocation(listing.location, locale)?.city_name,
          },
          {
            label: t(`${PREFIX}.price`),
            value:
              pricing &&
              `${formatAmount(pricing.amount, pricing.currency)} · ${t(
                `partner.listingWizard.pricingModels.${pricing.pricing_model}`,
                { defaultValue: pricing.pricing_model },
              )}`,
          },
          {
            label: t(`${PREFIX}.reviews`),
            value: reviewCount > 0 && (
              <TextLink
                href={partnerHref('reviews', { listingId: listing.id })}
              >
                {t(`${PREFIX}.rating`, {
                  rating: formatRatingAverage(listing.rating_average, locale),
                  value: formatNumber(reviewCount),
                })}
              </TextLink>
            ),
          },
          {
            label: t(`${PREFIX}.photos`),
            value: formatNumber(listing.media.length),
          },
          {
            label: t(`${PREFIX}.published`),
            value: formatDate(listing.published_at),
          },
          {
            label: t(`${PREFIX}.updated`),
            value: formatDate(listing.updated_at),
          },
        ].map((item) => ({ ...item, value: item.value || null }))}
      />
    </Panel>
  );
}

ListingFactsPanel.propTypes = {
  listing: PropTypes.shape({
    id: PropTypes.number.isRequired,
    category_ids: PropTypes.arrayOf(PropTypes.number).isRequired,
    media: PropTypes.arrayOf(
      PropTypes.shape({
        url: PropTypes.string,
        thumbnail_url: PropTypes.string,
        is_cover: PropTypes.bool,
      }),
    ).isRequired,
    // eslint-disable-next-line react/forbid-prop-types -- read by localizeLocation
    location: PropTypes.object,
    pricing: PropTypes.shape({
      amount: PropTypes.number,
      currency: PropTypes.string,
      pricing_model: PropTypes.string,
    }),
    rating_average: PropTypes.number,
    review_count: PropTypes.number,
    published_at: PropTypes.string,
    updated_at: PropTypes.string,
  }).isRequired,
};
