/** One status turning into another. */

import PropTypes from 'prop-types';
import { ArrowRight } from 'lucide-react';
import { ADMIN_STATUS_KINDS } from '../../utils/adminStatus.js';
import AdminStatusBadge from './AdminStatusBadge.jsx';

const ICON_SIZE = 14;

export default function StatusChange({ kind, from = null, to = null }) {
  return (
    <>
      {from && <AdminStatusBadge kind={kind} status={from} />}
      {from && to && <ArrowRight size={ICON_SIZE} aria-hidden="true" />}
      {to && <AdminStatusBadge kind={kind} status={to} />}
    </>
  );
}

StatusChange.propTypes = {
  kind: PropTypes.oneOf(Object.keys(ADMIN_STATUS_KINDS)).isRequired,
  from: PropTypes.string,
  to: PropTypes.string,
};
