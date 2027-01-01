/** Whether guests can book the listing now, what it is and where. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  localizeLocation,
  useListingCategoriesQuery,
} from '../../../listings/index.js';

const PREFIX = 'employee.listing';
const FACTS = 'partner.listingPages.facts';
const PUBLISHED = 'PUBLISHED';

export default function ListingStatePanel({ listing }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDate } = useWorkspaceFormat();
  const { data: categories = [] } = useListingCategoriesQuery(locale);
  const [categoryId] = listing.category_ids;
  const isPublished = listing.status === PUBLISHED;

  const items = [
    {
      label: t('partner.listings.filters.statusLabel'),
      value: <StatusBadge kind="listing" status={listing.status} />,
    },
    {
      label: t(`${FACTS}.category`),
      value: categories.find(({ id }) => id === categoryId)?.name,
    },
    {
      label: t(`${FACTS}.place`),
      value: localizeLocation(listing.location, locale)?.city_name,
    },
    {
      label: t(`${FACTS}.published`),
      value: isPublished && formatDate(listing.published_at),
    },
  ];

  return (
    <Panel
      title={t(`${PREFIX}.state`)}
      description={t(`${PREFIX}.readOnly`)}
      actions={
        isPublished && (
          <TextLink href={`/${locale}/listings/${listing.slug}`}>
            {t(`${PREFIX}.publicPage`)}
          </TextLink>
        )
      }
    >
      <DetailList items={items.filter(({ value }) => value)} />
    </Panel>
  );
}

ListingStatePanel.propTypes = {
  listing: PropTypes.shape({
    slug: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    published_at: PropTypes.string,
    category_ids: PropTypes.arrayOf(PropTypes.number).isRequired,
    // eslint-disable-next-line react/forbid-prop-types -- read by localizeLocation
    location: PropTypes.object,
  }).isRequired,
};
