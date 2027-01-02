/**
 * CompanyStandingNotice — tells the people of a company, on every page of
 * their workspace, that guests cannot see or book it now, why, and what
 * still works. Nothing for an active company.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Alert } from '@desavii/ui/components/feedback-overlays';
import TextLink from '../workspace/TextLink.jsx';
import { partnerApplicationPath } from '../../utils/authDestinations.js';
import { hasOpenApplication } from '../../utils/companyApplication.js';
import { isCompanyInactive } from '../../utils/companyStanding.js';
import styles from './CompanyStandingNotice.module.scss';

const PREFIX = 'workspace.companyStanding';
// Nothing is wrong and nothing is asked of the company.
const CALM_REASONS = ['DRAFT', 'PENDING'];

// Without an approval, the state of the application says why.
function reasonOf(company) {
  return company.standing === 'NOT_APPROVED'
    ? company.verification_status
    : company.standing;
}

export default function CompanyStandingNotice({ company = null }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  if (!isCompanyInactive(company)) return null;
  const reason = reasonOf(company);
  // The application opens only for the owner.
  const hasApplication =
    company.role === 'OWNER' && hasOpenApplication(company);

  return (
    <div className={styles.notice}>
      <Alert
        variant={CALM_REASONS.includes(reason) ? 'info' : 'warning'}
        title={t(`${PREFIX}.${reason}.title`)}
      >
        {t(`${PREFIX}.${reason}.text`)}{' '}
        {company.suspension_reason && (
          <span className={styles.reason}>
            {t(`${PREFIX}.suspensionReason`, {
              reason: company.suspension_reason,
            })}
          </span>
        )}
        {hasApplication && (
          <TextLink href={partnerApplicationPath(locale, company.partner_id)}>
            {t(`${PREFIX}.openApplication`)}
          </TextLink>
        )}
      </Alert>
    </div>
  );
}

CompanyStandingNotice.propTypes = {
  // As the API returns it, with the reader's role in it.
  company: PropTypes.shape({
    partner_id: PropTypes.number,
    standing: PropTypes.string,
    verification_status: PropTypes.string,
    role: PropTypes.string,
    // Only in what the owner reads.
    suspension_reason: PropTypes.string,
  }),
};
