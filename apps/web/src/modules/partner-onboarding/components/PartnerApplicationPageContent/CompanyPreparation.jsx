/**
 * The way from an application to the workspace of its company, which is
 * prepared there before the decision (D06) and run there after it. The
 * workspace opens with that company chosen, also when the person already
 * works in another one.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { setActiveCompanyPreference } from '../../../../utils/activeCompanyPreference.js';
import { hasOpenApplication } from '../../../../utils/companyApplication.js';

const PREFIX = 'partnerOnboarding';

export default function CompanyPreparation({ company }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { user } = useAuth();
  const stage = hasOpenApplication(company) ? 'preparation' : 'approved';

  return (
    <Panel
      title={t(`${PREFIX}.${stage}.title`)}
      description={t(`${PREFIX}.${stage}.text`)}
    >
      <TextLink
        href={`/${locale}/partner`}
        onClick={() =>
          setActiveCompanyPreference('partner', user?.id, company.partner_id)
        }
      >
        {t(`${PREFIX}.openWorkspace`)}
      </TextLink>
    </Panel>
  );
}

CompanyPreparation.propTypes = {
  company: PropTypes.shape({
    partner_id: PropTypes.number.isRequired,
    verification_status: PropTypes.string.isRequired,
  }).isRequired,
};
