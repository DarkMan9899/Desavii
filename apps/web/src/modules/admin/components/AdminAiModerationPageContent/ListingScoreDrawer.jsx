/** The full check of one listing, with the assistant's note on it. */

import { useEffect } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import {
  Drawer,
  ErrorState,
  Skeleton,
} from '@desavii/ui/components/feedback-overlays';
import { getApiErrorSummary } from '../../../../utils/apiErrorFeedback.js';
import { useScoreListingMutation } from '../../mutations/useScoreListingMutation.js';
import DetailList from '../shared/DetailList.jsx';
import RecordLink from '../shared/RecordLink.jsx';

const PREFIX = 'admin.aiModeration';
const SKELETON_LINES = 4;

export default function ListingScoreDrawer({
  entry,
  describeSignals,
  onClose,
}) {
  const { t } = useTranslation();
  const { mutate, data, isError, error } = useScoreListingMutation();
  const listingId = entry.listing_id;
  const result = data?.data;

  useEffect(() => {
    mutate(listingId);
  }, [mutate, listingId]);

  return (
    <Drawer
      isOpen
      onClose={onClose}
      title={t(`${PREFIX}.result.heading`)}
      closeLabel={t('common.close')}
    >
      <Stack gap="4">
        <RecordLink kind="listing" id={listingId}>
          {entry.title}
        </RecordLink>
        {isError && (
          <ErrorState
            title={t(`${PREFIX}.error.score`)}
            description={getApiErrorSummary(t, error)}
            retryLabel={t('workspace.common.retry')}
            onRetry={() => mutate(listingId)}
          />
        )}
        {!isError && !result && (
          <Skeleton variant="text" count={SKELETON_LINES} />
        )}
        {result && (
          <DetailList
            items={[
              {
                label: t(`${PREFIX}.result.heuristicScoreLabel`),
                value: t(`${PREFIX}.scoreValue`, {
                  score: result.heuristic_score,
                }),
              },
              {
                label: t(`${PREFIX}.result.signalsLabel`),
                value: describeSignals(result.signals),
                isWide: true,
              },
              {
                label: t(`${PREFIX}.result.aiNoteLabel`),
                value: result.ai_note,
                isWide: true,
              },
            ]}
          />
        )}
      </Stack>
    </Drawer>
  );
}

ListingScoreDrawer.propTypes = {
  entry: PropTypes.shape({
    listing_id: PropTypes.number.isRequired,
    title: PropTypes.string,
  }).isRequired,
  // The names of the signals found.
  describeSignals: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
