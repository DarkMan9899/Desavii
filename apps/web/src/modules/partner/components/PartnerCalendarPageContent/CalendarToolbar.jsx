/** Whose calendar is shown: the listing, and which of its units. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import unitName, { unitKind } from '../../utils/unitName.js';
import styles from './CalendarToolbar.module.scss';

const NO_UNITS = [];

export default function CalendarToolbar({
  listings,
  listingId = null,
  onListingChange,
  units = NO_UNITS,
  unitId = null,
  onUnitChange,
}) {
  const { t } = useTranslation();
  return (
    <div className={styles.toolbar}>
      <FilterSelect
        label={t('partner.calendar.listingLabel')}
        options={listings.map((listing) => ({
          value: String(listing.id),
          label: listing.title ?? listing.slug,
        }))}
        value={listingId ? String(listingId) : ''}
        onChange={onListingChange}
      />
      {units.length > 1 && (
        <FilterSelect
          label={unitKind(units[0], t)}
          options={units.map((unit) => ({
            value: String(unit.id),
            label: unitName(unit, t),
          }))}
          value={String(unitId)}
          onChange={onUnitChange}
        />
      )}
    </div>
  );
}

CalendarToolbar.propTypes = {
  listings: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      title: PropTypes.string,
      slug: PropTypes.string,
    }),
  ).isRequired,
  // Without one, the choice is still to be made.
  listingId: PropTypes.number,
  onListingChange: PropTypes.func.isRequired,
  units: PropTypes.arrayOf(
    PropTypes.shape({ id: PropTypes.number.isRequired }),
  ),
  unitId: PropTypes.number,
  onUnitChange: PropTypes.func.isRequired,
};
