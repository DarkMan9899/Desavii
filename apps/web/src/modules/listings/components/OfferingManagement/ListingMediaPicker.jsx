/**
 * ListingMediaPicker — Phase B5. Chooses an offering's photo from the
 * listing's OWN photos (the server refuses any other: MEDIA_NOT_OWNED), or
 * none. A radio group of thumbnails with a real "No photo" option, so it is
 * fully keyboard- and screen-reader-operable; new photos are uploaded in
 * the listing's Photos step, never here.
 */

import { useId } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useListingQuery } from '../../queries/useListingQuery.js';
import styles from './ListingMediaPicker.module.scss';

export default function ListingMediaPicker({
  listingId,
  value = null,
  onChange,
}) {
  const { t } = useTranslation();
  const name = useId();
  const { data: listing, isPending } = useListingQuery(listingId);
  const photos = (listing?.media ?? []).filter(
    (media) => media.media_type === 'IMAGE',
  );

  return (
    <fieldset className={styles.picker}>
      <legend className={styles.legend}>
        {t('partner.offerings.photoLabel')}
      </legend>
      {!isPending && photos.length === 0 && (
        <p className={styles.hint}>{t('partner.offerings.photoNone')}</p>
      )}
      <div className={styles.options}>
        <label className={styles.option} htmlFor={`${name}-none`}>
          <input
            id={`${name}-none`}
            type="radio"
            name={name}
            className={styles.radio}
            checked={value === null}
            onChange={() => onChange(null)}
          />
          <span className={styles.noPhoto}>
            {t('partner.offerings.noPhoto')}
          </span>
        </label>
        {photos.map((photo, index) => (
          <label
            key={photo.id}
            className={styles.option}
            htmlFor={`${name}-${photo.id}`}
          >
            <input
              id={`${name}-${photo.id}`}
              type="radio"
              name={name}
              className={styles.radio}
              checked={value === photo.id}
              onChange={() => onChange(photo.id)}
            />
            <img
              className={styles.thumb}
              src={photo.thumbnail_url ?? photo.url}
              alt={
                photo.alt_text ||
                t('partner.offerings.photoOption', { number: index + 1 })
              }
              loading="lazy"
              decoding="async"
              width={96}
              height={72}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

ListingMediaPicker.propTypes = {
  listingId: PropTypes.number.isRequired,
  value: PropTypes.number,
  onChange: PropTypes.func.isRequired,
};
