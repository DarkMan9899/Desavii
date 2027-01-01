/**
 * Opens one listing's inventory: by its number, or by name for a role that
 * may browse listings.
 */

import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { Input } from '@desavii/ui/components/form-controls';
import { Button, Card } from '@desavii/ui/components/primitives';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import useListingOptions from '../../hooks/useListingOptions.js';
import RecordPickerDialog from '../shared/RecordPickerDialog.jsx';
import styles from './ListingLookup.module.scss';

const ICON_SIZE = 16;

function ListingPickerDialog({ onClose, onChoose }) {
  const { t } = useTranslation();
  const listings = useListingOptions();
  return (
    <RecordPickerDialog
      isOpen
      onClose={onClose}
      title={t('admin.listingPicker.title')}
      searchLabel={listings.searchLabel}
      searchPlaceholder={listings.searchPlaceholder}
      keyword={listings.keyword}
      onSearch={listings.onSearch}
      query={listings.query}
      options={listings.options}
      emptyText={listings.emptyText}
      confirmLabel={t('admin.listingPicker.confirm')}
      onConfirm={(listing) => onChoose(listing.id)}
    />
  );
}

ListingPickerDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
  onChoose: PropTypes.func.isRequired,
};

export default function ListingLookup({ listingId = null, onOpen }) {
  const { t } = useTranslation();
  const { permissions } = useAuth();
  const [number, setNumber] = useState('');
  const [isPicking, setIsPicking] = useState(false);

  useEffect(() => setNumber(listingId ? String(listingId) : ''), [listingId]);

  const requestedId = Number(number);
  const isValid = Number.isInteger(requestedId) && requestedId > 0;

  function handleSubmit(event) {
    event.preventDefault();
    if (isValid) onOpen(requestedId);
  }

  return (
    <Card padding="lg">
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.field}>
          <Input
            label={t('admin.inventory.lookup.label')}
            type="number"
            inputMode="numeric"
            min="1"
            value={number}
            onChange={(event) => setNumber(event.target.value)}
            placeholder={t('admin.inventory.lookup.placeholder')}
          />
        </div>
        <Button
          type="submit"
          disabled={!isValid}
          iconLeft={<Search size={ICON_SIZE} aria-hidden="true" />}
        >
          {t('admin.inventory.lookup.action')}
        </Button>
        {permissions.includes('listing.moderate') && (
          <Button variant="secondary" onClick={() => setIsPicking(true)}>
            {t('admin.listingPicker.openAction')}
          </Button>
        )}
        {listingId && (
          <Button variant="ghost" onClick={() => onOpen(null)}>
            {t('admin.inventory.lookup.close')}
          </Button>
        )}
      </form>
      {isPicking && (
        <ListingPickerDialog
          onClose={() => setIsPicking(false)}
          onChoose={onOpen}
        />
      )}
    </Card>
  );
}

ListingLookup.propTypes = {
  // The listing whose inventory is open.
  listingId: PropTypes.number,
  // Called with a listing's id, or with `null` to go back to the overview.
  onOpen: PropTypes.func.isRequired,
};
