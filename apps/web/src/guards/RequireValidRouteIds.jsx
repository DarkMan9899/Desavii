/**
 * RequireValidRouteIds (Phase 1.7) — wraps a signed-in workspace's layout,
 * inside its auth and role guards. Every record in those workspaces has a
 * positive integer id, so a URL whose `:id` / `:somethingId` is anything
 * else ("abc", "0", "12abc") names a page that cannot exist and gets the
 * 404 page. Without this the page never left its loading state: the id
 * became `NaN` and the page's query (`enabled: Boolean(id)`) never ran.
 *
 * Not for the public site: `/listings/:id` also accepts a slug. Whether a
 * well-formed id exists and may be read is still the API's answer.
 */

import PropTypes from 'prop-types';
import { useParams } from 'react-router-dom';
import ErrorLayout from '../layouts/ErrorLayout.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';

const ID_PARAM_NAME = /^(id|.+Id)$/;
const DIGITS_ONLY = /^\d+$/;

function isRecordId(value) {
  const id = Number(value);
  return DIGITS_ONLY.test(value) && Number.isSafeInteger(id) && id > 0;
}

export default function RequireValidRouteIds({ children }) {
  const params = useParams();
  const hasInvalidId = Object.entries(params).some(
    ([name, value]) => ID_PARAM_NAME.test(name) && !isRecordId(value),
  );

  if (hasInvalidId) {
    return (
      <ErrorLayout>
        <NotFoundPage />
      </ErrorLayout>
    );
  }
  return children;
}

RequireValidRouteIds.propTypes = {
  children: PropTypes.node.isRequired,
};
