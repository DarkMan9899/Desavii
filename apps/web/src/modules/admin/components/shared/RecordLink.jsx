/**
 * A record's name, linked to its Admin page for someone who may open it
 * and plain text for everyone else, or for a kind of record with no page.
 */

import PropTypes from 'prop-types';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import useStaffWorkspace from '../../../../hooks/useStaffWorkspace.js';
import { canOpenRecord, recordHref } from '../../utils/adminRecords.js';
import AdminLink from './AdminLink.jsx';

export default function RecordLink({ kind, id = null, children }) {
  const { locale } = useParams();
  const { permissions } = useAuth();
  const workspace = useStaffWorkspace();
  if (id === null || !canOpenRecord(kind, permissions, workspace)) {
    return children;
  }
  return (
    <AdminLink href={recordHref(locale, kind, id, workspace)}>
      {children}
    </AdminLink>
  );
}

RecordLink.propTypes = {
  kind: PropTypes.string.isRequired,
  id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  children: PropTypes.node.isRequired,
};
