/** A listing in a table row: its photo, name, kind and place. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import styles from './ListingCell.module.scss';

export default function ListingCell({ listing }) {
  const { t } = useTranslation();
  const partnerHref = usePartnerHref();
  const kind = t(`listings.type.${listing.listing_type}`, {
    defaultValue: listing.listing_type,
  });

  return (
    <div className={styles.cell}>
      {listing.cover_image_url ? (
        <img
          src={listing.cover_image_url}
          alt=""
          loading="lazy"
          className={styles.cover}
        />
      ) : (
        <span className={styles.cover} aria-hidden="true" />
      )}
      <div className={styles.text}>
        <TextLink href={partnerHref(`listings/${listing.id}`)}>
          {listing.title ?? listing.slug}
        </TextLink>
        <span className={styles.kind}>
          {[kind, listing.city_name].filter(Boolean).join(' · ')}
        </span>
      </div>
    </div>
  );
}

ListingCell.propTypes = {
  listing: PropTypes.shape({
    id: PropTypes.number.isRequired,
    title: PropTypes.string,
    slug: PropTypes.string,
    listing_type: PropTypes.string,
    city_name: PropTypes.string,
    cover_image_url: PropTypes.string,
  }).isRequired,
};
