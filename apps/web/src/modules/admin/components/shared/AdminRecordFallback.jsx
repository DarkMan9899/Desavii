/**
 * A record's whole page while there is no record to show: loading, not
 * found, or failed. After a failure the heading names what was asked for
 * instead of "Loading".
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import AdminPage from './AdminPage.jsx';
import AdminDetailState from './AdminDetailState.jsx';

export default function AdminRecordFallback({ query, trail, errorTitle }) {
  const { t } = useTranslation();
  const { id } = useParams();

  return (
    <AdminPage
      title={
        query.isError
          ? t('workspace.common.recordNumber', { id })
          : t('workspace.common.loading')
      }
      trail={trail}
    >
      <AdminDetailState query={query} errorTitle={errorTitle} />
    </AdminPage>
  );
}

AdminRecordFallback.propTypes = {
  query: PropTypes.shape({ isError: PropTypes.bool }).isRequired,
  // The pages between the Dashboard and this one, as `AdminPage` takes them.
  trail: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      path: PropTypes.string.isRequired,
    }),
  ).isRequired,
  errorTitle: PropTypes.string.isRequired,
};
