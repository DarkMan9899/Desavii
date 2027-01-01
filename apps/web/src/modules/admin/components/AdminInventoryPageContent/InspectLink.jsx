/** The listing of a connection or conflict, leading to its inventory. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import AdminLink from '../shared/AdminLink.jsx';

export default function InspectLink({ row }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  if (!row.listing_id) return EMPTY_VALUE;
  return (
    <AdminLink href={`/${locale}/admin/inventory?listingId=${row.listing_id}`}>
      {row.listing_title || t('admin.listingModeration.untitled')}
    </AdminLink>
  );
}

InspectLink.propTypes = {
  row: PropTypes.shape({
    listing_id: PropTypes.number,
    listing_title: PropTypes.string,
  }).isRequired,
};
