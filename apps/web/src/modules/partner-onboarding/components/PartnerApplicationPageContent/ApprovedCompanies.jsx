/**
 * The companies the person already has. Right after an approval this tab
 * does not know of the new one yet, so the person's access is read again.
 */

import { useEffect } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';

const PREFIX = 'partnerOnboarding.approved';

export default function ApprovedCompanies({ companies }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { partnerships = [], refreshUser } = useAuth();
  const isNewsToThisTab = companies.some(
    ({ partner_id: id }) =>
      !partnerships.some((partnership) => partnership.partner_id === id),
  );

  useEffect(() => {
    // Unread access leaves the link as it was: the next page reads it too.
    if (isNewsToThisTab) refreshUser().catch(() => {});
  }, [isNewsToThisTab, refreshUser]);

  return (
    <Panel
      title={t(`${PREFIX}.title`)}
      description={companies.map(({ display_name: name }) => name).join(', ')}
    >
      <TextLink href={`/${locale}/partner`}>{t(`${PREFIX}.open`)}</TextLink>
    </Panel>
  );
}

ApprovedCompanies.propTypes = {
  companies: PropTypes.arrayOf(
    PropTypes.shape({
      partner_id: PropTypes.number.isRequired,
      display_name: PropTypes.string.isRequired,
    }),
  ).isRequired,
};
