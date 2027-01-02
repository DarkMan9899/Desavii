/** Why a promotion was not saved: most often its days are already taken. */

import { useTranslation } from 'react-i18next';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import ApiErrorAlert from '../../../../components/ApiErrorAlert/ApiErrorAlert.jsx';
import apiErrorPropType from '../../../../components/ApiErrorAlert/apiErrorPropType.js';

const OVERLAP_CODE = 'PROMOTION_PERIOD_OVERLAP';

export default function PromotionErrorAlert({ error = null }) {
  const { t } = useTranslation();
  return error?.code === OVERLAP_CODE ? (
    <Alert variant="danger" title={t('admin.promotions.overlapError')} />
  ) : (
    <ApiErrorAlert error={error} />
  );
}

PromotionErrorAlert.propTypes = { error: apiErrorPropType };
