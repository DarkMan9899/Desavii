/** What the company is registered as: only to read, and never public. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';

export default function RegisteredCompany({ legalName = null }) {
  const { t } = useTranslation();

  return (
    <Panel
      title={t('partner.profile.sections.registered')}
      description={t('partner.profile.sections.registeredHint')}
    >
      <DetailList
        items={[
          {
            label: t('partnerOnboarding.fields.legalNameLabel'),
            value: legalName,
            isWide: true,
          },
        ]}
      />
    </Panel>
  );
}

RegisteredCompany.propTypes = { legalName: PropTypes.string };
