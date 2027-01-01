/** The company's description, written separately for each language. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Textarea } from '@desavii/ui/components/form-controls';
import ScrollTabs from '../../../../components/workspace/ScrollTabs.jsx';
import { SUPPORTED_LOCALES } from '../../../../translations/i18n.js';
import { PROFILE_TEXT_LIMITS } from './profileForm.js';

const ROWS = 6;

export default function DescriptionField({ control }) {
  const { t, i18n } = useTranslation();
  const [language, setLanguage] = useState(i18n.language);

  return (
    <ScrollTabs
      label={t('partner.profile.descriptionLanguages')}
      activeTab={language}
      onChange={setLanguage}
      tabs={SUPPORTED_LOCALES.map((code) => ({
        id: code,
        label: t(`partner.listingWizard.contentLocale.${code}`),
        panel: (
          <Controller
            name={`descriptions.${code}`}
            control={control}
            render={({ field }) => (
              <Textarea
                label={t('partner.profile.fields.descriptionLabel')}
                helperText={t('partner.profile.fields.descriptionHelper', {
                  language: t(`partner.listingWizard.contentLocale.${code}`),
                })}
                rows={ROWS}
                maxLength={PROFILE_TEXT_LIMITS.description}
                // eslint-disable-next-line react/jsx-props-no-spreading -- react-hook-form's field
                {...field}
              />
            )}
          />
        ),
      }))}
    />
  );
}

DescriptionField.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types -- react-hook-form's own object
  control: PropTypes.object.isRequired,
};
