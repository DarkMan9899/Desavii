/** The application as it was sent, to read: each written language by itself. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import { toFormValues } from '../../constants/applicationForm.js';

const PREFIX = 'partnerOnboarding.fields';

export default function ApplicationDetails({ application }) {
  const { t } = useTranslation();
  const { descriptions, ...details } = toFormValues(application);

  return (
    <DetailList
      items={[
        ...Object.entries(details).map(([name, value]) => ({
          label: t(`${PREFIX}.${name}Label`),
          value,
        })),
        ...Object.entries(descriptions)
          .filter(([, text]) => text)
          .map(([code, text]) => ({
            label: t(`${PREFIX}.descriptionIn`, {
              language: t(`partner.listingWizard.contentLocale.${code}`),
            }),
            value: text,
            isWide: true,
          })),
      ]}
    />
  );
}

ApplicationDetails.propTypes = {
  // `GET /partners/applications/:id`.
  application: PropTypes.shape({ id: PropTypes.number.isRequired }).isRequired,
};
