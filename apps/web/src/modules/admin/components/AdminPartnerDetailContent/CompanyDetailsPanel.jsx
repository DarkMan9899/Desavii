/** What a company says about itself, and who answers for it. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminLink from '../shared/AdminLink.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import DetailList from '../shared/DetailList.jsx';

/** The company's own description in the interface language, or any it has. */
function findDescription(translations = [], language = '') {
  const own = translations.find((row) => row.language_code === language);
  return own?.description ?? translations[0]?.description;
}

export default function CompanyDetailsPanel({ partner, actions = undefined }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDate } = useAdminFormat();

  return (
    <AdminPanel
      title={t('admin.partnerDetail.companyDetails.heading')}
      actions={actions}
    >
      <DetailList
        items={[
          {
            label: t('admin.partners.table.email'),
            value: partner.email,
          },
          {
            label: t('admin.partnerDetail.owner'),
            value: partner.owner
              ? `${partner.owner.first_name} ${partner.owner.last_name} (${partner.owner.email})`
              : t('admin.partnerDetail.noOwner'),
          },
          {
            label: t('admin.partnerDetail.companyDetails.legalName'),
            value: partner.legal_name,
          },
          {
            label: t('admin.partnerDetail.companyDetails.phone'),
            value: partner.phone,
          },
          {
            label: t('admin.partnerDetail.companyDetails.website'),
            value: partner.website && (
              <AdminLink href={partner.website} isExternal>
                {partner.website}
              </AdminLink>
            ),
          },
          {
            label: t('admin.partners.table.registered'),
            value: formatDate(partner.created_at),
          },
          {
            label: t('admin.partnerDetail.companyDetails.description'),
            value: findDescription(partner.translations, locale),
            isWide: true,
          },
        ]}
      />
    </AdminPanel>
  );
}

CompanyDetailsPanel.propTypes = {
  partner: PropTypes.shape({
    email: PropTypes.string,
    legal_name: PropTypes.string,
    phone: PropTypes.string,
    website: PropTypes.string,
    created_at: PropTypes.string,
    owner: PropTypes.shape({
      first_name: PropTypes.string,
      last_name: PropTypes.string,
      email: PropTypes.string,
    }),
    translations: PropTypes.arrayOf(PropTypes.shape({})),
  }).isRequired,
  actions: PropTypes.node,
};
