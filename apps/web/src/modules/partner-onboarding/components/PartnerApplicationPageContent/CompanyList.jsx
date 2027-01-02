/**
 * Every company the person applied for, each with the state of its own
 * application, and the way to add one more. The open one is marked.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Badge } from '@desavii/ui/components/primitives';
import RouterLink from '../../../../components/RouterLink.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import {
  NEW_COMPANY,
  partnerApplicationPath,
} from '../../../../utils/authDestinations.js';
import { STATUS_VARIANTS } from '../../constants/applicationStatus.js';
import styles from './CompanyList.module.scss';

const PREFIX = 'partnerOnboarding';

export default function CompanyList({ companies, openId = undefined }) {
  const { t } = useTranslation();
  const { locale } = useParams();

  return (
    <Panel
      title={t(`${PREFIX}.companies.title`)}
      actions={
        <TextLink href={partnerApplicationPath(locale, NEW_COMPANY)}>
          {t(`${PREFIX}.companies.add`)}
        </TextLink>
      }
    >
      <ul className={styles.list}>
        {companies.map((company) => (
          <li key={company.partner_id} className={styles.item}>
            <RouterLink
              href={partnerApplicationPath(locale, company.partner_id)}
              className={styles.link}
              aria-current={company.partner_id === openId || undefined}
            >
              {company.display_name}
            </RouterLink>
            <Badge
              variant={STATUS_VARIANTS[company.verification_status]}
              label={t(`${PREFIX}.status.${company.verification_status}`)}
            />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

CompanyList.propTypes = {
  // From `GET /partners/applications`.
  companies: PropTypes.arrayOf(
    PropTypes.shape({
      partner_id: PropTypes.number.isRequired,
      display_name: PropTypes.string.isRequired,
      verification_status: PropTypes.string.isRequired,
    }),
  ).isRequired,
  openId: PropTypes.number,
};
