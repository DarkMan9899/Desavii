/**
 * What a record's page shows before the record: loading, not found, or a
 * failed request with another try.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Card } from '@desavii/ui/components/primitives';
import {
  EmptyState,
  ErrorState,
  Skeleton,
} from '@desavii/ui/components/feedback-overlays';
import {
  API_ERROR_KINDS,
  getApiErrorKind,
} from '../../utils/apiErrorFeedback.js';

const SKELETON_LINES = 4;
const HEADING_LEVEL = 2;

export default function DetailState({ query, errorTitle }) {
  const { t } = useTranslation();
  const isMissing = getApiErrorKind(query.error) === API_ERROR_KINDS.NOT_FOUND;

  return (
    <Card padding="lg">
      {!query.isError && <Skeleton variant="text" count={SKELETON_LINES} />}
      {query.isError && isMissing && (
        <EmptyState
          title={t('workspace.common.notFound.title')}
          description={t('workspace.common.notFound.description')}
          headingLevel={HEADING_LEVEL}
        />
      )}
      {query.isError && !isMissing && (
        <ErrorState
          title={errorTitle}
          headingLevel={HEADING_LEVEL}
          retryLabel={t('workspace.common.retry')}
          onRetry={query.refetch}
        />
      )}
    </Card>
  );
}

DetailState.propTypes = {
  query: PropTypes.shape({
    isError: PropTypes.bool,
    error: PropTypes.shape({ status: PropTypes.number }),
    refetch: PropTypes.func,
  }).isRequired,
  errorTitle: PropTypes.string.isRequired,
};
