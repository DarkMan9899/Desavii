/**
 * ListingCompletenessWidget — Phase A1's publication-readiness checklist
 * on the Final check step (it replaces the Phase 18 percentage widget in
 * place). Presentation only: `usePublishReadiness` supplies the server's
 * evaluation, the caller supplies navigation.
 *
 * Three things a partner reads, in this order:
 * 1. the status — ready, or how many required items remain, with the
 *    required-rule count (optional suggestions never move it);
 * 2. the blocking items (`ReadinessBlockingList`), grouped by the step that
 *    fixes them; the first one is offered as the next action;
 * 3. what is complete, then optional suggestions
 *    (`ReadinessRecommendationList`), visibly separate and never blocking.
 *
 * State is never colour alone: every row has an icon and words.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Spinner } from '@desavii/ui/components/feedback-overlays';
import { Button } from '@desavii/ui/components/primitives';
import {
  getReadinessIssueMessage,
  getReadinessStepId,
  isMenuReadinessItem,
  getOffPageGroupLabelKey,
} from '../../utils/publishReadiness.js';
import ReadinessBlockingList from './ReadinessBlockingList.jsx';
import ReadinessMenuLink from './ReadinessMenuLink.jsx';
import ReadinessRecommendationList from './ReadinessRecommendationList.jsx';
import ReadinessStatusIcon from './ReadinessStatusIcon.jsx';
import styles from './ListingCompletenessWidget.module.scss';

export default function ListingCompletenessWidget({
  readiness,
  steps,
  onFixIssue,
  onOpenStep,
  menuHref = null,
}) {
  const { t } = useTranslation();

  if (!readiness.isLoaded) {
    return <Spinner label={t('partner.listingWizard.readiness.loading')} />;
  }

  const stepLabel = (stepId) =>
    t(steps.find((step) => step.id === stepId)?.labelKey ?? '');
  const sectionLabel = (item) =>
    isMenuReadinessItem(item)
      ? t(getOffPageGroupLabelKey(item))
      : stepLabel(getReadinessStepId(item));
  const issueSteps = steps.filter(
    (step) => readiness.issuesByStepId[step.id]?.length,
  );
  const menuIssues = readiness.menuIssues ?? [];
  const completeSections = readiness.sections.filter(
    (section) => section.required_passed === section.required_total,
  );
  const [nextIssue] = readiness.issues;
  const rulesMet = t('partner.listingWizard.readiness.rulesMet', {
    passed: readiness.requiredPassed,
    total: readiness.requiredTotal,
  });

  return (
    <section
      className={styles.widget}
      aria-labelledby="listing-readiness-title"
    >
      <h3 id="listing-readiness-title" className={styles.title}>
        {t('partner.listingWizard.readiness.title')}
      </h3>

      <p className={styles.status}>
        <ReadinessStatusIcon isComplete={readiness.isReady} />
        <span>
          {readiness.isReady
            ? t('partner.listingWizard.readiness.ready')
            : t('partner.listingWizard.readiness.remaining', {
                count: readiness.issues.length,
              })}
        </span>
      </p>

      <div className={styles.meterRow}>
        <span className={styles.meterLabel}>{rulesMet}</span>
        <div
          className={styles.track}
          role="progressbar"
          aria-valuenow={readiness.percentComplete}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={rulesMet}
          aria-label={t('partner.listingWizard.readiness.title')}
        >
          <div
            className={[
              styles.fill,
              readiness.isReady
                ? styles['fill--ready']
                : styles['fill--pending'],
            ].join(' ')}
            style={{ transform: `scaleX(${readiness.percentComplete / 100})` }}
          />
        </div>
      </div>

      {nextIssue && (
        <div className={styles.next}>
          <p className={styles.nextLabel}>
            {t('partner.listingWizard.readiness.nextAction')}
          </p>
          <p className={styles.nextText}>
            {getReadinessIssueMessage(t, nextIssue)}
          </p>
          {isMenuReadinessItem(nextIssue) ? (
            <ReadinessMenuLink href={menuHref} />
          ) : (
            <Button size="sm" onClick={() => onFixIssue(nextIssue)}>
              {t('partner.listingWizard.readiness.fixIn', {
                label: stepLabel(getReadinessStepId(nextIssue)),
              })}
            </Button>
          )}
        </div>
      )}

      {(issueSteps.length > 0 || menuIssues.length > 0) && (
        <ReadinessBlockingList
          issueSteps={issueSteps}
          issuesByStepId={readiness.issuesByStepId}
          menuIssues={menuIssues}
          menuHref={menuHref}
          onFixIssue={onFixIssue}
        />
      )}

      {completeSections.length > 0 && (
        <div className={styles.group}>
          <h4 className={styles.groupTitle}>
            {t('partner.listingWizard.readiness.completeTitle')}
          </h4>
          <ul className={styles.completeList}>
            {completeSections.map((section) => (
              <li key={section.section} className={styles.completeItem}>
                <ReadinessStatusIcon isComplete />
                <span>{sectionLabel(section)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {readiness.recommendations.length > 0 && (
        <ReadinessRecommendationList
          recommendations={readiness.recommendations}
          stepLabel={stepLabel}
          menuHref={menuHref}
          onOpenStep={onOpenStep}
        />
      )}
    </section>
  );
}

const issueShape = PropTypes.shape({
  field: PropTypes.string.isRequired,
  issue: PropTypes.string.isRequired,
  section: PropTypes.string,
});

ListingCompletenessWidget.propTypes = {
  readiness: PropTypes.shape({
    isLoaded: PropTypes.bool.isRequired,
    isReady: PropTypes.bool.isRequired,
    percentComplete: PropTypes.number.isRequired,
    requiredTotal: PropTypes.number.isRequired,
    requiredPassed: PropTypes.number.isRequired,
    sections: PropTypes.arrayOf(
      PropTypes.shape({
        section: PropTypes.string.isRequired,
        required_total: PropTypes.number.isRequired,
        required_passed: PropTypes.number.isRequired,
      }),
    ).isRequired,
    issues: PropTypes.arrayOf(issueShape).isRequired,
    issuesByStepId: PropTypes.objectOf(PropTypes.arrayOf(issueShape))
      .isRequired,
    menuIssues: PropTypes.arrayOf(issueShape),
    // eslint-disable-next-line react/forbid-prop-types -- shape validated by ReadinessRecommendationList
    recommendations: PropTypes.array.isRequired,
  }).isRequired,
  steps: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      labelKey: PropTypes.string.isRequired,
    }),
  ).isRequired,
  onFixIssue: PropTypes.func.isRequired,
  onOpenStep: PropTypes.func.isRequired,
  /** The restaurant menu page, where this workspace has one. */
  menuHref: PropTypes.string,
};
