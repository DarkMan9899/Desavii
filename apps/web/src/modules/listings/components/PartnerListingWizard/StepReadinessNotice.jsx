/**
 * StepReadinessNotice — Phase A1. While a partner is fixing what blocks
 * submission (they came from a Review "Fix" link), each step lists its
 * own remaining blocking items at the top, with a way back to Review.
 * Each item can move focus to its field again. When the step has nothing
 * left, the notice says so instead of disappearing, so the partner knows
 * the fix landed.
 *
 * The list is the server's readiness read, refreshed after every save —
 * an item disappears only once the stored listing satisfies it.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import { Button } from '@desavii/ui/components/primitives';
import {
  describeIssue,
  getReadinessFieldLabel,
  getReadinessIssueMessage,
} from '../../utils/publishReadiness.js';
import styles from './StepReadinessNotice.module.scss';

export default function StepReadinessNotice({
  issues,
  onFocusIssue,
  onBackToReview,
}) {
  const { t } = useTranslation();
  const isDone = issues.length === 0;

  return (
    <div className={styles.notice}>
      <Alert
        variant={isDone ? 'success' : 'warning'}
        title={
          isDone
            ? t('partner.listingWizard.readiness.stepDone')
            : t('partner.listingWizard.readiness.stepRemaining', {
                count: issues.length,
              })
        }
      >
        {!isDone && (
          <ul className={styles.list}>
            {issues.map((issue) => {
              const fieldLabel = getReadinessFieldLabel(t, issue);
              const message = getReadinessIssueMessage(t, issue);
              return (
                <li key={issue.field} className={styles.item}>
                  <span>
                    {fieldLabel && (
                      <span className={styles.fieldLabel}>{fieldLabel}: </span>
                    )}
                    {message}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onFocusIssue(issue)}
                    ariaLabel={t(
                      'partner.listingWizard.readiness.showFieldLabel',
                      { issue: describeIssue(t, issue) },
                    )}
                  >
                    {t('partner.listingWizard.readiness.showField')}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <Button variant="secondary" size="sm" onClick={onBackToReview}>
          {t('partner.listingWizard.readiness.backToReview')}
        </Button>
      </Alert>
    </div>
  );
}

StepReadinessNotice.propTypes = {
  issues: PropTypes.arrayOf(
    PropTypes.shape({
      field: PropTypes.string.isRequired,
      issue: PropTypes.string.isRequired,
    }),
  ).isRequired,
  onFocusIssue: PropTypes.func.isRequired,
  onBackToReview: PropTypes.func.isRequired,
};
