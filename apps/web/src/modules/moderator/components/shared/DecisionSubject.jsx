/** The record a decision was about, by name, with the way to it. */

import { useTranslation } from 'react-i18next';
import { RecordLink } from '../../../admin/index.js';
import { RECORD_KINDS, SUBJECTS } from '../../constants/decisions.js';
import { decisionShape } from './DecisionResult.jsx';

export default function DecisionSubject({ decision }) {
  const { t } = useTranslation();
  const { subject, target_id: id } = decision;
  const listing =
    decision.listing_title ?? t('admin.listingModeration.untitled');
  const names = {
    [SUBJECTS.LISTING]: listing,
    [SUBJECTS.COMPANY]:
      decision.company_name ?? t('workspace.common.recordNumber', { id }),
    [SUBJECTS.REVIEW]: t('moderator.history.reviewOf', { listing }),
  };
  return (
    <RecordLink kind={RECORD_KINDS[subject]} id={id}>
      {names[subject]}
    </RecordLink>
  );
}

DecisionSubject.propTypes = { decision: decisionShape.isRequired };
