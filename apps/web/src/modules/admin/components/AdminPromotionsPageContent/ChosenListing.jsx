/** The listing to promote: searched for by name, then shown as chosen. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import useListingOptions from '../../hooks/useListingOptions.js';
import RecordPicker from '../shared/RecordPicker.jsx';
import styles from './ChosenListing.module.scss';

export default function ChosenListing({ listing = null, onChoose }) {
  const { t } = useTranslation();
  const listings = useListingOptions();
  const [isChanging, setIsChanging] = useState(false);

  if (!listing || isChanging) {
    return (
      <RecordPicker
        title={t('admin.listingPicker.title')}
        searchLabel={listings.searchLabel}
        searchPlaceholder={listings.searchPlaceholder}
        keyword={listings.keyword}
        onSearch={listings.onSearch}
        query={listings.query}
        options={listings.options}
        emptyText={listings.emptyText}
        onChoose={(option) => {
          setIsChanging(false);
          onChoose(option);
        }}
      />
    );
  }

  return (
    <div className={styles.chosen}>
      <div className={styles.text}>
        <span className={styles.label}>{t('admin.listingPicker.chosen')}</span>
        <span className={styles.name}>{listing.name}</span>
        {listing.detail && (
          <span className={styles.detail}>{listing.detail}</span>
        )}
      </div>
      <Button variant="ghost" size="sm" onClick={() => setIsChanging(true)}>
        {t('admin.listingPicker.change')}
      </Button>
    </div>
  );
}

ChosenListing.propTypes = {
  listing: PropTypes.shape({
    name: PropTypes.string.isRequired,
    detail: PropTypes.string,
  }),
  onChoose: PropTypes.func.isRequired,
};
