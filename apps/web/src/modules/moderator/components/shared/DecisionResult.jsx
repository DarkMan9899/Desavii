/** What one decision changed, in the words of the record it was about. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { StatusChange } from '../../../admin/index.js';
import { STATUS_KINDS } from '../../constants/decisions.js';
import styles from './DecisionResult.module.scss';

export default function DecisionResult({ decision }) {
  const { t } = useTranslation();
  const isChange = decision.previous !== decision.decision;

  return (
    <span className={styles.result}>
      <StatusChange
        kind={STATUS_KINDS[decision.action]}
        from={isChange ? decision.previous : undefined}
        to={decision.decision}
      />
      {decision.closed_reports > 0 && (
        <span className={styles.reports}>
          {t('moderator.history.closedReports', {
            count: decision.closed_reports,
          })}
        </span>
      )}
    </span>
  );
}

export const decisionShape = PropTypes.shape({
  id: PropTypes.number.isRequired,
  subject: PropTypes.string.isRequired,
  action: PropTypes.string.isRequired,
  target_id: PropTypes.number.isRequired,
  decision: PropTypes.string,
  previous: PropTypes.string,
  notes: PropTypes.string,
  closed_reports: PropTypes.number,
  listing_title: PropTypes.string,
  company_name: PropTypes.string,
  actor_name: PropTypes.string,
  created_at: PropTypes.string.isRequired,
});

DecisionResult.propTypes = { decision: decisionShape.isRequired };
