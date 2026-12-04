/**
 * ReadinessBlockingList — the readiness checklist's "Still needed" group:
 * blocking items under the wizard step that fixes them (each with a "Fix"
 * that opens the step and focuses the field), then a restaurant's menu
 * items, which link to the menu page (it is not a wizard step).
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import {
  describeIssue,
  getReadinessFieldLabel,
  getReadinessIssueMessage,
  getOffPageGroupLabelKey,
} from '../../utils/publishReadiness.js';
import ReadinessMenuLink from './ReadinessMenuLink.jsx';
import ReadinessStatusIcon from './ReadinessStatusIcon.jsx';
import styles from './ListingCompletenessWidget.module.scss';

function GroupName({ label }) {
  const { t } = useTranslation();
  return (
    <p className={styles.sectionName}>
      <ReadinessStatusIcon isComplete={false} />
      <span>{label}</span>
      <span className={styles.visuallyHidden}>
        {t('partner.listingWizard.readiness.needsAttention')}
      </span>
    </p>
  );
}

GroupName.propTypes = { label: PropTypes.string.isRequired };

export default function ReadinessBlockingList({
  issueSteps,
  issuesByStepId,
  menuIssues,
  menuHref = null,
  onFixIssue,
}) {
  const { t } = useTranslation();

  return (
    <div className={styles.group}>
      <h4 className={styles.groupTitle}>
        {t('partner.listingWizard.readiness.blockingTitle')}
      </h4>
      <ul className={styles.sectionList}>
        {issueSteps.map((step) => (
          <li key={step.id} className={styles.sectionItem}>
            <GroupName label={t(step.labelKey)} />
            <ul className={styles.issueList}>
              {issuesByStepId[step.id].map((issue) => {
                const fieldLabel = getReadinessFieldLabel(t, issue);
                return (
                  <li key={issue.field} className={styles.issue}>
                    <span>
                      {fieldLabel && (
                        <span className={styles.fieldLabel}>
                          {fieldLabel}:{' '}
                        </span>
                      )}
                      {getReadinessIssueMessage(t, issue)}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onFixIssue(issue)}
                      ariaLabel={t(
                        'partner.listingWizard.readiness.fixIssueLabel',
                        {
                          label: t(step.labelKey),
                          issue: describeIssue(t, issue),
                        },
                      )}
                    >
                      {t('partner.listingWizard.readiness.fix')}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
        {menuIssues.length > 0 && (
          <li className={styles.sectionItem}>
            <GroupName label={t(getOffPageGroupLabelKey(menuIssues[0]))} />
            <ul className={styles.issueList}>
              {menuIssues.map((issue) => (
                <li key={issue.field} className={styles.issue}>
                  <span>{getReadinessIssueMessage(t, issue)}</span>
                  <ReadinessMenuLink href={menuHref} />
                </li>
              ))}
            </ul>
          </li>
        )}
      </ul>
    </div>
  );
}

const issueShape = PropTypes.shape({
  field: PropTypes.string.isRequired,
  issue: PropTypes.string.isRequired,
  section: PropTypes.string,
});

ReadinessBlockingList.propTypes = {
  issueSteps: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      labelKey: PropTypes.string.isRequired,
    }),
  ).isRequired,
  issuesByStepId: PropTypes.objectOf(PropTypes.arrayOf(issueShape)).isRequired,
  menuIssues: PropTypes.arrayOf(issueShape).isRequired,
  menuHref: PropTypes.string,
  onFixIssue: PropTypes.func.isRequired,
};
