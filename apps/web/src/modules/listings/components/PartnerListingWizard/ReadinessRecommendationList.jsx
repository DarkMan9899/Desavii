/**
 * ReadinessRecommendationList — the readiness checklist's optional
 * suggestions: visibly apart from what blocks, never counted, each with a
 * way to the step (or, for a restaurant's menu, the menu page).
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import {
  getReadinessStepId,
  getRecommendationMessage,
  isMenuReadinessItem,
} from '../../utils/publishReadiness.js';
import ReadinessMenuLink from './ReadinessMenuLink.jsx';
import styles from './ListingCompletenessWidget.module.scss';

export default function ReadinessRecommendationList({
  recommendations,
  stepLabel,
  menuHref = null,
  onOpenStep,
}) {
  const { t } = useTranslation();

  return (
    <div className={styles.group}>
      <h4 className={styles.groupTitle}>
        {t('partner.listingWizard.readiness.optionalTitle')}
      </h4>
      <p className={styles.optionalNote}>
        {t('partner.listingWizard.readiness.optionalNote')}
      </p>
      <ul className={styles.optionalList}>
        {recommendations.map((item) => {
          const stepId = getReadinessStepId(item);
          return (
            <li key={item.code} className={styles.optionalItem}>
              <span>{getRecommendationMessage(t, item)}</span>
              {isMenuReadinessItem(item) && (
                <ReadinessMenuLink href={menuHref} />
              )}
              {stepId && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpenStep(stepId, item.field)}
                >
                  {t('partner.listingWizard.goToStep', {
                    label: stepLabel(stepId),
                  })}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

ReadinessRecommendationList.propTypes = {
  recommendations: PropTypes.arrayOf(
    PropTypes.shape({
      code: PropTypes.string.isRequired,
      field: PropTypes.string.isRequired,
      section: PropTypes.string,
      params: PropTypes.objectOf(
        PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      ),
    }),
  ).isRequired,
  stepLabel: PropTypes.func.isRequired,
  menuHref: PropTypes.string,
  onOpenStep: PropTypes.func.isRequired,
};
